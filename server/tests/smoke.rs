//! Every record type can be created, read, listed, edited and deleted over HTTP.
#![allow(non_snake_case)]

mod common;
use common::*;

#[tokio::test]
async fn every_type_round_trips() {
    let w = world();
    let ts = &w.ts;
    let made = make_all(ts, b(&w.owner), "home", "household", 1).await;
    assert_eq!(made.len(), 18);
    for (t, i) in &made {
        let pl = plural(t);
        let r = ts.get(&format!("/api/v1/households/home/{pl}/{i}"), b(&w.member)).await;
        assert_eq!(r.code(), 200, "{t}: {}", String::from_utf8_lossy(&r.body));
        assert_eq!(r.json["ref"], json!(format!("cypherlog:{t}:{i}")));
        assert!(r.json["files"].is_array(), "{t} has no files list");
        assert!(r.json.get("anchor_source").is_none());
        let l = ts.get(&format!("/api/v1/households/home/{pl}"), b(&w.member)).await;
        assert_eq!(l.code(), 200);
        assert_eq!(l.json[pl.replace('-', "_")].as_array().unwrap().len(), 1, "{t} list");
        let c = ts.get(&format!("/api/v1/cards/cypherlog:{t}:{i}"), b(&w.member)).await;
        assert_eq!(c.code(), 200, "{t} card");
        assert!(!c.json["title"].as_str().unwrap().is_empty(), "{t} card has no title: {}", c.json);
        assert_eq!(c.json["household"], "home");
        // The contributor may edit a household record (P4).
        let v = r.json["version"].as_i64().unwrap();
        let e = ts.patch(&format!("/api/v1/households/home/{pl}/{i}"), b(&w.member), &json!({"expected_version": v, "extra_field": n_of(t)})).await;
        assert_eq!(e.code(), 200, "{t} edit: {}", String::from_utf8_lossy(&e.body));
        assert_eq!(e.json["extensions"]["extra_field"], n_of(t));
        // A reader can't.
        let e = ts.patch(&format!("/api/v1/households/home/{pl}/{i}"), b(&w.reader), &json!({"expected_version": v + 1})).await;
        assert_eq!(e.code(), 403, "{t} reader edit");
    }
    // Derived values.
    let get = |t: &str| made.iter().find(|(n, _)| *n == t).unwrap().1.clone();
    let item = ts.get(&format!("/api/v1/households/home/items/{}", get("item")), b(&w.owner)).await;
    assert_eq!(item.json["property_id"], json!(get("property")), "a room places the item in its property");
    let m = ts.get(&format!("/api/v1/households/home/maintenance/{}", get("maintenance")), b(&w.owner)).await;
    assert_eq!(m.json["anchor_date"], "2022-03-15", "the anchor is the item's purchase date");
    assert_eq!(m.json["next_due_date"], "2024-11-01", "six months after the completion: {}", m.json);
    let wr = ts.get(&format!("/api/v1/households/home/warranties/{}", get("warranty")), b(&w.owner)).await;
    assert_eq!(wr.json["end_date"], "2027-03-15");
    let pet = ts.get(&format!("/api/v1/households/home/pets/{}", get("pet")), b(&w.owner)).await;
    assert_eq!(pet.json["last_vet_visit"], "2024-04-02");
    let wl = ts.get(&format!("/api/v1/households/home/work-logs/{}", get("work_log")), b(&w.owner)).await;
    assert_eq!(wl.json["date_end"], "2024-02-01");
    // Own routes answer.
    for p in [
        "/api/v1/households/home/maintenance/due?within_days=366".to_string(),
        "/api/v1/households/home/warranties/expiring?within_days=730".to_string(),
        "/api/v1/households/home/utility-readings/summary".to_string(),
        format!("/api/v1/households/home/projects/{}/summary", get("project")),
        format!("/api/v1/households/home/history?ref=cypherlog:item:{}", get("item")),
    ] {
        let r = ts.get(&p, b(&w.member)).await;
        assert_eq!(r.code(), 200, "{p}: {}", String::from_utf8_lossy(&r.body));
    }
    let s = ts.get(&format!("/api/v1/households/home/projects/{}/summary", get("project")), b(&w.member)).await;
    assert_eq!(s.json["spent"], json!({"USD": "1150.50"}));
    assert_eq!(s.json["remaining"], json!("3849.50"));
    assert_eq!(s.json["tasks"], json!({"open": 1, "done": 0}));
    // Hard delete of the property takes its rooms and features, and clears the item's placement.
    let r = ts.delete(&format!("/api/v1/households/home/properties/{}?hard=true", get("property")), b(&w.owner)).await;
    assert_eq!(r.code(), 204, "{}", String::from_utf8_lossy(&r.body));
    assert_eq!(ts.count("SELECT count(*) FROM rooms"), 0);
    assert_eq!(ts.count("SELECT count(*) FROM items WHERE property_id IS NOT NULL OR room_id IS NOT NULL"), 0);
}

fn n_of(t: &str) -> Value {
    json!(format!("kept for {t}"))
}
