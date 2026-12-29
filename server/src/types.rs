//! The 17 record types (SCHEMA.md §2), their rules (§1.3, §2.4, §2.8, §2.10, §2.13) and cards (§4).
//!
//! One hooks value (`Hooks`) serves every type and switches on the type's name, because most
//! rules (files, cards) are shared and the per-type parts are short.

use rusqlite::types::Value as SqlValue;
use rusqlite::{params, params_from_iter, OptionalExtension, Transaction};
use serde_json::{json, Map, Value};

use homebrew_server::auth::Caller;
use homebrew_server::records::{self, CardParts, Field, Kind, Record, RecordHooks, RecordType, WriteCtx};
use homebrew_server::{ApiError, ApiResult, State};

use crate::files;
use crate::rules::{self, Schedule, Sums};

const ITEM_CATEGORIES: &[&str] = &["appliance", "equipment", "tool", "electronics", "furniture", "other"];
const WATER: &[&str] = &["well", "municipal", "other"];
const SEWER: &[&str] = &["septic", "municipal", "other"];
const FREQ_UNITS: &[&str] = &["days", "weeks", "months", "years"];
const USAGE_UNITS: &[&str] = &["miles", "km", "hours"];
const CARE_TYPES: &[&str] = &["vaccine", "prescription", "care"];
const LENGTH_UNITS: &[&str] = &["weeks", "months", "years"];
const SEX: &[&str] = &["male", "female", "unknown"];
const VISIT_TYPES: &[&str] = &["checkup", "vaccination", "illness", "surgery", "dental", "grooming", "emergency", "follow_up", "other"];
const PROJECT_STATUS: &[&str] = &["planning", "in_progress", "on_hold", "completed"];
const PRIORITY: &[&str] = &["low", "medium", "high"];
const MATERIAL_CATEGORIES: &[&str] = &["materials", "labor", "rentals", "permits", "tools", "delivery", "other"];
const ANCHOR_SOURCES: &[&str] = &["subject", "created", "person"];
pub const UTILITY_TYPES: &[&str] = &["electric", "gas", "water", "sewer", "propane", "oil", "solar", "other"];
pub const UTILITY_UNITS: &[&str] = &["kWh", "therms", "CCF", "MCF", "gallons", "cu_ft", "liters", "m3", "other"];

const NAME: Kind = Kind::Text(200);
const SHORT: Kind = Kind::Text(200);
const LONG: Kind = Kind::LongText(20_000);
const READING: Kind = Kind::Real { min: 0.0, max: 1e12 };
const POSITION: Kind = Kind::Int { min: 0, max: 1_000_000 };

fn f(name: &'static str, kind: Kind) -> Field {
    Field::new(name, kind)
}
fn req(name: &'static str, kind: Kind) -> Field {
    Field::new(name, kind).required()
}
fn flag(name: &'static str) -> Field {
    Field::new(name, Kind::Bool).default(json!(false))
}
fn position() -> Field {
    Field::new("position", POSITION).default(json!(0))
}
fn list(name: &'static str, column: &'static str) -> Field {
    Field::list(name, column)
}

