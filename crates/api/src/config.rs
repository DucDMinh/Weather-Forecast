//! Runtime configuration read from environment variables.
//!
//! | Env var                  | Required | Default   |
//! |--------------------------|----------|-----------|
//! | `GEONAMES_PATH`          | yes      | —         |
//! | `DATABASE_URL`           | no       | — (secret, Postgres disabled when absent or blank) |
//! | `BILLING_REF_SECRET`     | yes if `DATABASE_URL` | — (secret, HMAC key for `billingRef`, R-06) |
//! | `GOOGLE_PLAY_PACKAGE` | no | — (required with Google Play service account) |
//! | `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | no | — (secret, required with Play package) |
//! | `FCM_PROJECT_ID`         | no       | — (Firebase project id; push sender is disabled when absent) |
//! | `FCM_SERVICE_ACCOUNT_JSON` | no    | — (secret, service account for FCM HTTP v1; disabled when absent) |
//! | `PLAY_REQUERY_TTL_SECS` | no | `21600` (6 hours, see decision #52) |
//! | `OWM_API_KEY`            | yes      | — (secret, never logged) |
//! | `WEATHER_PROVIDER`       | no       | `owm` (the only accepted value) |
//! | `WEATHER_CACHE_TTL_SECS` | no       | `600`     |
//! | `WEATHER_CACHE_MAX_ENTRIES` | no    | `5000` (>= 1) |
//! | `RATE_LIMIT_IP_PER_MIN`  | no       | `300` (>= 1)  |
//! | `BIND_ADDR`              | no       | `0.0.0.0` |
//! | `PORT`                   | no       | `8080`    |

use std::fmt;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::num::{NonZeroU32, NonZeroUsize};
use std::path::PathBuf;
use std::time::Duration;

const DEFAULT_CACHE_TTL_SECS: u64 = 600;
const DEFAULT_BIND_IP: IpAddr = IpAddr::V4(Ipv4Addr::UNSPECIFIED);
const DEFAULT_PORT: u16 = 8080;
/// Play is re-queried for a stored subscription at most once per this many seconds (decision #52).
const DEFAULT_PLAY_REQUERY_TTL_SECS: u64 = 21_600;
/// Max weather cache entries (cache keys are ~1.1 km cells x lang, so a coordinate sweep
/// would otherwise grow memory without bound).
pub const DEFAULT_WEATHER_CACHE_MAX_ENTRIES: NonZeroUsize = NonZeroUsize::new(5_000).unwrap();
/// Requests per minute from one source IP across all install ids. 5x the per-install limit
/// so several users behind one carrier NAT IP are not throttled.
pub const DEFAULT_RATE_LIMIT_IP_PER_MIN: NonZeroU32 = NonZeroU32::new(300).unwrap();

/// OpenWeatherMap API key (`OWM_API_KEY`, R-70). `Debug` is redacted so `Config` can be logged.
#[derive(Clone, PartialEq, Eq)]
pub struct OwmApiKey(String);

impl OwmApiKey {
    pub fn new(value: impl Into<String>) -> Self {
        Self(value.into())
    }

    /// Raw key for the upstream query string only. Never log or format this value.
    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for OwmApiKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("OwmApiKey(<redacted>)")
    }
}

/// Postgres connection URL. It may contain credentials, so its debug form is redacted.
#[derive(Clone)]
pub struct DatabaseUrl(String);

impl DatabaseUrl {
    pub(crate) fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for DatabaseUrl {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("DatabaseUrl(<redacted>)")
    }
}

/// HMAC key deriving `billingRef` from `install_id` (`BILLING_REF_SECRET`, R-06).
/// `Debug` is redacted; the raw value is only read by `installs::billing_ref`.
#[derive(Clone, PartialEq, Eq)]
pub struct BillingRefSecret(String);

impl BillingRefSecret {
    pub fn new(value: impl Into<String>) -> Self {
        Self(value.into())
    }

    /// Raw key for the HMAC only. Never log or format this value.
    pub(crate) fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for BillingRefSecret {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("BillingRefSecret(<redacted>)")
    }
}

/// Google Play service account JSON. Its content must stay out of logs.
#[derive(Clone)]
pub struct PlayServiceAccount(String);

impl std::fmt::Debug for PlayServiceAccount {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("[redacted]")
    }
}

impl PlayServiceAccount {
    pub(crate) fn key(&self) -> anyhow::Result<yup_oauth2::ServiceAccountKey> {
        serde_json::from_str(&self.0)
            .map_err(|_| anyhow::anyhow!("invalid GOOGLE_PLAY_SERVICE_ACCOUNT_JSON"))
    }
}

