//! CypherLog's MCP tools (SCHEMA §5), each a thin call to its route with the agent's own token.

use std::sync::Arc;

use axum::http::Method;
use serde_json::{json, Map, Value};

use homebrew_server::mcp::{arg, enc, McpTool};

/// Each type's route plural and the list filters SCHEMA §3.1 gives it.
pub const LIST_FILTERS: &[(&str, &str, &[&str])] = &[
    ("property", "properties", &["include_archived"]),
    ("room", "rooms", &["property_id"]),
    ("feature", "features", &["property_id"]),
    ("item", "items", &["property_id", "room_id", "category", "include_archived"]),
    ("vehicle", "vehicles", &["include_archived"]),
    ("company", "companies", &["service_type", "include_archived"]),
    ("work_log", "work-logs", &["company_id"]),
    ("maintenance", "maintenance", &["property_id", "item_id", "vehicle_id", "feature_id", "pet_id", "include_archived"]),
    ("completion", "completions", &["maintenance_id"]),
    ("warranty", "warranties", &["covers", "include_archived"]),
    ("pet", "pets", &["include_archived"]),
    ("vet_visit", "vet-visits", &["pet_id"]),
    ("project", "projects", &["property_id", "status", "include_archived"]),
    ("project_entry", "project-entries", &["project_id"]),
    ("task", "tasks", &["project_id", "is_completed"]),
    ("material", "materials", &["project_id", "is_purchased"]),
    ("research_note", "research-notes", &["project_id"]),
    ("utility_reading", "utility-readings", &["property_id", "company_id", "utility_type", "include_archived"]),
];

fn s(d: &str) -> Value {
    json!({"type": "string", "description": d})
}

fn tool(name: &'static str, description: &'static str, props: Value, required: &[&str], route: homebrew_server::mcp::RouteMap) -> McpTool {
    McpTool { name, description, input_schema: json!({"type": "object", "properties": props, "required": required}), route }
}

fn query_value(v: &Value) -> Option<String> {
    match v {
        Value::String(x) => Some(x.clone()),
        Value::Bool(b) => Some(b.to_string()),
        Value::Number(n) => Some(n.to_string()),
        _ => None,
    }
}

fn opt_int(a: &Map<String, Value>, k: &str) -> Result<Option<i64>, String> {
    match a.get(k) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => v.as_i64().map(Some).ok_or_else(|| format!("{k} must be a whole number")),
    }
}