/// Every CypherLog record type, in SCHEMA §2's order.
pub fn record_types() -> Vec<RecordType> {
    let h = |t: &'static str| Hooks { t };
    vec![
        RecordType::new(
            "property",
            "properties",
            "properties",
            vec![
                req("name", NAME),
                flag("is_primary"),
                f("address", LONG),
                f("year_built", Kind::Int { min: 1000, max: 3000 }),
                f("square_footage", SHORT),
                f("lot_size", SHORT),
                f("bedrooms", Kind::Int { min: 0, max: 1000 }),
                f("bathrooms", Kind::Real { min: 0.0, max: 1000.0 }),
                f("roof_type", SHORT),
                f("roof_age", SHORT),
                f("hvac_type", SHORT),
                f("heating_cooling", SHORT),
                f("water_source", Kind::Enum(WATER)),
                f("sewer_type", Kind::Enum(SEWER)),
                f("notes", LONG),
                flag("is_archived"),
            ],
        )
        .archived("is_archived")
        .hooks(h("property")),
        RecordType::new(
            "room",
            "rooms",
            "rooms",
            vec![req("property_id", Kind::Ref("property")), req("name", NAME), f("floor", SHORT), f("notes", LONG), position()],
        )
        .child_of("property_id", "property")
        .order_by("position", false)
        .hooks(h("room")),
        RecordType::new(
            "feature",
            "features",
            "features",
            vec![req("property_id", Kind::Ref("property")), req("name", NAME), f("notes", LONG), position()],
        )
        .child_of("property_id", "property")
        .order_by("position", false)
        .hooks(h("feature")),
        RecordType::new(
            "item",
            "items",
            "items",
            vec![
                f("property_id", Kind::Ref("property")),
                f("room_id", Kind::Ref("room")),
                req("name", NAME),
                f("category", Kind::Enum(ITEM_CATEGORIES)).default(json!("appliance")),
                f("manufacturer", SHORT),
                f("model_number", SHORT),
                f("serial_number", SHORT),
                f("purchase_date", Kind::Date),
                f("price_amount", Kind::Money),
                f("currency", Kind::Currency),
                f("notes", LONG),
                flag("is_archived"),
            ],
        )
        .filters(&["property_id", "room_id", "category"])
        .archived("is_archived")
        .hooks(h("item")),
        RecordType::new(
            "vehicle",
            "vehicles",
            "vehicles",
            vec![
                req("name", NAME),
                req("vehicle_type", SHORT),
                f("make", SHORT),
                f("model", SHORT),
                f("year", SHORT),
                f("purchase_date", Kind::Date),
                f("purchase_price_amount", Kind::Money),
                f("currency", Kind::Currency),
                f("purchase_location", SHORT),
                f("license_plate", SHORT),
                f("mileage", READING),
                f("engine_hours", READING),
                f("hobbs_time", READING),
                f("fuel_type", SHORT),
                f("registration_number", SHORT),
                f("registration_expiry", Kind::Date),
                f("hull_id", SHORT),
                f("tail_number", SHORT),
                f("serial_number", SHORT),
                f("warranty_expiry", Kind::Date),
                f("notes", LONG),
                flag("is_archived"),
            ],
        )
        .archived("is_archived")
        .hooks(h("vehicle")),
        RecordType::new(
            "company",
            "companies",
            "companies",
            vec![
                req("name", NAME),
                req("service_type", SHORT),
                f("contact_name", SHORT),
                f("phone", SHORT),
                f("email", SHORT),
                f("website", Kind::Text(2000)),
                f("address", LONG),
                f("city", SHORT),
                f("state", SHORT),
                f("zip_code", SHORT),
                f("license_number", SHORT),
                f("insurance_info", LONG),
                flag("accepts_bitcoin"),
                f("rating", Kind::Int { min: 1, max: 5 }),
                f("notes", LONG),
                flag("is_archived"),
            ],
        )
        .filters(&["service_type"])
        .archived("is_archived")
        .hooks(h("company")),
        RecordType::new(
            "work_log",
            "work-logs",
            "work_logs",
            vec![
                req("company_id", Kind::Ref("company")),
                req("description", LONG),
                f("date_start", Kind::Date),
                f("date_end", Kind::Date),
                f("total_amount", Kind::Money),
                f("currency", Kind::Currency),
                f("notes", LONG),
            ],
        )
        .child_of("company_id", "company")
        .hooks(h("work_log")),
        RecordType::new(
            "maintenance",
            "maintenance",
            "maintenance",
            vec![
                f("item_id", Kind::Ref("item")),
                f("vehicle_id", Kind::Ref("vehicle")),
                f("feature_id", Kind::Ref("feature")),
                f("pet_id", Kind::Ref("pet")),
                f("care_type", Kind::Enum(CARE_TYPES)),
                req("description", LONG),
                flag("is_log_only"),
                f("frequency_value", Kind::Int { min: 1, max: 1000 }),
                f("frequency_unit", Kind::Enum(FREQ_UNITS)),
                f("usage_interval", Kind::Real { min: f64::MIN_POSITIVE, max: 1e12 }),
                f("usage_unit", Kind::Enum(USAGE_UNITS)),
                list("parts", "parts_json"),
                f("anchor_date", Kind::Date),
                f("anchor_source", Kind::Enum(ANCHOR_SOURCES)).derived(),
                f("next_due_date", Kind::Date).derived(),
                flag("is_archived"),
            ],
        )
        .filters(&["item_id", "vehicle_id", "feature_id", "pet_id"])
        .archived("is_archived")
        .hooks(h("maintenance")),
        RecordType::new(
            "completion",
            "completions",
            "completions",
            vec![
                req("maintenance_id", Kind::Ref("maintenance")),
                req("completed_date", Kind::Date),
                f("usage_reading", READING),
                f("cost_amount", Kind::Money),
                f("currency", Kind::Currency),
                list("parts", "parts_json"),
                f("notes", LONG),
            ],
        )
        .child_of("maintenance_id", "maintenance")
        .order_by("completed_date", true)
        .hooks(h("completion")),
        RecordType::new(
            "warranty",
            "warranties",
            "warranties",
            vec![
                req("name", NAME),
                req("warranty_type", SHORT),
                f("description", LONG),
                f("covered_item_name", SHORT),
                f("provider_name", SHORT),
                f("purchase_date", Kind::Date),
                f("purchase_price_amount", Kind::Money),
                f("currency", Kind::Currency),
                f("start_date", Kind::Date),
                f("end_date", Kind::Date),
                f("length_value", Kind::Int { min: 1, max: 1000 }),
                f("length_unit", Kind::Enum(LENGTH_UNITS)),
                flag("is_lifetime"),
                flag("is_registered"),
                f("registration_date", Kind::Date),
                f("registration_number", SHORT),
                f("registration_notes", LONG),
                flag("has_extended"),
                f("extended_provider", SHORT),
                f("extended_end_date", Kind::Date),
                f("extended_cost_amount", Kind::Money),
                f("extended_notes", LONG),
                f("notes", LONG),
                flag("is_archived"),
            ],
        )
        .archived("is_archived")
        .hooks(h("warranty")),
        RecordType::new(
            "pet",
            "pets",
            "pets",
            vec![
                req("name", NAME),
                req("pet_type", SHORT),
                f("species", SHORT),
                f("breed", SHORT),
                f("sex", Kind::Enum(SEX)),
                f("birth_date", Kind::Date),
                f("adoption_date", Kind::Date),
                f("weight", SHORT),
                f("color", SHORT),
                flag("is_neutered"),
                f("microchip_id", SHORT),
                f("license_number", SHORT),
                f("vet_clinic", SHORT),
                f("vet_phone", SHORT),
                f("allergies", LONG),
                f("medications", LONG),
                f("medical_conditions", LONG),
                f("last_vet_visit", Kind::Date),
                f("notes", LONG),
                flag("is_archived"),
            ],
        )
        .archived("is_archived")
        .hooks(h("pet")),
        RecordType::new(
            "vet_visit",
            "vet-visits",
            "vet_visits",
            vec![
                req("pet_id", Kind::Ref("pet")),
                req("visit_date", Kind::Date),
                req("visit_type", Kind::Enum(VISIT_TYPES)),
                req("reason", LONG),
                f("vet_clinic", SHORT),
                f("veterinarian", SHORT),
                f("diagnosis", LONG),
                f("treatment", LONG),
                f("prescriptions", LONG),
                f("weight", SHORT),
                list("vaccinations", "vaccinations_json"),
                f("follow_up_date", Kind::Date),
                f("follow_up_notes", LONG),
                f("cost_amount", Kind::Money),
                f("currency", Kind::Currency),
                f("notes", LONG),
            ],
        )
        .child_of("pet_id", "pet")
        .order_by("visit_date", true)
        .hooks(h("vet_visit")),
        RecordType::new(
            "project",
            "projects",
            "projects",
            vec![
                f("property_id", Kind::Ref("property")),
                req("name", NAME),
                f("description", LONG),
                f("status", Kind::Enum(PROJECT_STATUS)).default(json!("planning")),
                f("start_date", Kind::Date),
                f("target_date", Kind::Date),
                f("completion_date", Kind::Date),
                f("budget_amount", Kind::Money),
                f("currency", Kind::Currency),
                f("notes", LONG),
                flag("is_archived"),
            ],
        )
        .filters(&["property_id", "status"])
        .archived("is_archived")
        .hooks(h("project")),
        RecordType::new(
            "project_entry",
            "project-entries",
            "project_entries",
            vec![req("project_id", Kind::Ref("project")), req("entry_date", Kind::Date), f("title", SHORT), req("body", LONG)],
        )
        .child_of("project_id", "project")
        .order_by("entry_date", true)
        .hooks(h("project_entry")),
        RecordType::new(
            "task",
            "tasks",
            "tasks",
            vec![
                req("project_id", Kind::Ref("project")),
                req("description", LONG),
                flag("is_completed"),
                f("completed_date", Kind::Date),
                f("priority", Kind::Enum(PRIORITY)),
                f("due_date", Kind::Date),
                position(),
            ],
        )
        .child_of("project_id", "project")
        .filters(&["is_completed"])
        .order_by("position", false)
        .hooks(h("task")),
        RecordType::new(
            "material",
            "materials",
            "materials",
            vec![
                req("project_id", Kind::Ref("project")),
                req("name", NAME),
                f("category", Kind::Enum(MATERIAL_CATEGORIES)).default(json!("other")),
                f("quantity", Kind::Real { min: 0.0, max: 1e12 }),
                f("unit", SHORT),
                f("unit_price_amount", Kind::Money),
                f("total_amount", Kind::Money),
                f("estimated_amount", Kind::Money),
                f("actual_amount", Kind::Money),
                f("currency", Kind::Currency),
                flag("is_purchased"),
                f("purchased_date", Kind::Date),
                f("vendor", SHORT),
                f("notes", LONG),
            ],
        )
        .child_of("project_id", "project")
        .filters(&["is_purchased"])
        .hooks(h("material")),
        RecordType::new(
            "research_note",
            "research-notes",
            "research_notes",
            vec![req("project_id", Kind::Ref("project")), req("title", SHORT), req("body", LONG), list("quotes", "quotes_json")],
        )
        .child_of("project_id", "project")
        .hooks(h("research_note")),
        RecordType::new(
            "utility_reading",
            "utility-readings",
            "utility_readings",
            vec![
                f("property_id", Kind::Ref("property")),
                f("company_id", Kind::Ref("company")),
                req("utility_type", Kind::Enum(UTILITY_TYPES)),
                req("period_start", Kind::Date),
                req("period_end", Kind::Date),
                req("usage_amount", READING),
                req("unit", Kind::Enum(UTILITY_UNITS)),
                f("meter_start", READING),
                f("meter_end", READING),
                f("meter_id", SHORT),
                f("bill_amount", Kind::Money),
                f("currency", Kind::Currency),
                f("unit_rate", Kind::Money),
                flag("is_estimated"),
                f("notes", LONG),
                flag("is_archived"),
            ],
        )
        .filters(&["property_id", "company_id", "utility_type"])
        .archived("is_archived")
        .order_by("period_end", true)
        .hooks(h("utility_reading")),
    ]
}

