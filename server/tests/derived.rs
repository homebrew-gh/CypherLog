//! [B2] Derived data follows its source: no card, due list, expiring list, summary, history,
//! search, backlink, list filter or feed entry counts, sums, dates or names a record the caller
//! can't see (INVARIANTS B2).
#![allow(non_snake_case)]

mod common;
use common::*;

const SECRET: &str = "ZZSECRETZZ";

/// Everything a member derives from the household, as one comparable list.
async fn derived_view(ts: &TestServer, cred: Cred<'_>, made: &[(&'static str, String)]) -> Vec<(String, String)> {
    let mut paths = vec![
        "/api/v1/households/home/maintenance/due?within_days=366".to_string(),
        "/api/v1/households/home/warranties/expiring?within_days=730".to_string(),
        "/api/v1/households/home/utility-readings/summary".to_string(),
        format!("/api/v1/households/home/projects/{}/summary", of(made, "project")),
        format!("/api/v1/households/home/search?q={SECRET}"),
        "/api/v1/households/home/search?q=Fridge".to_string(),
    ];
    for t in ["item", "vehicle", "feature", "pet"] {
        paths.push(format!("/api/v1/households/home/history?ref=cypherlog:{t}:{}", of(made, t)));
    }
    for (t, i) in made {
        paths.push(format!("/api/v1/cards/cypherlog:{t}:{i}"));
        paths.push(format!("/api/v1/links?ref=cypherlog:{t}:{i}"));
    }
    for (pl, key, t) in [
        ("maintenance", "item_id", "item"),
        ("maintenance", "property_id", "property"),
        ("maintenance", "vehicle_id", "vehicle"),
        ("maintenance", "pet_id", "pet"),
        ("warranties", "covers", "item"),
        ("projects", "property_id", "property"),
        ("items", "property_id", "property"),
        ("materials", "project_id", "project"),
        ("tasks", "project_id", "project"),
        ("utility-readings", "property_id", "property"),
        ("utility-readings", "company_id", "company"),
    ] {
        let v = if key == "covers" { format!("cypherlog:{t}:{}", of(made, t)) } else { of(made, t) };
        paths.push(format!("/api/v1/households/home/{pl}?{key}={v}"));
    }
    for (_, pl) in TYPES {
        paths.push(format!("/api/v1/households/home/{pl}"));
    }
    let mut out = vec![];
    for p in paths {
        let r = ts.get(&p, cred).await;
        assert!(r.code() == 200 || r.code() == 404, "{p}: {}", String::from_utf8_lossy(&r.body));
        out.push((p, format!("{} {}", r.code(), String::from_utf8_lossy(&r.body))));
    }
    let (items, _, _) = ts.feed_all(cred, "home", 500).await;
    out.push(("feed".into(), serde_json::to_string(&items).unwrap()));
    out
}

