//! The CypherLog server: home records (property, rooms, features, items, vehicles, companies,
//! maintenance, warranties, pets, projects) on the shared `homebrew-server` crate.
//!
//! What every app has (accounts, sign-in, tokens, the change feed, drafts, files, jobs, backups,
//! MCP) is the crate's; this crate adds what SCHEMA.md says CypherLog adds.

// SQL rows are read as tuples beside their query, as in the crate (its SPEC §7).
#![allow(clippy::type_complexity, clippy::too_many_arguments)]

use std::sync::Arc;

use homebrew_server::App;

pub mod cards;
pub mod check;
pub mod files;
pub mod jobs;
pub mod mcp;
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
    }));
    a.jobs = vec![("due_scan", jobs::due_scan_handler())];
    a.events = vec![jobs::MAINTENANCE_DUE, jobs::WARRANTY_EXPIRING];
    a.mcp_tools = mcp::tools();
    a.scheduler = vec![jobs::producer()];
    a.file_refs = vec![("record_files", "sha256")];
    a.checks = vec![Arc::new(check::due_dates)];
    // A child's card opens its parent's page (SCHEMA §4).
    a.card_url = Some(Arc::new(|_slug, rt, rec| match &rt.parent {
        Some(p) => format!("/{}/{}", parent_plural(p.rtype), rec.str(p.field).unwrap_or("")),
        None => format!("/{}/{}", rt.plural, rec.id),
    }));
    a
}

fn parent_plural(t: &str) -> &'static str {
    match t {
        "property" => "properties",
        "company" => "companies",
        "maintenance" => "maintenance",
        "pet" => "pets",
        "project" => "projects",
        _ => "records",
    }
}