pub struct Hooks {
    pub t: &'static str,
}

fn s<'a>(m: &'a Map<String, Value>, k: &str) -> Option<&'a str> {
    m.get(k).and_then(Value::as_str)
}
fn b(m: &Map<String, Value>, k: &str) -> bool {
    m.get(k).and_then(Value::as_bool).unwrap_or(false)
}
fn i(m: &Map<String, Value>, k: &str) -> Option<i64> {
    m.get(k).and_then(Value::as_i64)
}
fn invalid(field: &str) -> ApiError {
    ApiError::Validation(field.to_string())
}

impl RecordHooks for Hooks {
    fn validate(&self, m: &Map<String, Value>) -> ApiResult<()> {
        match self.t {
            "work_log" => {
                if let (Some(a), Some(z)) = (s(m, "date_start"), s(m, "date_end")) {
                    if a > z {
                        return Err(invalid("date_end"));
                    }
                }
            }
            "utility_reading" => {
                if let (Some(a), Some(z)) = (s(m, "period_start"), s(m, "period_end")) {
                    if a > z {
                        return Err(invalid("period_end"));
                    }
                }
            }
            "maintenance" => {
                let subjects = ["item_id", "vehicle_id", "feature_id", "pet_id"].iter().filter(|k| s(m, k).is_some()).count();
                if subjects > 1 {
                    return Err(invalid("subject"));
                }
                if s(m, "care_type").is_some() && s(m, "pet_id").is_none() {
                    return Err(invalid("care_type"));
                }
                let has_freq_val = i(m, "frequency_value").is_some();
                let has_freq_unit = s(m, "frequency_unit").is_some();
                if has_freq_val != has_freq_unit {
                    return Err(invalid("frequency_unit"));
                }
                let has_usage_val = m.get("usage_interval").is_some_and(|v| !v.is_null());
                let has_usage_unit = s(m, "usage_unit").is_some();
                if has_usage_val != has_usage_unit {
                    return Err(invalid("usage_unit"));
                }
                if !b(m, "is_log_only") && !has_freq_val && !has_usage_val {
                    return Err(invalid("frequency_value"));
                }
            }
            "warranty" => {
                if b(m, "is_lifetime") && s(m, "end_date").is_some() {
                    return Err(invalid("end_date"));
                }
                if i(m, "length_value").is_some() != s(m, "length_unit").is_some() {
                    return Err(invalid("length_unit"));
                }
            }
            _ => {}
        }
        Ok(())
    }