/// Firebase service account JSON for FCM HTTP v1 (`FCM_SERVICE_ACCOUNT_JSON`). Its content is
/// a private key, so `Debug` is redacted and the raw text never leaves this module.
#[derive(Clone)]
pub struct FcmServiceAccount(String);

impl FcmServiceAccount {
    pub fn new(json: impl Into<String>) -> Self {
        Self(json.into())
    }

    /// Parsed key for OAuth JWT signing. The error deliberately omits the JSON text.
    pub fn key(&self) -> anyhow::Result<yup_oauth2::ServiceAccountKey> {
        serde_json::from_str(&self.0)
            .map_err(|_| anyhow::anyhow!("invalid FCM_SERVICE_ACCOUNT_JSON"))
    }
}

impl fmt::Debug for FcmServiceAccount {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("FcmServiceAccount(<redacted>)")
    }
}

#[derive(Debug, Clone)]
pub struct Config {
    pub bind_addr: SocketAddr,
    pub cache_ttl: Duration,
    pub cache_max_entries: NonZeroUsize,
    pub rate_limit_ip_per_min: NonZeroU32,
    /// Backend always serves real OWM weather; there is no runtime fixture mode.
    pub owm_api_key: OwmApiKey,
    pub geonames_path: PathBuf,
    pub database_url: Option<DatabaseUrl>,
    /// Present whenever `database_url` is (checked in `from_lookup`).
    pub billing_ref_secret: Option<BillingRefSecret>,
    pub google_play_package: Option<String>,
    pub google_play_service_account: Option<PlayServiceAccount>,
    /// FCM sender needs both this and `fcm_service_account`; either missing disables it.
    pub fcm_project_id: Option<String>,
    pub fcm_service_account: Option<FcmServiceAccount>,
    pub play_requery_ttl_secs: u64,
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
        let database_url = lookup("DATABASE_URL")
            .map(|value| value.trim().to_owned())
            .filter(|value| !value.is_empty())
            .map(DatabaseUrl);
        let billing_ref_secret = lookup("BILLING_REF_SECRET")
            .map(|value| value.trim().to_owned())
            .filter(|value| !value.is_empty())
            .map(BillingRefSecret::new);
        if database_url.is_some() && billing_ref_secret.is_none() {
            return Err(ConfigError::Missing("BILLING_REF_SECRET"));
        }

        if let Some(other) = lookup("WEATHER_PROVIDER").filter(|value| value != "owm") {
            return Err(invalid("WEATHER_PROVIDER", &other, "owm"));
        }
        let owm_api_key = lookup("OWM_API_KEY")
            .map(|value| value.trim().to_owned())
            .filter(|value| !value.is_empty())
            .map(OwmApiKey::new)
            .ok_or(ConfigError::Missing("OWM_API_KEY"))?;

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

        let google_play_package = lookup("GOOGLE_PLAY_PACKAGE")
            .map(|value| value.trim().to_owned())
            .filter(|value| !value.is_empty());
        let google_play_service_account = lookup("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON")
            .filter(|value| !value.trim().is_empty())
            .map(PlayServiceAccount);
        // Optional: a missing or blank value only disables the FCM sender, never startup.
        let fcm_project_id = optional_trimmed(&lookup, "FCM_PROJECT_ID");
        let fcm_service_account =
            optional_trimmed(&lookup, "FCM_SERVICE_ACCOUNT_JSON").map(FcmServiceAccount::new);
        // Zero would re-query Play on every /v1/me, so the parser rejects it (m8).
        let play_requery_ttl_secs = parse_or::<std::num::NonZeroU64>(
            "PLAY_REQUERY_TTL_SECS",
            &lookup,
            std::num::NonZeroU64::new(DEFAULT_PLAY_REQUERY_TTL_SECS)
                .expect("default re-query TTL is positive"),
            "positive integer (seconds)",
        )?
        .get();

        Ok(Config {
            bind_addr: SocketAddr::new(bind_ip, port),
            cache_ttl: Duration::from_secs(cache_ttl_secs),
            cache_max_entries,
            rate_limit_ip_per_min,
            owm_api_key,
            geonames_path,
            database_url,
            billing_ref_secret,
            google_play_package,
            google_play_service_account,
            fcm_project_id,
            fcm_service_account,
            play_requery_ttl_secs,
        })
    }
}