pub fn tools() -> Vec<McpTool> {
    vec![
        tool(
            "list_properties",
            "List the household's properties.",
            json!({"household": s("household slug")}),
            &["household"],
            Arc::new(|a| Ok((Method::GET, format!("/api/v1/households/{}/properties", enc(arg(a, "household")?)), None))),
        ),
        tool(
            "list_records",
            "List records of one type (property, room, feature, item, vehicle, company, work_log, maintenance, completion, warranty, pet, vet_visit, project, project_entry, task, material, research_note, utility_reading), with that type's filters.",
            json!({
                "household": s("household slug"),
                "type": s("record type"),
                "filters": {"type": "object", "description": "filters for the type, e.g. {\"property_id\": \"…\"}"},
                "limit": {"type": "integer"},
                "cursor": s("next_cursor from the previous page"),
            }),
            &["household", "type"],
            Arc::new(|a| {
                let t = arg(a, "type")?;
                let (_, plural, allowed) = LIST_FILTERS.iter().find(|(n, _, _)| *n == t).ok_or("unknown type")?;
                let mut q = vec![];
                if let Some(f) = a.get("filters") {
                    let f = f.as_object().ok_or("filters must be an object")?;
                    for (k, v) in f {
                        if !allowed.contains(&k.as_str()) {
                            return Err(format!("unknown filter {k}"));
                        }
                        let v = query_value(v).ok_or_else(|| format!("filter {k} must be a string, number or boolean"))?;
                        q.push(format!("{}={}", enc(k), enc(&v)));
                    }
                }
                if let Some(l) = opt_int(a, "limit")? {
                    q.push(format!("limit={l}"));
                }
                if let Some(c) = a.get("cursor").and_then(Value::as_str) {
                    q.push(format!("cursor={}", enc(c)));
                }
                let mut p = format!("/api/v1/households/{}/{plural}", enc(arg(a, "household")?));
                if !q.is_empty() {
                    p.push('?');
                    p.push_str(&q.join("&"));
                }
                Ok((Method::GET, p, None))
            }),
        ),
        tool(
            "maintenance_due",
            "Maintenance due within a number of days (default 30), overdue first.",
            json!({"household": s("household slug"), "within_days": {"type": "integer"}, "property_id": s("only this property")}),
            &["household"],
            Arc::new(|a| {
                let mut q = vec![];
                if let Some(d) = opt_int(a, "within_days")? {
                    q.push(format!("within_days={d}"));
                }
                if let Some(p) = a.get("property_id").and_then(Value::as_str) {
                    q.push(format!("property_id={}", enc(p)));
                }
                let mut p = format!("/api/v1/households/{}/maintenance/due", enc(arg(a, "household")?));
                if !q.is_empty() {
                    p.push('?');
                    p.push_str(&q.join("&"));
                }
                Ok((Method::GET, p, None))
            }),
        ),
        tool(
            "warranties_expiring",
            "Warranties ending within a number of days (default 60), and those ended in the last 30.",
            json!({"household": s("household slug"), "within_days": {"type": "integer"}}),
            &["household"],
            Arc::new(|a| {
                let mut p = format!("/api/v1/households/{}/warranties/expiring", enc(arg(a, "household")?));
                if let Some(d) = opt_int(a, "within_days")? {
                    p.push_str(&format!("?within_days={d}"));
                }
                Ok((Method::GET, p, None))
            }),
        ),
        tool(
            "project_summary",
            "A project's budget, spending by category, tasks and diary entries.",
            json!({"household": s("household slug"), "project_id": s("project id")}),
            &["household", "project_id"],
            Arc::new(|a| {
                Ok((Method::GET, format!("/api/v1/households/{}/projects/{}/summary", enc(arg(a, "household")?), enc(arg(a, "project_id")?)), None))
            }),
        ),
        tool(
            "record_history",
            "An item's, vehicle's, home feature's or pet's maintenance, warranties, bills and vet visits.",
            json!({"household": s("household slug"), "ref": s("cypherlog:<type>:<id>")}),
            &["household", "ref"],
            Arc::new(|a| Ok((Method::GET, format!("/api/v1/households/{}/history?ref={}", enc(arg(a, "household")?), enc(arg(a, "ref")?)), None))),
        ),
        tool(
            "utility_summary",
            "Usage totals, daily averages, bill totals, effective unit rates, prior-period and year-over-year changes per utility type.",
            json!({
                "household": s("household slug"),
                "utility_type": s("optional utility type: electric, gas, water, sewer, propane, oil, solar, other"),
                "property_id": s("optional property id"),
                "months": {"type": "integer", "description": "window in months (1-60, default 12)"},
            }),
            &["household"],
            Arc::new(|a| {
                let mut q = vec![];
                if let Some(u) = a.get("utility_type").and_then(Value::as_str) {
                    q.push(format!("utility_type={}", enc(u)));
                }
                if let Some(pr) = a.get("property_id").and_then(Value::as_str) {
                    q.push(format!("property_id={}", enc(pr)));
                }
                if let Some(m) = opt_int(a, "months")? {
                    q.push(format!("months={m}"));
                }
                let mut p = format!("/api/v1/households/{}/utility-readings/summary", enc(arg(a, "household")?));
                if !q.is_empty() {
                    p.push('?');
                    p.push_str(&q.join("&"));
                }
                Ok((Method::GET, p, None))
            }),
        ),
    ]
}