    fn derive(&self, tx: &Transaction<'_>, ctx: &WriteCtx<'_>, m: &mut Map<String, Value>) -> ApiResult<()> {
        match self.t {
            "item" => {
                // A room places the item in the room's property (SCHEMA §2.4).
                if let Some(room_id) = s(m, "room_id").map(str::to_string) {
                    let prop: Option<String> = tx
                        .query_row("SELECT property_id FROM rooms WHERE id = ?1", [&room_id], |r| r.get(0))
                        .optional()?;
                    let prop = prop.ok_or_else(|| ApiError::Validation("unknown record reference".into()))?;
                    match s(m, "property_id") {
                        Some(p) if p != prop => return Err(invalid("room_id")),
                        _ => {
                            m.insert("property_id".into(), json!(prop));
                        }
                    }
                }
            }
            "work_log" => {
                // A single day sets both dates.
                match (s(m, "date_start").map(str::to_string), s(m, "date_end").map(str::to_string)) {
                    (Some(a), None) => {
                        m.insert("date_end".into(), json!(a));
                    }
                    (None, Some(z)) => {
                        m.insert("date_start".into(), json!(z));
                    }
                    _ => {}
                }
            }
            "maintenance" => derive_schedule(tx, ctx, m)?,
            "warranty" => {
                let before_end = ctx.before.and_then(|r| {
                    rules::warranty_end(r.str("start_date"), r.str("purchase_date"), i(&r.fields, "length_value"), r.str("length_unit"))
                });
                let end_was_computed = ctx.before.is_some_and(|r| r.str("end_date").is_some() && r.str("end_date").map(str::to_string) == before_end);
                if !b(m, "is_lifetime") && (s(m, "end_date").is_none() || end_was_computed) {
                    if let Some(e) = rules::warranty_end(s(m, "start_date"), s(m, "purchase_date"), i(m, "length_value"), s(m, "length_unit")) {
                        m.insert("end_date".into(), json!(e));
                    }
                }
            }
            _ => {}
        }
        Ok(())
    }