/// Trimmed env value, or `None` when unset or blank.
fn optional_trimmed(lookup: &impl Fn(&str) -> Option<String>, var: &str) -> Option<String> {
    lookup(var)
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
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

    const FAKE_KEY: &str = "test-key-value";

    #[test]
    fn defaults_apply_when_only_required_vars_are_set() {
        let config = config_from(&[
            ("GEONAMES_PATH", "data/cities15000.txt"),
            ("OWM_API_KEY", FAKE_KEY),
        ])
        .unwrap();
        assert_eq!(config.cache_ttl, Duration::from_secs(600));
        assert_eq!(config.cache_max_entries.get(), 5_000);
        assert_eq!(config.rate_limit_ip_per_min.get(), 300);
        assert_eq!(config.owm_api_key, OwmApiKey::new(FAKE_KEY));
        assert_eq!(config.geonames_path, PathBuf::from("data/cities15000.txt"));
        assert_eq!(config.bind_addr, "0.0.0.0:8080".parse().unwrap());
    }

    #[test]
    fn explicit_values_override_defaults() {
        let config = config_from(&[
            ("GEONAMES_PATH", "/geo.txt"),
            ("WEATHER_PROVIDER", "owm"),
            ("OWM_API_KEY", "  test-key  "),
            ("WEATHER_CACHE_TTL_SECS", "60"),
            ("WEATHER_CACHE_MAX_ENTRIES", "10"),
            ("RATE_LIMIT_IP_PER_MIN", "120"),
            ("BIND_ADDR", "127.0.0.1"),
            ("PORT", "3000"),
        ])
        .unwrap();
        assert_eq!(config.owm_api_key, OwmApiKey::new("test-key"));
        assert_eq!(config.cache_ttl, Duration::from_secs(60));
        assert_eq!(config.cache_max_entries.get(), 10);
        assert_eq!(config.rate_limit_ip_per_min.get(), 120);
        assert_eq!(config.bind_addr, "127.0.0.1:3000".parse().unwrap());
    }

    #[test]
    fn play_requery_ttl_defaults_to_six_hours_and_rejects_zero() {
        let defaults = config_from(&[("GEONAMES_PATH", "/geo.txt"), ("OWM_API_KEY", FAKE_KEY)]);
        assert_eq!(defaults.unwrap().play_requery_ttl_secs, 21_600);

        // 0 would re-query Play on every /v1/me, so it must fail at startup.
        let zero = config_from(&[
            ("GEONAMES_PATH", "/geo.txt"),
            ("OWM_API_KEY", FAKE_KEY),
            ("PLAY_REQUERY_TTL_SECS", "0"),
        ])
        .unwrap_err();
        assert_eq!(
            zero,
            ConfigError::Invalid {
                var: "PLAY_REQUERY_TTL_SECS",
                value: "0".to_owned(),
                expected: "positive integer (seconds)",
            }
        );
    }

    #[test]
    fn missing_geonames_path_names_the_variable() {
        let err = config_from(&[("OWM_API_KEY", FAKE_KEY)]).unwrap_err();
        assert_eq!(err, ConfigError::Missing("GEONAMES_PATH"));
        assert!(err.to_string().contains("GEONAMES_PATH"));

        let blank = config_from(&[("GEONAMES_PATH", "  "), ("OWM_API_KEY", FAKE_KEY)]).unwrap_err();
        assert_eq!(blank, ConfigError::Missing("GEONAMES_PATH"));
    }

    #[test]
    fn missing_owm_api_key_fails_at_startup_naming_the_variable() {
        let err = config_from(&[("GEONAMES_PATH", "g")]).unwrap_err();
        assert_eq!(err, ConfigError::Missing("OWM_API_KEY"));
        assert!(err.to_string().contains("OWM_API_KEY"));

        for blank in ["", "   "] {
            let err = config_from(&[("GEONAMES_PATH", "g"), ("OWM_API_KEY", blank)]).unwrap_err();
            assert_eq!(err, ConfigError::Missing("OWM_API_KEY"), "{blank:?}");
            assert!(err.to_string().contains("OWM_API_KEY"));
        }
    }

    #[test]
    fn owm_is_the_only_accepted_weather_provider() {
        let with_default = config_from(&[("GEONAMES_PATH", "g"), ("OWM_API_KEY", FAKE_KEY)]);
        assert!(with_default.is_ok());
        let explicit_owm = config_from(&[
            ("GEONAMES_PATH", "g"),
            ("OWM_API_KEY", FAKE_KEY),
            ("WEATHER_PROVIDER", "owm"),
        ]);
        assert!(explicit_owm.is_ok());

        for value in ["fixture", "yahoo", "OWM", "", "   "] {
            let err = config_from(&[
                ("GEONAMES_PATH", "g"),
                ("OWM_API_KEY", FAKE_KEY),
                ("WEATHER_PROVIDER", value),
            ])
            .unwrap_err();
            assert!(
                matches!(
                    &err,
                    ConfigError::Invalid { var: "WEATHER_PROVIDER", expected, .. } if *expected == "owm"
                ),
                "{value:?} -> {err:?}"
            );
            assert!(err.to_string().contains("WEATHER_PROVIDER"));
            assert!(!err.to_string().contains(FAKE_KEY));
        }
    }

    #[test]
    fn api_key_is_redacted_in_debug_output() {
        let config = config_from(&[
            ("GEONAMES_PATH", "g"),
            ("OWM_API_KEY", "super-secret-value"),
        ])
        .unwrap();
        let debug = format!("{config:?}");
        assert!(!debug.contains("super-secret-value"), "{debug}");
        assert!(debug.contains("<redacted>"), "{debug}");
    }

    #[test]
    fn billing_ref_secret_is_required_only_when_database_url_is_set() {
        let without_db = config_from(&[("GEONAMES_PATH", "g"), ("OWM_API_KEY", FAKE_KEY)]).unwrap();
        assert!(without_db.billing_ref_secret.is_none());

        let with_db = config_from(&[
            ("GEONAMES_PATH", "g"),
            ("OWM_API_KEY", FAKE_KEY),
            ("DATABASE_URL", "postgres://localhost/db"),
            ("BILLING_REF_SECRET", "  secret-value  "),
        ])
        .unwrap();
        assert_eq!(
            with_db.billing_ref_secret,
            Some(BillingRefSecret::new("secret-value"))
        );

        for secret in [None, Some("   ")] {
            let mut vars = vec![
                ("GEONAMES_PATH", "g"),
                ("OWM_API_KEY", FAKE_KEY),
                ("DATABASE_URL", "postgres://localhost/db"),
            ];
            if let Some(value) = secret {
                vars.push(("BILLING_REF_SECRET", value));
            }
            let err = config_from(&vars).unwrap_err();
            assert_eq!(err, ConfigError::Missing("BILLING_REF_SECRET"));
            assert!(err.to_string().contains("BILLING_REF_SECRET"));
        }
    }

    #[test]
    fn billing_ref_secret_is_redacted_in_debug_output() {
        let config = config_from(&[
            ("GEONAMES_PATH", "g"),
            ("OWM_API_KEY", FAKE_KEY),
            ("DATABASE_URL", "postgres://localhost/db"),
            ("BILLING_REF_SECRET", "super-secret-billing"),
        ])
        .unwrap();
        let debug = format!("{config:?}");
        assert!(!debug.contains("super-secret-billing"), "{debug}");
        assert!(debug.contains("BillingRefSecret(<redacted>)"), "{debug}");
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
            let err = config_from(&[
                ("GEONAMES_PATH", "g"),
                ("OWM_API_KEY", FAKE_KEY),
                (var, value),
            ])
            .unwrap_err();
            assert!(
                matches!(&err, ConfigError::Invalid { var: v, .. } if *v == var),
                "{var}={value} -> {err:?}"
            );
            assert!(err.to_string().contains(var));
        }
    }

    #[test]
    fn fcm_vars_are_optional_and_blank_values_count_as_unset() {
        let unset = config_from(&[("GEONAMES_PATH", "g"), ("OWM_API_KEY", FAKE_KEY)]).unwrap();
        assert!(unset.fcm_project_id.is_none());
        assert!(unset.fcm_service_account.is_none());

        let blank = config_from(&[
            ("GEONAMES_PATH", "g"),
            ("OWM_API_KEY", FAKE_KEY),
            ("FCM_PROJECT_ID", "   "),
            ("FCM_SERVICE_ACCOUNT_JSON", ""),
        ])
        .unwrap();
        assert!(blank.fcm_project_id.is_none());
        assert!(blank.fcm_service_account.is_none());

        let set = config_from(&[
            ("GEONAMES_PATH", "g"),
            ("OWM_API_KEY", FAKE_KEY),
            ("FCM_PROJECT_ID", "  demo-project  "),
            (
                "FCM_SERVICE_ACCOUNT_JSON",
                "{\"private_key\":\"secret-fcm-key\"}",
            ),
        ])
        .unwrap();
        assert_eq!(set.fcm_project_id.as_deref(), Some("demo-project"));
        assert!(set.fcm_service_account.is_some());
    }

    #[test]
    fn fcm_service_account_is_redacted_in_debug_output() {
        let config = config_from(&[
            ("GEONAMES_PATH", "g"),
            ("OWM_API_KEY", FAKE_KEY),
            (
                "FCM_SERVICE_ACCOUNT_JSON",
                "{\"private_key\":\"secret-fcm-key\"}",
            ),
        ])
        .unwrap();
        let debug = format!("{config:?}");
        assert!(!debug.contains("secret-fcm-key"), "{debug}");
        assert!(debug.contains("FcmServiceAccount(<redacted>)"), "{debug}");
    }
}
