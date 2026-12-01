//! Runtime configuration read from environment variables.
//!
//! | Env var                  | Required | Default   |
//! |--------------------------|----------|-----------|
//! | `GEONAMES_PATH`          | yes      | —         |
//! | `WEATHER_PROVIDER`       | no       | `fixture` (`fixture` \| `owm`) |
//! | `WEATHER_CACHE_TTL_SECS` | no       | `600`     |
//! | `WEATHER_CACHE_MAX_ENTRIES` | no    | `5000` (>= 1) |
//! | `RATE_LIMIT_IP_PER_MIN`  | no       | `300` (>= 1)  |
//! | `BIND_ADDR`              | no       | `0.0.0.0` |
//! | `PORT`                   | no       | `8080`    |

use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::num::{NonZeroU32, NonZeroUsize};
use std::path::PathBuf;
use std::time::Duration;

const DEFAULT_CACHE_TTL_SECS: u64 = 600;
const DEFAULT_BIND_IP: IpAddr = IpAddr::V4(Ipv4Addr::UNSPECIFIED);
const DEFAULT_PORT: u16 = 8080;
/// Max weather cache entries (cache keys are ~1.1 km cells x lang, so a coordinate sweep
/// would otherwise grow memory without bound).
pub const DEFAULT_WEATHER_CACHE_MAX_ENTRIES: NonZeroUsize = NonZeroUsize::new(5_000).unwrap();
/// Requests per minute from one source IP across all install ids. 5x the per-install limit
/// so several users behind one carrier NAT IP are not throttled.
pub const DEFAULT_RATE_LIMIT_IP_PER_MIN: NonZeroU32 = NonZeroU32::new(300).unwrap();

/// Which upstream serves weather data. `Fixture` lets the demo run without an OWM key.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WeatherProviderKind {
    Fixture,
    Owm,
}

#[derive(Debug, Clone)]
pub struct Config {
    pub bind_addr: SocketAddr,
    pub cache_ttl: Duration,
    pub cache_max_entries: NonZeroUsize,
    pub rate_limit_ip_per_min: NonZeroU32,
    pub weather_provider: WeatherProviderKind,
    pub geonames_path: PathBuf,
}

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
pub enum ConfigError {
    #[error("missing required env var {0}")]
    Missing(&'static str),
    #[error("invalid value {value:?} for env var {var}: expected {expected}")]
    Invalid {
        var: &'static str,
        value: String,
        expected: &'static str,
    },
}

impl Config {
    /// Reads configuration from the process environment.
    pub fn from_env() -> Result<Self, ConfigError> {
        Self::from_lookup(|name| std::env::var(name).ok())
    }