    fn after_write(&self, tx: &Transaction<'_>, ctx: &WriteCtx<'_>, rec: &Record) -> ApiResult<()> {
        match self.t {
            "completion" => {
                if let Some(mid) = rec.str("maintenance_id") {
                    recompute_schedule(tx, ctx.state, mid, &ctx.today)?;
                }
            }
            "maintenance" => {
                // Soft delete and restore don't pass through `derive`.
                recompute_schedule(tx, ctx.state, &rec.id, &ctx.today)?;
            }
            "item" | "vehicle" => {
                let before = ctx.before.and_then(|r| r.str("purchase_date"));
                if ctx.before.is_some() && before != rec.str("purchase_date") {
                    reanchor_subject(tx, ctx.state, self.t, rec, &ctx.today)?;
                }
            }
            _ => {}
        }
        Ok(())
    }

    fn after_hard_delete(&self, tx: &Transaction<'_>, st: &State, rec: &Record) -> ApiResult<()> {
        tx.execute("DELETE FROM record_files WHERE record_id = ?1", [&rec.id])?;
        tx.execute("DELETE FROM payment_receipts WHERE record_id = ?1", [&rec.id])?;
        if self.t == "completion" {
            if let Some(mid) = rec.str("maintenance_id") {
                // The completion's row is still there; recompute without it.
                tx.execute("UPDATE completions SET deleted_utc = COALESCE(deleted_utc, ?2) WHERE id = ?1", params![rec.id, st.now()])?;
                recompute_schedule(tx, st, mid, &st.today())?;
            }
        }
        Ok(())
    }

    fn list_filter(&self, _s: &State, key: &str, value: &str) -> Option<ApiResult<(String, Vec<SqlValue>)>> {
        match (self.t, key) {
            ("maintenance", "property_id") => Some(Ok((
                "(r.item_id IN (SELECT id FROM items WHERE property_id = ?) OR r.feature_id IN (SELECT id FROM features WHERE property_id = ?))".into(),
                vec![SqlValue::Text(value.to_ascii_lowercase()), SqlValue::Text(value.to_ascii_lowercase())],
            ))),
            ("warranty", "covers") => Some(Ok((
                "r.id IN (SELECT from_id FROM record_links WHERE from_type = 'warranty' AND relation = 'covers' AND to_ref = ?)".into(),
                vec![SqlValue::Text(value.to_string())],
            ))),
            _ => None,
        }
    }

