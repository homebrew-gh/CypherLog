//! CypherLog's own computations: due dates (SCHEMA §2.8), warranty end dates (§2.10), and exact
//! money sums (§1.2). Pure functions, so `check` and the tests use exactly what writes use.

use std::collections::BTreeMap;

use time::{Date, Duration, Month};

pub fn parse_date(s: &str) -> Option<Date> {
    let b = s.as_bytes();
    if b.len() != 10 || b[4] != b'-' || b[7] != b'-' {
        return None;
    }
    let y: i32 = s[0..4].parse().ok()?;
    let m: u8 = s[5..7].parse().ok()?;
    let d: u8 = s[8..10].parse().ok()?;
    Date::from_calendar_date(y, Month::try_from(m).ok()?, d).ok()
}

pub fn fmt_date(d: Date) -> String {
    format!("{:04}-{:02}-{:02}", d.year(), u8::from(d.month()), d.day())
}

fn days_in_month(y: i32, m: Month) -> u8 {
    m.length(y)
}

/// `d` plus `n` months, clamped to the month's last day (31 Jan + 1 month = 28 or 29 Feb).
pub fn add_months(d: Date, n: i64) -> Option<Date> {
    let total = d.year() as i64 * 12 + (u8::from(d.month()) as i64 - 1) + n;
    let y = total.div_euclid(12);
    let m = (total.rem_euclid(12) + 1) as u8;
    let y: i32 = y.try_into().ok()?;
    if !(1..=9999).contains(&y) {
        return None;
    }
    let month = Month::try_from(m).ok()?;
    let day = d.day().min(days_in_month(y, month));
    Date::from_calendar_date(y, month, day).ok()
}

/// `d` plus `n` of `unit` (`days`, `weeks`, `months`, `years`).
pub fn add_period(d: Date, n: i64, unit: &str) -> Option<Date> {
    match unit {
        "days" => d.checked_add(Duration::days(n)),
        "weeks" => d.checked_add(Duration::weeks(n)),
        "months" => add_months(d, n),
        "years" => add_months(d, n.checked_mul(12)?),
        _ => None,
    }
}

/// The schedule fields `next_due` needs.
#[derive(Debug, Clone)]
pub struct Schedule<'a> {
    pub is_log_only: bool,
    pub is_archived: bool,
    pub deleted: bool,
    pub frequency_value: Option<i64>,
    pub frequency_unit: Option<&'a str>,
    pub anchor_date: &'a str,
}

/// SCHEMA §2.8: the latest live completion + one period; else the first `anchor + k·period`
/// after `today` (k ≥ 1). `None` for log-only, archived and deleted schedules.
pub fn next_due(s: &Schedule<'_>, latest_completion: Option<&str>, today: &str) -> Option<String> {
    if s.is_log_only || s.is_archived || s.deleted {
        return None;
    }
    let (n, unit) = (s.frequency_value?, s.frequency_unit?);
    if n < 1 {
        return None;
    }
    if let Some(c) = latest_completion {
        return add_period(parse_date(c)?, n, unit).map(fmt_date);
    }
    let anchor = parse_date(s.anchor_date)?;
    let today = parse_date(today)?;
    // Estimate k from the span, then step to the first date after today. Each candidate is
    // computed from the anchor (never by repeated adding), so month clamping doesn't drift.
    let span_days = (today - anchor).whole_days().max(0);
    let per = match unit {
        "days" => n,
        "weeks" => 7 * n,
        "months" => 28 * n,
        "years" => 365 * n,
        _ => return None,
    };
    let mut k = (span_days / per).max(1);
    // Step back while the estimate overshoots, then forward to the first date after today.
    while k > 1 && add_period(anchor, (k - 1) * n, unit)? > today {
        k -= 1;
    }
    loop {
        let c = add_period(anchor, k * n, unit)?;
        if c > today {
            return Some(fmt_date(c));
        }
        k += 1;
    }
}

/// SCHEMA §2.10: the end date a length gives, from `start_date`, else `purchase_date`.
pub fn warranty_end(start: Option<&str>, purchase: Option<&str>, length_value: Option<i64>, length_unit: Option<&str>) -> Option<String> {
    let from = parse_date(start.or(purchase)?)?;
    let n = length_value?;
    if n < 1 {
        return None;
    }
    add_period(from, n, length_unit?).map(fmt_date)
}

