//! GeoNames `cities15000` index: country -> cities (population desc) and accent-folded prefix
//! search on the GeoNames `name` column only (R-05, decisions #11 — no alternatenames).
//!
//! Source format: tab-separated, 19 columns (<https://download.geonames.org/export/dump/readme.txt>).

use std::collections::BTreeMap;
use std::path::Path;

use anyhow::{Context, bail};
use serde::Serialize;

/// Max cities returned by `/v1/geo/search` (API_SPEC G2 — proposed value, pending user approval).
pub const SEARCH_RESULT_LIMIT: usize = 20;

const GEONAMES_COLUMNS: usize = 19;
const COL_NAME: usize = 1;
const COL_LATITUDE: usize = 4;
const COL_LONGITUDE: usize = 5;
const COL_COUNTRY_CODE: usize = 8;
const COL_POPULATION: usize = 14;

/// A city as exposed by the geo endpoints (API_SPEC §4 `City`).
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct City {
    pub name: String,
    /// ISO 3166-1 alpha-2, uppercase.
    pub country: String,
    pub lat: f64,
    pub lon: f64,
    pub population: u64,
}

struct SearchEntry {
    folded_name: String,
    city: City,
}

pub struct GeoIndex {
    /// BTreeMap so `countries()` is sorted by code without extra work.
    cities_by_country: BTreeMap<String, Vec<City>>,
    /// Every city, population desc, so search can stop after `SEARCH_RESULT_LIMIT` matches.
    search_entries: Vec<SearchEntry>,
}

impl GeoIndex {
    /// Reads and indexes a GeoNames file. Fails on unreadable file or malformed rows so a bad
    /// data file stops startup instead of silently serving partial geo data.
    pub fn load(path: &Path) -> anyhow::Result<Self> {
        let content = std::fs::read_to_string(path)
            .with_context(|| format!("reading GeoNames file {}", path.display()))?;
        Self::parse(&content).with_context(|| format!("parsing GeoNames file {}", path.display()))
    }

    /// Builds the index from GeoNames text. Rows with an empty country code are skipped:
    /// they cannot be listed under any country (GeoNames leaves it blank for some disputed areas).
    pub fn parse(content: &str) -> anyhow::Result<Self> {
        let mut cities = Vec::new();
        for (line_index, line) in content.lines().enumerate() {
            if line.trim().is_empty() {
                continue;
            }
            let city = parse_row(line).with_context(|| format!("line {}", line_index + 1))?;
            if let Some(city) = city {
                cities.push(city);
            }
        }
        // Stable sort: equal populations keep file order, so results are deterministic.
        cities.sort_by_key(|city| std::cmp::Reverse(city.population));

        let mut cities_by_country: BTreeMap<String, Vec<City>> = BTreeMap::new();
        for city in &cities {
            cities_by_country
                .entry(city.country.clone())
                .or_default()
                .push(city.clone());
        }
        let search_entries = cities
            .into_iter()
            .map(|city| SearchEntry {
                folded_name: fold(&city.name),
                city,
            })
            .collect();

        Ok(Self {
            cities_by_country,
            search_entries,
        })
    }

    /// ISO codes of every country with at least one city, ascending.
    pub fn countries(&self) -> Vec<&str> {
        self.cities_by_country.keys().map(String::as_str).collect()
    }

    /// Cities of `country` (uppercase ISO code), population desc. `None` = unknown country.
    pub fn cities(&self, country: &str) -> Option<&[City]> {
        self.cities_by_country.get(country).map(Vec::as_slice)
    }

    /// Cities whose folded `name` starts with the folded query, population desc,
    /// at most `SEARCH_RESULT_LIMIT`. Caller guarantees `query` is non-blank.
    pub fn search(&self, query: &str) -> Vec<&City> {
        let folded_query = fold(query.trim());
        self.search_entries
            .iter()
            .filter(|entry| entry.folded_name.starts_with(&folded_query))
            .take(SEARCH_RESULT_LIMIT)
            .map(|entry| &entry.city)
            .collect()
    }
}