    fn extra_keys(&self) -> &'static [&'static str] {
        if self.t == "vet_visit" {
            &["files", "update_pet_weight"]
        } else {
            &["files"]
        }
    }

    fn write_extras(&self, tx: &Transaction<'_>, ctx: &WriteCtx<'_>, rec: &Record, extras: &Map<String, Value>, create: bool) -> ApiResult<()> {
        if let Some(list) = extras.get("files") {
            files::replace(tx, ctx, self.t, rec, list)?;
        }
        if self.t == "vet_visit" && create {
            let weight = if extras.get("update_pet_weight").and_then(Value::as_bool).unwrap_or(false) { rec.str("weight") } else { None };
            update_pet_after_visit(tx, ctx, rec, weight)?;
        }
        Ok(())
    }

    fn read_extras(&self, tx: &Transaction<'_>, rec: &Record, out: &mut Map<String, Value>) -> rusqlite::Result<()> {
        out.insert("files".into(), files::list_json(tx, &rec.id)?);
        // The server's own bookkeeping for due dates stays internal.
        out.remove("anchor_source");
        Ok(())
    }

    fn card(&self, tx: &Transaction<'_>, st: &State, caller: &Caller, _rt: &RecordType, rec: &Record) -> CardParts {
        crate::cards::card(tx, st, caller, self.t, rec).unwrap_or_else(|_| CardParts {
            title: String::new(),
            icon: Some(self.t.to_string()),
            ..Default::default()
        })
    }

    fn search_text(&self, rt: &RecordType, rec: &Record) -> String {
        let mut parts: Vec<&str> = Vec::new();
        if self.t == "utility_reading" {
            for k in ["utility_type", "unit"] {
                if let Some(v) = rec.str(k) {
                    parts.push(v);
                }
            }
        }
        parts.extend(
            rt.fields
                .iter()
                .filter(|f| matches!(f.kind, Kind::Text(_) | Kind::LongText(_)))
                .filter_map(|f| rec.str(f.name)),
        );
        parts.join(" ")
    }
}

/// The subject's purchase date, when the schedule names an item or vehicle that has one.
fn subject_purchase_date(tx: &Transaction<'_>, m: &Map<String, Value>) -> rusqlite::Result<Option<String>> {
    for (k, table) in [("item_id", "items"), ("vehicle_id", "vehicles")] {
        if let Some(id) = s(m, k) {
            return tx
                .query_row(&format!("SELECT purchase_date FROM {table} WHERE id = ?1"), [id], |r| r.get::<_, Option<String>>(0))
                .optional()
                .map(Option::flatten);
        }
    }
    Ok(None)
}

/// SCHEMA §2.8: where counting starts, and the next due date.
fn derive_schedule(tx: &Transaction<'_>, ctx: &WriteCtx<'_>, m: &mut Map<String, Value>) -> ApiResult<()> {
    let before = ctx.before;
    let sent_anchor = s(m, "anchor_date").map(str::to_string);
    let source = match before {
        None => {
            if sent_anchor.is_some() {
                "person"
            } else if let Some(p) = subject_purchase_date(tx, m)? {
                m.insert("anchor_date".into(), json!(p));
                "subject"
            } else {
                m.insert("anchor_date".into(), json!(ctx.today));
                "created"
            }
        }
        Some(r) => {
            let prev_source = r.str("anchor_source").unwrap_or("created");
            let subject_changed = ["item_id", "vehicle_id", "feature_id", "pet_id"].iter().any(|k| s(m, k) != r.str(k));
            if sent_anchor.is_none() {
                return Err(invalid("anchor_date"));
            }
            if sent_anchor.as_deref() != r.str("anchor_date") {
                "person"
            } else if subject_changed && prev_source != "person" {
                match subject_purchase_date(tx, m)? {
                    Some(p) => {
                        m.insert("anchor_date".into(), json!(p));
                        "subject"
                    }
                    None => {
                        m.insert("anchor_date".into(), json!(&r.created_utc[..10]));
                        "created"
                    }
                }
            } else {
                prev_source
            }
        }
    };
    m.insert("anchor_source".into(), json!(source));
    let latest = match before {
        Some(r) => latest_completion(tx, &r.id)?,
        None => None,
    };
    let due = rules::next_due(&schedule_of(m, before.is_some_and(|r| r.deleted_utc.is_some())), latest.as_deref(), &ctx.today);
    m.insert("next_due_date".into(), json!(due));
    Ok(())
}

fn schedule_of(m: &Map<String, Value>, deleted: bool) -> Schedule<'_> {
    Schedule {
        is_log_only: b(m, "is_log_only"),
        is_archived: b(m, "is_archived"),
        deleted,
        frequency_value: i(m, "frequency_value"),
        frequency_unit: s(m, "frequency_unit"),
        anchor_date: s(m, "anchor_date").unwrap_or(""),
    }
}

