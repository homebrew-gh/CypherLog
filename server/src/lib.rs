//! The CypherLog server: home records (property, rooms, features, items, vehicles, companies,
//! maintenance, warranties, pets, projects) on the shared `homebrew-server` crate.
//!
//! What every app has (accounts, sign-in, tokens, the change feed, drafts, files, jobs, backups,
//! MCP) is the crate's; this crate adds what SCHEMA.md says CypherLog adds.

// SQL rows are read as tuples beside their query, as in the crate (its SPEC §7).
#![allow(clippy::type_complexity, clippy::too_many_arguments)]

use std::sync::Arc;

use homebrew_server::records::Record;
use homebrew_server::App;

pub mod cards;
pub mod check;
pub mod files;
pub mod jobs;
pub mod mcp;
pub mod payments;
pub mod receipts;
pub mod routes;
pub mod rules;
pub mod schema;
pub mod types;

/// The app description the crate runs.
pub fn app() -> App {
    let mut a = App::new("cypherlog", env!("CARGO_PKG_VERSION"), schema::MIGRATIONS);
    a.records = types::record_types();
    // Household records are shared work (SCHEMA §1.4, proposal P4).
    a.edit_policy = homebrew_server::records::EditPolicy::HouseholdContributors;
    a.routes = Some(Arc::new(|t| {
        routes::register(t);
        files::register(t);
        payments::register(t);
        receipts::register(t);
    }));
    a.jobs = vec![("due_scan", jobs::due_scan_handler())];
    a.events = vec![jobs::MAINTENANCE_DUE, jobs::WARRANTY_EXPIRING];
    a.mcp_tools = mcp::tools();
    a.scheduler = vec![jobs::producer()];
    a.file_refs = vec![("record_files", "sha256"), ("payment_receipts", "sha256")];
    a.checks = vec![Arc::new(check::due_dates)];
    a.card_url = Some(Arc::new(|_slug, rt, rec| page_of(rt.name, rec)));
    a
}

/// The page of the web app that shows a record (`src/AppRouter.tsx`). A child opens its parent's; what
/// has no page of its own opens the page it is listed on.
pub fn page_of(t: &str, rec: &Record) -> String {
    let of = |field: &str| rec.str(field).unwrap_or("");
    match t {
        "item" => format!("/asset/appliance/{}", rec.id),
        "vehicle" | "company" | "warranty" => format!("/asset/{t}/{}", rec.id),
        "pet" | "project" => format!("/{t}/{}", rec.id),
        "work_log" => format!("/asset/company/{}", of("company_id")),
        "vet_visit" => format!("/pet/{}", of("pet_id")),
        "project_entry" | "task" | "material" | "research_note" => format!("/project/{}", of("project_id")),
        "maintenance" if !of("item_id").is_empty() => format!("/appliance/{}/maintenance", of("item_id")),
        "maintenance" if !of("vehicle_id").is_empty() => format!("/vehicle/{}/maintenance", of("vehicle_id")),
        "maintenance" if !of("pet_id").is_empty() => format!("/pet/{}", of("pet_id")),
        "utility_reading" => "/?tab=utilities".into(),
        _ => "/".into(),
    }
}