/// Accent- and case-insensitive key: strips diacritics, lowercases, keeps inner whitespace
/// (API_SPEC §4.3: `ha noi` must not match `Hanoi`).
pub fn fold(text: &str) -> String {
    deunicode::deunicode(text).to_lowercase()
}

/// Parses one GeoNames row. `Ok(None)` = row skipped (empty country code).
fn parse_row(line: &str) -> anyhow::Result<Option<City>> {
    let columns: Vec<&str> = line.split('\t').collect();
    if columns.len() != GEONAMES_COLUMNS {
        bail!(
            "expected {GEONAMES_COLUMNS} tab-separated columns, found {}",
            columns.len()
        );
    }
    let country = columns[COL_COUNTRY_CODE].trim();
    if country.is_empty() {
        return Ok(None);
    }
    if country.len() != 2 || !country.bytes().all(|b| b.is_ascii_alphabetic()) {
        bail!("invalid country code {country:?}");
    }
    let name = columns[COL_NAME].trim();
    if name.is_empty() {
        bail!("empty city name");
    }
    Ok(Some(City {
        name: name.to_owned(),
        country: country.to_ascii_uppercase(),
        lat: parse_column(&columns, COL_LATITUDE, "latitude")?,
        lon: parse_column(&columns, COL_LONGITUDE, "longitude")?,
        population: parse_column(&columns, COL_POPULATION, "population")?,
    }))
}

fn parse_column<T: std::str::FromStr>(
    columns: &[&str],
    index: usize,
    label: &str,
) -> anyhow::Result<T> {
    let raw = columns[index].trim();
    raw.parse()
        .map_err(|_| anyhow::anyhow!("invalid {label} {raw:?}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(name: &str, country: &str, population: u64) -> String {
        format!(
            "1\t{name}\t{name}\t\t10.5\t106.5\tP\tPPL\t{country}\t\t\t\t\t\t{population}\t\t5\tAsia/Ho_Chi_Minh\t2024-01-01"
        )
    }

    #[test]
    fn search_limit_keeps_most_populous_matches() {
        // File order is ascending population; the limit must cut after sorting, not before.
        let content: Vec<String> = (1..=SEARCH_RESULT_LIMIT as u64 + 5)
            .map(|population| row(&format!("Ha{population}"), "VN", population))
            .collect();
        let index = GeoIndex::parse(&content.join("\n")).unwrap();

        let results = index.search("ha");
        assert_eq!(results.len(), SEARCH_RESULT_LIMIT);
        assert_eq!(results[0].population, SEARCH_RESULT_LIMIT as u64 + 5);
        assert_eq!(results[SEARCH_RESULT_LIMIT - 1].population, 6);
    }

    #[test]
    fn rows_without_country_are_skipped() {
        let content = format!("{}\n{}", row("Nowhere", "", 5), row("Hue", "VN", 1));
        let index = GeoIndex::parse(&content).unwrap();
        assert_eq!(index.countries(), vec!["VN"]);
        assert!(index.search("now").is_empty());
    }

    #[test]
    fn malformed_rows_fail_with_line_number() {
        let bad_population = row("Hue", "VN", 1).replace("\t1\t\t5\t", "\tmany\t\t5\t");
        for (content, expected) in [
            (
                format!("{}\nonly\tthree\tcols", row("Hue", "VN", 1)),
                "line 2",
            ),
            (bad_population, "population"),
            (row("Hue", "V1", 1), "country"),
        ] {
            let err = format!("{:#}", GeoIndex::parse(&content).err().unwrap());
            assert!(err.contains(expected), "{err}");
        }
    }

    #[test]
    fn fold_strips_accents_and_case_but_keeps_spaces() {
        assert_eq!(fold("São Paulo"), "sao paulo");
        assert_eq!(fold("HÀ"), "ha");
        assert_eq!(fold("Đà Nẵng"), "da nang");
    }
}