/// A money amount in units of 10⁻⁸ (SCHEMA §1.2 allows 8 places), exact.
pub fn money(s: &str) -> Option<i128> {
    if !homebrew_server::records::valid_money(s) {
        return None;
    }
    let neg = s.starts_with('-');
    let t = s.trim_start_matches('-');
    let (int, frac) = t.split_once('.').unwrap_or((t, ""));
    let mut v: i128 = int.parse().ok()?;
    let mut f = frac.to_string();
    while f.len() < 8 {
        f.push('0');
    }
    v = v * 100_000_000 + f.parse::<i128>().ok()?;
    Some(if neg { -v } else { v })
}

/// Format units of 10⁻⁸ with at least two places and no trailing zeros past them.
pub fn fmt_money(v: i128) -> String {
    let neg = v < 0;
    let a = v.unsigned_abs();
    let int = a / 100_000_000;
    let mut frac = format!("{:08}", a % 100_000_000);
    while frac.len() > 2 && frac.ends_with('0') {
        frac.pop();
    }
    format!("{}{int}.{frac}", if neg { "-" } else { "" })
}

/// Sums kept per currency (a missing currency is the household's default, keyed `default`).
#[derive(Debug, Clone, Default)]
pub struct Sums(pub BTreeMap<String, i128>);

impl Sums {
    pub fn add(&mut self, amount: Option<&str>, currency: Option<&str>) {
        if let Some(v) = amount.and_then(money) {
            *self.0.entry(currency.unwrap_or("default").to_string()).or_insert(0) += v;
        }
    }
    pub fn to_json(&self) -> serde_json::Value {
        serde_json::Value::Object(self.0.iter().map(|(k, v)| (k.clone(), serde_json::json!(fmt_money(*v)))).collect())
    }
    /// For a card: `"120.00 USD + 5.00 EUR"`, or `—` when empty.
    pub fn display(&self) -> String {
        if self.0.is_empty() {
            return "—".into();
        }
        self.0
            .iter()
            .map(|(c, v)| if c == "default" { fmt_money(*v) } else { format!("{} {c}", fmt_money(*v)) })
            .collect::<Vec<_>>()
            .join(" + ")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sched<'a>(n: i64, unit: &'a str, anchor: &'a str) -> Schedule<'a> {
        Schedule { is_log_only: false, is_archived: false, deleted: false, frequency_value: Some(n), frequency_unit: Some(unit), anchor_date: anchor }
    }

    #[test]
    fn months_clamp() {
        assert_eq!(add_months(parse_date("2025-01-31").unwrap(), 1).map(fmt_date).unwrap(), "2025-02-28");
        assert_eq!(add_months(parse_date("2024-01-31").unwrap(), 1).map(fmt_date).unwrap(), "2024-02-29");
        assert_eq!(add_period(parse_date("2024-02-29").unwrap(), 1, "years").map(fmt_date).unwrap(), "2025-02-28");
    }

    #[test]
    fn next_due_rule() {
        // From the anchor, the first date after today.
        assert_eq!(next_due(&sched(3, "months", "2024-01-31"), None, "2024-06-01").unwrap(), "2024-07-31");
        assert_eq!(next_due(&sched(3, "months", "2024-01-31"), None, "2024-04-30").unwrap(), "2024-07-31");
        assert_eq!(next_due(&sched(3, "months", "2024-01-31"), None, "2024-04-29").unwrap(), "2024-04-30");
        // k ≥ 1: an anchor in the future still adds one period.
        assert_eq!(next_due(&sched(1, "years", "2030-05-01"), None, "2024-01-01").unwrap(), "2031-05-01");
        assert_eq!(next_due(&sched(2, "weeks", "2024-01-01"), None, "2024-01-15").unwrap(), "2024-01-29");
        assert_eq!(next_due(&sched(1, "days", "1990-01-01"), None, "2024-01-15").unwrap(), "2024-01-16");
        // A completion wins, even when overdue.
        assert_eq!(next_due(&sched(6, "months", "2020-01-01"), Some("2023-08-31"), "2025-01-01").unwrap(), "2024-02-29");
        let mut s = sched(1, "days", "2024-01-01");
        s.is_log_only = true;
        assert_eq!(next_due(&s, None, "2024-02-01"), None);
    }

    #[test]
    fn money_is_exact() {
        let mut s = Sums::default();
        for _ in 0..10 {
            s.add(Some("0.1"), Some("USD"));
        }
        s.add(Some("0.00000001"), Some("BTC"));
        s.add(Some("-2"), None);
        assert_eq!(s.to_json(), serde_json::json!({"BTC": "0.00000001", "USD": "1.00", "default": "-2.00"}));
    }
}