pub fn latest_completion(tx: &Transaction<'_>, schedule_id: &str) -> rusqlite::Result<Option<String>> {
    tx.query_row(
        "SELECT max(completed_date) FROM completions WHERE maintenance_id = ?1 AND deleted_utc IS NULL",
        [schedule_id],
        |r| r.get(0),
    )
}

/// What `next_due_date` should be for a stored schedule (used by writes, the daily scan and `check`).
pub fn computed_due(tx: &Transaction<'_>, st: &State, id: &str, today: &str) -> ApiResult<Option<(Option<String>, Option<String>)>> {
    let rt = st.app.record("maintenance").expect("maintenance");
    let Some(rec) = records::load(tx, rt, id)? else { return Ok(None) };
    let latest = latest_completion(tx, id)?;
    let want = rules::next_due(&schedule_of(&rec.fields, rec.deleted_utc.is_some()), latest.as_deref(), today);
    Ok(Some((rec.str("next_due_date").map(str::to_string), want)))
}

/// Recompute one schedule's due date; a change takes a fresh change number (SCHEMA §2.8).
pub fn recompute_schedule(tx: &Transaction<'_>, st: &State, id: &str, today: &str) -> ApiResult<bool> {
    let Some((have, want)) = computed_due(tx, st, id, today)? else { return Ok(false) };
    if have == want {
        return Ok(false);
    }
    let seq = homebrew_server::db::next_change_seq(tx)?;
    tx.execute("UPDATE maintenance SET next_due_date = ?2, change_seq = ?3 WHERE id = ?1", params![id, want, seq])?;
    Ok(true)
}