    /// Reads configuration through `lookup` (env var name -> value). Lets tests build a
    /// `Config` without mutating the process environment.
    pub fn from_lookup(lookup: impl Fn(&str) -> Option<String>) -> Result<Self, ConfigError> {
        let geonames_path = lookup("GEONAMES_PATH")
            .filter(|value| !value.trim().is_empty())
            .map(PathBuf::from)
            .ok_or(ConfigError::Missing("GEONAMES_PATH"))?;

        let weather_provider = match lookup("WEATHER_PROVIDER").as_deref() {
            None | Some("fixture") => WeatherProviderKind::Fixture,
            Some("owm") => WeatherProviderKind::Owm,
            Some(other) => return Err(invalid("WEATHER_PROVIDER", other, "fixture | owm")),
        };

        let cache_ttl_secs = parse_or(
            "WEATHER_CACHE_TTL_SECS",
            &lookup,
            DEFAULT_CACHE_TTL_SECS,
            "non-negative integer (seconds)",
        )?;
        let cache_max_entries = parse_or(
            "WEATHER_CACHE_MAX_ENTRIES",
            &lookup,
            DEFAULT_WEATHER_CACHE_MAX_ENTRIES,
            "positive integer",
        )?;
        let rate_limit_ip_per_min = parse_or(
            "RATE_LIMIT_IP_PER_MIN",
            &lookup,
            DEFAULT_RATE_LIMIT_IP_PER_MIN,
            "positive integer",
        )?;
        let bind_ip = parse_or("BIND_ADDR", &lookup, DEFAULT_BIND_IP, "IP address")?;
        let port = parse_or("PORT", &lookup, DEFAULT_PORT, "port number 0-65535")?;

        Ok(Config {
            bind_addr: SocketAddr::new(bind_ip, port),
            cache_ttl: Duration::from_secs(cache_ttl_secs),
            cache_max_entries,
            rate_limit_ip_per_min,
            weather_provider,
            geonames_path,
        })
    }
}

fn parse_or<T: std::str::FromStr>(
    var: &'static str,
    lookup: &impl Fn(&str) -> Option<String>,
    default: T,
    expected: &'static str,
) -> Result<T, ConfigError> {
    match lookup(var) {
        None => Ok(default),
        Some(value) => value
            .trim()
            .parse()
            .map_err(|_| invalid(var, &value, expected)),
    }
}

fn invalid(var: &'static str, value: &str, expected: &'static str) -> ConfigError {
    ConfigError::Invalid {
        var,
        value: value.to_owned(),
        expected,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn config_from(vars: &[(&str, &str)]) -> Result<Config, ConfigError> {
        let vars: HashMap<String, String> = vars
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect();
        Config::from_lookup(|name| vars.get(name).cloned())
    }

    #[test]
    fn defaults_apply_when_only_required_var_is_set() {
        let config = config_from(&[("GEONAMES_PATH", "data/cities15000.txt")]).unwrap();
        assert_eq!(config.cache_ttl, Duration::from_secs(600));
        assert_eq!(config.cache_max_entries.get(), 5_000);
        assert_eq!(config.rate_limit_ip_per_min.get(), 300);
        assert_eq!(config.weather_provider, WeatherProviderKind::Fixture);
        assert_eq!(config.geonames_path, PathBuf::from("data/cities15000.txt"));
        assert_eq!(config.bind_addr, "0.0.0.0:8080".parse().unwrap());
    }

    #[test]
    fn explicit_values_override_defaults() {
        let config = config_from(&[
            ("GEONAMES_PATH", "/geo.txt"),
            ("WEATHER_PROVIDER", "owm"),
            ("WEATHER_CACHE_TTL_SECS", "60"),
            ("WEATHER_CACHE_MAX_ENTRIES", "10"),
            ("RATE_LIMIT_IP_PER_MIN", "120"),
            ("BIND_ADDR", "127.0.0.1"),
            ("PORT", "3000"),
        ])
        .unwrap();
        assert_eq!(config.weather_provider, WeatherProviderKind::Owm);
        assert_eq!(config.cache_ttl, Duration::from_secs(60));
        assert_eq!(config.cache_max_entries.get(), 10);
        assert_eq!(config.rate_limit_ip_per_min.get(), 120);
        assert_eq!(config.bind_addr, "127.0.0.1:3000".parse().unwrap());
    }

    #[test]
    fn missing_geonames_path_names_the_variable() {
        let err = config_from(&[]).unwrap_err();
        assert_eq!(err, ConfigError::Missing("GEONAMES_PATH"));
        assert!(err.to_string().contains("GEONAMES_PATH"));

        let blank = config_from(&[("GEONAMES_PATH", "  ")]).unwrap_err();
        assert_eq!(blank, ConfigError::Missing("GEONAMES_PATH"));
    }

    #[test]
    fn invalid_provider_is_rejected() {
        let err = config_from(&[("GEONAMES_PATH", "g"), ("WEATHER_PROVIDER", "yahoo")]);
        assert!(matches!(
            err,
            Err(ConfigError::Invalid {
                var: "WEATHER_PROVIDER",
                ..
            })
        ));
    }

    #[test]
    fn invalid_numbers_and_addresses_are_rejected() {
        for (var, value) in [
            ("WEATHER_CACHE_TTL_SECS", "ten"),
            ("WEATHER_CACHE_TTL_SECS", "-1"),
            ("WEATHER_CACHE_MAX_ENTRIES", "0"),
            ("WEATHER_CACHE_MAX_ENTRIES", "many"),
            ("RATE_LIMIT_IP_PER_MIN", "0"),
            ("RATE_LIMIT_IP_PER_MIN", "-5"),
            ("PORT", "70000"),
            ("BIND_ADDR", "not-an-ip"),
        ] {
            let err = config_from(&[("GEONAMES_PATH", "g"), (var, value)]).unwrap_err();
            assert!(
                matches!(&err, ConfigError::Invalid { var: v, .. } if *v == var),
                "{var}={value} -> {err:?}"
            );
            assert!(err.to_string().contains(var));
        }
    }
}