#[tokio::test]
async fn TestInvDerivedFollowsSource() {
    let w = world();
    let ts = &w.ts;
    let made = make_all(ts, b(&w.owner), "home", "household", 1).await;
    let before_member = derived_view(ts, b(&w.member), &made).await;
    let before_owner = derived_view(ts, b(&w.owner), &made).await;
    let (_, narrow) = ts.mint(&w.owner, "api", &["read"], &["*"], &["household"]);
    let before_narrow = derived_view(ts, Cred::Bearer(&narrow), &made).await;
    let item = of(&made, "item");
    let pet = of(&made, "pet");
    // The owner adds private records that point at household ones, and removes household children.
    let p = "/api/v1/households/home";
    let mut hidden = vec![];
    for (pl, body) in [
        ("maintenance", json!({"visibility": "private", "item_id": item, "description": format!("{SECRET} filter"), "frequency_value": 1, "frequency_unit": "days"})),
        ("maintenance", json!({"visibility": "private", "vehicle_id": of(&made, "vehicle"), "description": format!("{SECRET} oil"), "frequency_value": 1, "frequency_unit": "weeks"})),
        ("maintenance", json!({"visibility": "private", "pet_id": pet, "care_type": "vaccine", "description": format!("{SECRET} rabies"), "frequency_value": 1, "frequency_unit": "years"})),
        ("warranties", json!({"visibility": "private", "name": format!("{SECRET} warranty"), "warranty_type": "Extended", "end_date": "2027-01-05", "links": [{"ref": format!("cypherlog:item:{item}"), "relation": "covers"}]})),
        ("projects", json!({"visibility": "private", "name": format!("{SECRET} project"), "property_id": of(&made, "property"), "budget_amount": "7731.29", "currency": "USD"})),
        ("items", json!({"visibility": "private", "name": format!("{SECRET} Fridge"), "room_id": of(&made, "room")})),
        ("companies", json!({"visibility": "private", "name": format!("{SECRET} co"), "service_type": "Plumber", "links": [{"ref": format!("cypherlog:item:{item}")}]})),
        ("utility-readings", json!({"visibility": "private", "property_id": of(&made, "property"), "company_id": of(&made, "company"), "utility_type": "electric", "period_start": "2025-01-01", "period_end": "2025-02-01", "usage_amount": 900.0, "unit": "kWh", "bill_amount": "8842.19", "currency": "USD", "notes": format!("{SECRET} meter")})),
    ] {
        let r = ts.post(&format!("{p}/{pl}"), b(&w.owner), &body).await;
        assert_eq!(r.code(), 201, "{pl}: {}", String::from_utf8_lossy(&r.body));
        hidden.push((pl, id(&r.json)));
    }
    // A private maintenance's completion and history on the household vehicle.
    let m = &hidden[1].1;
    let r = ts.post(&format!("{p}/completions"), b(&w.owner), &json!({"maintenance_id": m, "completed_date": "2024-01-01", "cost_amount": "9917.83", "currency": "USD"})).await;
    assert_eq!(r.code(), 201);
    // Household children soft-deleted: a material, a task, an entry.
    for t in ["material", "task", "project_entry"] {
        let r = ts.delete(&format!("{p}/{}/{}", plural(t), of(&made, t)), b(&w.owner)).await;
        assert_eq!(r.code(), 204, "{t}");
    }
    // The member and the household-only token see the same derived data as before, except what the
    // deleted children (which they could see) take out, and nothing names a secret.
    let after_member = derived_view(ts, b(&w.member), &made).await;
    let after_narrow = derived_view(ts, Cred::Bearer(&narrow), &made).await;
    let after_owner = derived_view(ts, b(&w.owner), &made).await;
    let mut checked = 0;
    for (who, before, after) in [("member", &before_member, &after_member), ("household-only token", &before_narrow, &after_narrow)] {
        for ((p, a), (_, z)) in before.iter().zip(after.iter()) {
            assert!(!z.contains(SECRET) && !z.contains("9917.83") && !z.contains("7731.29") && !z.contains("8842.19"), "[B2] {who}: {p} names a hidden record: {z}");
            for (_, hid) in &hidden {
                assert!(!z.contains(hid.as_str()), "[B2] {who}: {p} names hidden id {hid}");
            }
            let touched_by_deletes = p.contains("summary") || p.contains("materials") || p.contains("tasks") || p.contains("project-entries") || p == "feed" || p.contains(&of(&made, "project"))
                || ["material", "task", "project_entry"].iter().any(|t| p.contains(&of(&made, t)));
            if !touched_by_deletes {
                assert_eq!(a, z, "[B2] {who}: {p} changed because of records it can't see");
            }
            checked += 1;
        }
    }
    // The project summary drops the deleted children for everyone.
    let s = ts.get(&format!("{p}/projects/{}/summary", of(&made, "project")), b(&w.member)).await;
    assert_eq!(s.json["spent"], json!({}), "[B2] a deleted material still counts: {}", s.json);
    assert_eq!(s.json["tasks"], json!({"open": 0, "done": 0}));
    // The owner sees the difference on each kind of derived data (B19: the hidden records were real).
    let differs = |needle: &str| before_owner.iter().zip(after_owner.iter()).any(|((p, a), (_, z))| p.contains(needle) && a != z);
    for needle in ["maintenance/due", "warranties/expiring", "utility-readings/summary", "utility-readings?property_id", "utility-readings?company_id", "history?ref=cypherlog:item", "history?ref=cypherlog:vehicle", "history?ref=cypherlog:pet", "search?q=ZZ", "search?q=Fridge", &format!("cards/cypherlog:item:{item}"), &format!("cards/cypherlog:pet:{pet}"), &format!("links?ref=cypherlog:item:{item}"), "maintenance?item_id", "maintenance?pet_id", "warranties?covers", "projects?property_id", "items?property_id", "feed"] {
        assert!(differs(needle), "[B19] the owner's {needle} didn't change; the hidden records tested nothing");
    }
    assert!(checked >= 2 * 60, "[B19] only {checked} derived views were compared");
}