/// The subject's purchase date changed: schedules anchored on it move with it.
fn reanchor_subject(tx: &Transaction<'_>, st: &State, t: &str, rec: &Record, today: &str) -> ApiResult<()> {
    let col = if t == "item" { "item_id" } else { "vehicle_id" };
    let mut stmt = tx.prepare(&format!("SELECT id, created_utc FROM maintenance WHERE {col} = ?1 AND anchor_source = 'subject'"))?;
    let rows: Vec<(String, String)> = stmt.query_map([&rec.id], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
    for (id, created) in rows {
        let (anchor, source) = match rec.str("purchase_date") {
            Some(p) => (p.to_string(), "subject"),
            None => (created[..10].to_string(), "created"),
        };
        let seq = homebrew_server::db::next_change_seq(tx)?;
        tx.execute(
            "UPDATE maintenance SET anchor_date = ?2, anchor_source = ?3, change_seq = ?4 WHERE id = ?1",
            params![id, anchor, source, seq],
        )?;
        recompute_schedule(tx, st, &id, today)?;
    }
    Ok(())
}

/// SCHEMA §2.13: a new visit moves the pet's last visit forward, and its weight when asked.
fn update_pet_after_visit(tx: &Transaction<'_>, ctx: &WriteCtx<'_>, visit: &Record, weight: Option<&str>) -> ApiResult<()> {
    let Some(pet_id) = visit.str("pet_id") else { return Ok(()) };
    let Some(date) = visit.str("visit_date") else { return Ok(()) };
    let cur: Option<(Option<String>, Option<String>)> = tx
        .query_row("SELECT last_vet_visit, weight FROM pets WHERE id = ?1", [pet_id], |r| Ok((r.get(0)?, r.get(1)?)))
        .optional()?;
    let Some((last, old_weight)) = cur else { return Ok(()) };
    let new_last = match &last {
        Some(l) if l.as_str() >= date => l.clone(),
        _ => date.to_string(),
    };
    let new_weight = weight.map(str::to_string).or(old_weight.clone());
    if Some(&new_last) == last.as_ref() && new_weight == old_weight {
        return Ok(());
    }
    let seq = homebrew_server::db::next_change_seq(tx)?;
    tx.execute(
        "UPDATE pets SET last_vet_visit = ?2, weight = ?3, version = version + 1, change_seq = ?4, updated_utc = ?5, updated_by = ?6 WHERE id = ?1",
        params![pet_id, new_last, new_weight, seq, ctx.state.now(), ctx.caller.provenance()],
    )?;
    Ok(())
}

/// Count live rows of `table` (aliased `r`) the caller can see, matching `cond`.
pub fn count_visible(tx: &Transaction<'_>, caller: &Caller, table: &str, cond: &str, args: &[&str]) -> rusqlite::Result<i64> {
    let (vis, vp) = records::visible_clause(caller);
    let mut p: Vec<SqlValue> = args.iter().map(|a| SqlValue::Text(a.to_string())).collect();
    p.extend(vp);
    tx.query_row(
        &format!("SELECT count(*) FROM {table} r WHERE r.deleted_utc IS NULL AND ({cond}) AND {vis}"),
        params_from_iter(p),
        |r| r.get(0),
    )
}

/// One text value from live rows of `table` the caller can see.
pub fn one_visible(tx: &Transaction<'_>, caller: &Caller, expr: &str, table: &str, cond: &str, args: &[&str]) -> rusqlite::Result<Option<String>> {
    let (vis, vp) = records::visible_clause(caller);
    let mut p: Vec<SqlValue> = args.iter().map(|a| SqlValue::Text(a.to_string())).collect();
    p.extend(vp);
    tx.query_row(
        &format!("SELECT {expr} FROM {table} r WHERE r.deleted_utc IS NULL AND ({cond}) AND {vis}"),
        params_from_iter(p),
        |r| r.get::<_, Option<String>>(0),
    )
    .optional()
    .map(Option::flatten)
}

/// A record of this app the caller can see, by type and id.
pub fn visible_record(tx: &Transaction<'_>, st: &State, caller: &Caller, t: &str, id: &str) -> rusqlite::Result<Option<Record>> {
    let Some(rt) = st.app.record(t) else { return Ok(None) };
    match records::load(tx, rt, id)? {
        Some(r) if records::can_see(tx, caller, &r)? => Ok(Some(r)),
        _ => Ok(None),
    }
}

/// The title a record shows in other records' answers and cards.
pub fn title_of(rec: &Record) -> String {
    match rec.rtype {
        "maintenance" | "work_log" | "task" => rec.str("description").unwrap_or("").to_string(),
        "project_entry" => rec.str("title").or(rec.str("entry_date")).unwrap_or("").to_string(),
        "research_note" => rec.str("title").unwrap_or("").to_string(),
        "completion" => rec.str("completed_date").unwrap_or("").to_string(),
        "vet_visit" => rec.str("visit_type").unwrap_or("").to_string(),
        "utility_reading" => {
            let label = match rec.str("utility_type").unwrap_or("other") {
                "electric" => "Electric",
                "gas" => "Gas",
                "water" => "Water",
                "sewer" => "Sewer",
                "propane" => "Propane",
                "oil" => "Heating Oil",
                "solar" => "Solar",
                _ => "Utility",
            };
            match rec.str("period_end") {
                Some(end) => format!("{label} ({end})"),
                None => label.to_string(),
            }
        }
        _ => rec.str("name").unwrap_or("").to_string(),
    }
}

/// Per-currency sums for materials of a project the caller can see: (planned, spent, by category).
pub fn material_sums(tx: &Transaction<'_>, caller: &Caller, project_id: &str) -> rusqlite::Result<(Sums, Sums, Vec<(String, Sums, Sums)>)> {
    let (vis, vp) = records::visible_clause(caller);
    let mut p = vec![SqlValue::Text(project_id.to_string())];
    p.extend(vp);
    let mut stmt = tx.prepare(&format!(
        "SELECT category, total_amount, estimated_amount, actual_amount, is_purchased, currency FROM materials r
         WHERE r.project_id = ? AND r.deleted_utc IS NULL AND {vis} ORDER BY category"
    ))?;
    let rows: Vec<(String, Option<String>, Option<String>, Option<String>, bool, Option<String>)> = stmt
        .query_map(params_from_iter(p), |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)))?
        .collect::<Result<_, _>>()?;
    let (mut planned, mut spent) = (Sums::default(), Sums::default());
    let mut by: Vec<(String, Sums, Sums)> = vec![];
    for (cat, total, est, actual, bought, cur) in rows {
        let plan = total.or(est);
        let paid = if actual.is_some() { actual } else if bought { plan.clone() } else { None };
        planned.add(plan.as_deref(), cur.as_deref());
        spent.add(paid.as_deref(), cur.as_deref());
        if by.last().map(|x| &x.0) != Some(&cat) {
            by.push((cat.clone(), Sums::default(), Sums::default()));
        }
        let last = by.last_mut().expect("pushed");
        last.1.add(plan.as_deref(), cur.as_deref());
        last.2.add(paid.as_deref(), cur.as_deref());
    }
    Ok((planned, spent, by))
}
