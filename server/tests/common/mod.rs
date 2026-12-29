//! Shared test setup: a household with every role, and one record of every type.
#![allow(dead_code)]

#[allow(unused_imports)]
pub use homebrew_server::testkit::{Cred, Person, Resp, TestServer};
pub use serde_json::{json, Value};

pub struct World {
    pub ts: TestServer,
    /// Household `home`: olive (owner), max (contributor), rita (reader).
    pub home: String,
    /// Household `away`: sam (owner).
    pub away: String,
    pub owner: Person,
    pub member: Person,
    pub reader: Person,
    pub stranger: Person,
    pub admin: Person,
}

pub fn world() -> World {
    world_with(cypherlog::app())
}

/// The same world on an app the test changed first.
pub fn world_with(app: homebrew_server::App) -> World {
    let ts = TestServer::new(app);
    let owner = ts.person("olive", false);
    let member = ts.person("max", false);
    let reader = ts.person("rita", false);
    let stranger = ts.person("sam", false);
    let admin = ts.person("ada", true);
    let home = ts.household("home", &owner);
    ts.join(&home, &member, "contributor");
    ts.join(&home, &reader, "reader");
    let away = ts.household("away", &stranger);
    World { ts, home, away, owner, member, reader, stranger, admin }
}

pub fn b(p: &Person) -> Cred<'_> {
    Cred::Bearer(&p.session)
}

pub fn id(v: &Value) -> String {
    v["id"].as_str().unwrap_or_else(|| panic!("no id in {v}")).to_string()
}

/// Every record type: (type, plural).
pub const TYPES: &[(&str, &str)] = &[
    ("property", "properties"),
    ("room", "rooms"),
    ("feature", "features"),
    ("item", "items"),
    ("vehicle", "vehicles"),
    ("company", "companies"),
    ("work_log", "work-logs"),
    ("maintenance", "maintenance"),
    ("completion", "completions"),
    ("warranty", "warranties"),
    ("pet", "pets"),
    ("vet_visit", "vet-visits"),
    ("project", "projects"),
    ("project_entry", "project-entries"),
    ("task", "tasks"),
    ("material", "materials"),
    ("research_note", "research-notes"),
    ("utility_reading", "utility-readings"),
];

pub fn plural(t: &str) -> &'static str {
    TYPES.iter().find(|(n, _)| *n == t).map(|(_, p)| *p).unwrap_or_else(|| panic!("type {t}"))
}

/// The body for one record of type `t`; `parents` names already-made records by type.
pub fn body_for(t: &str, parents: &std::collections::HashMap<&'static str, String>, n: usize) -> Value {
    let p = |k: &str| parents.get(k).cloned().unwrap_or_default();
    match t {
        "property" => json!({"name": format!("House {n}"), "address": "1 Main St", "year_built": 1990}),
        "room" => json!({"property_id": p("property"), "name": format!("Kitchen {n}"), "position": n}),
        "feature" => json!({"property_id": p("property"), "name": format!("Gutters {n}")}),
        "item" => json!({"room_id": p("room"), "name": format!("Fridge {n}"), "manufacturer": "Acme", "purchase_date": "2022-03-15", "price_amount": "899.99", "currency": "USD"}),
        "vehicle" => json!({"name": format!("Truck {n}"), "vehicle_type": "Personal Vehicle", "make": "Ford", "year": "2019", "mileage": 42000.5, "purchase_date": "2020-06-01"}),
        "company" => json!({"name": format!("Plumbing Co {n}"), "service_type": "Plumber", "rating": 4}),
        "work_log" => json!({"company_id": p("company"), "description": "Fixed the sink", "date_start": "2024-02-01", "total_amount": "150", "currency": "USD"}),
        "maintenance" => json!({"item_id": p("item"), "description": format!("Replace filter {n}"), "frequency_value": 6, "frequency_unit": "months", "parts": [{"name": "filter"}]}),
        "completion" => json!({"maintenance_id": p("maintenance"), "completed_date": "2024-05-01", "cost_amount": "25", "currency": "USD"}),
        "warranty" => json!({"name": format!("Fridge warranty {n}"), "warranty_type": "Manufacturer", "start_date": "2022-03-15", "length_value": 5, "length_unit": "years"}),
        "pet" => json!({"name": format!("Rex {n}"), "pet_type": "Dog", "breed": "Lab", "birth_date": "2020-01-01"}),
        "vet_visit" => json!({"pet_id": p("pet"), "visit_date": "2024-04-02", "visit_type": "checkup", "reason": "Annual", "cost_amount": "80", "currency": "USD"}),
        "project" => json!({"name": format!("Deck {n}"), "status": "in_progress", "budget_amount": "5000", "currency": "USD", "property_id": p("property")}),
        "project_entry" => json!({"project_id": p("project"), "entry_date": "2024-06-01", "title": "Day one", "body": "Dug the post holes"}),
        "task" => json!({"project_id": p("project"), "description": "Buy lumber", "priority": "high", "due_date": "2024-07-01"}),
        "material" => json!({"project_id": p("project"), "name": "Lumber", "category": "materials", "total_amount": "1200", "actual_amount": "1150.5", "currency": "USD", "is_purchased": true}),
        "research_note" => json!({"project_id": p("project"), "title": "Stain options", "body": "Oil based lasts longer", "quotes": ["Quote A"]}),
        "utility_reading" => json!({"property_id": p("property"), "company_id": p("company"), "utility_type": "electric", "period_start": "2024-04-01", "period_end": "2024-05-01", "usage_amount": 840.5, "unit": "kWh", "bill_amount": "132.40", "currency": "USD"}),
        _ => panic!("type {t}"),
    }
}

/// One record of every type, made by `who` in `slug` with `visibility` (children take their
/// parent's). Returns (type, id) in creation order.
pub async fn make_all(ts: &TestServer, who: Cred<'_>, slug: &str, visibility: &str, n: usize) -> Vec<(&'static str, String)> {
    let mut made: std::collections::HashMap<&'static str, String> = Default::default();
    let mut out = vec![];
    for (t, pl) in TYPES {
        let mut body = body_for(t, &made, n);
        let is_child = ["room", "feature", "work_log", "completion", "vet_visit", "project_entry", "task", "material", "research_note"].contains(t);
        if !is_child {
            body["visibility"] = json!(visibility);
        }
        let r = ts.post(&format!("/api/v1/households/{slug}/{pl}"), who, &body).await;
        assert_eq!(r.code(), 201, "create {t}: {}", String::from_utf8_lossy(&r.body));
        let i = id(&r.json);
        made.insert(t, i.clone());
        out.push((*t, i));
    }
    out
}

/// Call an MCP tool over `/mcp`; returns `(is_error, text)`.
pub async fn mcp(ts: &TestServer, token: &str, tool: &str, args: Value) -> (bool, String) {
    let call = json!({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": tool, "arguments": args}});
    let r = ts.post("/mcp", Cred::Bearer(token), &call).await;
    assert_eq!(r.code(), 200, "mcp {tool}: {}", String::from_utf8_lossy(&r.body));
    let res = &r.json["result"];
    (res["isError"].as_bool().unwrap_or(false), res["content"][0]["text"].as_str().unwrap_or("").to_string())
}

/// The id of the first made record of type `t`.
pub fn of(made: &[(&'static str, String)], t: &str) -> String {
    made.iter().find(|(n, _)| *n == t).unwrap_or_else(|| panic!("no {t}")).1.clone()
}
