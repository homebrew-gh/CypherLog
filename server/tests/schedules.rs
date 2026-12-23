//! [C6] Due dates always agree with their source, [C7] notifications carry no record content and
//! go once, [B13] the due scan commits only while holding its lease.
#![allow(non_snake_case, clippy::type_complexity)]

mod common;
use common::*;
use rand::{Rng, SeedableRng};
use std::collections::HashMap;
use time::{Date, Duration, Month};

const DAY: u64 = 86_400;

// ---- An independent oracle for SCHEMA §2.8 (does not use cypherlog::rules) ----

fn parse(s: &str) -> Date {
    let p: Vec<i32> = s.split('-').map(|x| x.parse().unwrap()).collect();
    Date::from_calendar_date(p[0], Month::try_from(p[1] as u8).unwrap(), p[2] as u8).unwrap()
}

fn fmt(d: Date) -> String {
    format!("{:04}-{:02}-{:02}", d.year(), d.month() as u8, d.day())
}

fn plus(d: Date, n: i64, unit: &str) -> Date {
    match unit {
        "days" => d + Duration::days(n),
        "weeks" => d + Duration::days(7 * n),
        "months" | "years" => {
            let months = if unit == "years" { 12 * n } else { n };
            let total = d.year() as i64 * 12 + (d.month() as i64 - 1) + months;
            let (y, m) = ((total / 12) as i32, Month::try_from((total % 12 + 1) as u8).unwrap());
            let last = (28..=31).rev().find(|day| Date::from_calendar_date(y, m, *day).is_ok()).unwrap();
            Date::from_calendar_date(y, m, d.day().min(last)).unwrap()
        }
        _ => panic!("{unit}"),
    }
}

/// What §2.8 says `next_due_date` is, from the stored rows.
fn oracle(ts: &TestServer, today: &str) -> Vec<(String, Option<String>, Option<String>)> {
    let rows: Vec<(String, bool, bool, bool, Option<i64>, Option<String>, String, Option<String>, Option<String>)> = ts.sql(|c| {
        c.prepare(
            "SELECT m.id, m.is_log_only, m.is_archived, m.deleted_utc IS NOT NULL, m.frequency_value, m.frequency_unit, m.anchor_date, m.next_due_date,
                    (SELECT max(completed_date) FROM completions c WHERE c.maintenance_id = m.id AND c.deleted_utc IS NULL)
             FROM maintenance m ORDER BY m.id",
        )
        .unwrap()
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?, r.get(8)?)))
        .unwrap()
        .collect::<Result<_, _>>()
        .unwrap()
    });
    let t = parse(today);
    rows.into_iter()
        .map(|(id, log, arch, del, fv, fu, anchor, stored, latest)| {
            let want = if log || arch || del {
                None
            } else if let (Some(n), Some(u)) = (fv, fu) {
                Some(match latest {
                    Some(c) => fmt(plus(parse(&c), n, &u)),
                    None => {
                        let a = parse(&anchor);
                        let mut k = 1;
                        while plus(a, k * n, &u) <= t {
                            k += 1;
                        }
                        fmt(plus(a, k * n, &u))
                    }
                })
            } else {
                None
            };
            (id, stored, want)
        })
        .collect()
}

#[test]
fn oracle_clamps_months() {
    assert_eq!(fmt(plus(parse("2024-01-31"), 1, "months")), "2024-02-29");
    assert_eq!(fmt(plus(parse("2023-01-31"), 1, "months")), "2023-02-28");
    assert_eq!(fmt(plus(parse("2024-01-31"), 2, "months")), "2024-03-31");
    assert_eq!(fmt(plus(parse("2024-02-29"), 1, "years")), "2025-02-28");
}

async fn scan(ts: &TestServer) {
    homebrew_server::jobs::scheduler_once(&ts.state).await.unwrap();
    ts.run_jobs().await;
}

fn check_lines(ts: &TestServer) -> (Vec<String>, bool) {
    homebrew_server::backup::check(&ts.state)
}

#[tokio::test(flavor = "multi_thread")]
async fn TestInvDueDatesMatchTheRule() {
    let w = world();
    let ts = &w.ts;
    let mut rng = rand::rngs::StdRng::seed_from_u64(0xC6);
    // API keys don't expire; the clock moves years in this test and sessions would.
    let rw = ["read", "draft", "write"];
    let vis = ["private", "household"];
    let owner_key = ts.mint(&w.owner, "api", &rw, &["*"], &vis).1;
    let member_key = ts.mint(&w.member, "api", &rw, &["*"], &vis).1;
    let (owner, member) = (Cred::Bearer(&owner_key), Cred::Bearer(&member_key));
    let p = "/api/v1/households/home";
    // Subjects: items and vehicles with purchase dates, features without.
    let prop = id(&ts.post(&format!("{p}/properties"), owner, &json!({"name": "Home", "visibility": "household"})).await.json);
    let mut subjects: Vec<(&str, String)> = vec![];
    for k in 0..4 {
        let d = format!("20{:02}-{:02}-{:02}", 15 + k, 1 + k * 3, [31, 29, 15, 30][k as usize]);
        let d = if k == 1 { "2020-02-29".to_string() } else if k == 3 { "2022-01-31".to_string() } else { d };
        let r = ts.post(&format!("{p}/items"), owner, &json!({"name": format!("Item {k}"), "property_id": prop, "purchase_date": d, "visibility": "household"})).await;
        assert_eq!(r.code(), 201, "{}", String::from_utf8_lossy(&r.body));
        subjects.push(("item", id(&r.json)));
    }
    let r = ts.post(&format!("{p}/vehicles"), owner, &json!({"name": "Van", "vehicle_type": "Personal Vehicle", "purchase_date": "2019-08-31", "visibility": "household"})).await;
    subjects.push(("vehicle", id(&r.json)));
    let r = ts.post(&format!("{p}/features"), owner, &json!({"property_id": prop, "name": "Roof"})).await;
    subjects.push(("feature", id(&r.json)));
    let r = ts.post(&format!("{p}/items"), owner, &json!({"name": "No date", "property_id": prop, "visibility": "household"})).await;
    subjects.push(("item", id(&r.json)));

    // Expected anchors: (schedule id) -> (source, date).
    let mut anchors: HashMap<String, (&str, String)> = HashMap::new();
    let mut schedules: Vec<String> = vec![];
    let mut completions: Vec<(String, String)> = vec![];
    let units = ["days", "weeks", "months", "years"];
    let mut counts: HashMap<&str, usize> = HashMap::new();
    let ver = |tbl: &str, i: &str| ts.count(&format!("SELECT version FROM {tbl} WHERE id = '{i}'"));
    let purchase = |t: &str, i: &str| ts.sql(|c| c.query_row(&format!("SELECT purchase_date FROM {}s WHERE id = ?1", t), [i], |r| r.get::<_, Option<String>>(0)).unwrap());
    for step in 0..600 {
        let today = ts.state.today();
        let op = if schedules.len() < 5 { 0 } else { rng.gen_range(0..11) };
        let name;
        match op {
            0 => {
                name = "create schedule";
                let (st, sid) = subjects[rng.gen_range(0..subjects.len())].clone();
                let unit = units[rng.gen_range(0..4)];
                let n = match unit { "days" => rng.gen_range(1..400), "weeks" => rng.gen_range(1..60), "months" => rng.gen_range(1..30), _ => rng.gen_range(1..5) };
                let mut body = json!({"description": format!("Job {step}"), "frequency_value": n, "frequency_unit": unit, "visibility": "household"});
                if rng.gen_bool(0.85) {
                    body[format!("{st}_id")] = json!(sid);
                }
                let explicit = rng.gen_bool(0.2);
                if explicit {
                    body["anchor_date"] = json!(fmt(parse(&today) - Duration::days(rng.gen_range(0..900))));
                }
                let r = ts.post(&format!("{p}/maintenance"), owner, &body).await;
                assert_eq!(r.code(), 201, "{body}: {}", String::from_utf8_lossy(&r.body));
                let mid = id(&r.json);
                let exp = if explicit {
                    ("person", body["anchor_date"].as_str().unwrap().to_string())
                } else if let Some(d) = body.get(format!("{st}_id")).and_then(|_| if st == "feature" { None } else { purchase(st, &sid) }) {
                    ("subject", d)
                } else {
                    ("created", today.clone())
                };
                anchors.insert(mid.clone(), exp);
                schedules.push(mid);
            }
            1 | 2 => {
                name = "add completion";
                let m = &schedules[rng.gen_range(0..schedules.len())];
                let d = fmt(parse(&today) - Duration::days(rng.gen_range(-20..700)));
                let r = ts.post(&format!("{p}/completions"), member, &json!({"maintenance_id": m, "completed_date": d})).await;
                if r.code() == 201 {
                    completions.push((id(&r.json), m.clone()));
                } else {
                    assert_eq!(r.json, json!({"error": "validation error: unknown record reference"}), "{}", String::from_utf8_lossy(&r.body)); // a deleted schedule
                }
            }
            3 if !completions.is_empty() => {
                name = "edit completion";
                let (c, _) = &completions[rng.gen_range(0..completions.len())];
                let d = fmt(parse(&today) - Duration::days(rng.gen_range(0..900)));
                ts.patch(&format!("{p}/completions/{c}"), owner, &json!({"expected_version": ver("completions", c), "completed_date": d})).await;
            }
            4 if !completions.is_empty() => {
                name = "delete completion";
                let k = rng.gen_range(0..completions.len());
                let (c, _) = completions[k].clone();
                if rng.gen_bool(0.5) {
                    ts.delete(&format!("{p}/completions/{c}"), owner).await;
                    if rng.gen_bool(0.5) {
                        ts.post(&format!("{p}/completions/{c}/restore"), owner, &json!({})).await;
                    }
                } else {
                    ts.delete(&format!("{p}/completions/{c}?hard=true"), owner).await;
                    completions.remove(k);
                }
            }
            5 => {
                name = "edit schedule";
                let m = &schedules[rng.gen_range(0..schedules.len())];
                let unit = units[rng.gen_range(0..4)];
                let body = match rng.gen_range(0..3) {
                    0 => json!({"frequency_value": rng.gen_range(1..20), "frequency_unit": unit}),
                    1 => json!({"is_archived": rng.gen_bool(0.5)}),
                    _ => json!({"is_log_only": rng.gen_bool(0.3)}),
                };
                let mut b2 = body.clone();
                b2["expected_version"] = json!(ver("maintenance", m));
                ts.patch(&format!("{p}/maintenance/{m}"), owner, &b2).await;
            }
            6 => {
                name = "edit anchor";
                let m = schedules[rng.gen_range(0..schedules.len())].clone();
                let d = fmt(parse(&today) - Duration::days(rng.gen_range(0..2000)));
                let r = ts.patch(&format!("{p}/maintenance/{m}"), owner, &json!({"expected_version": ver("maintenance", &m), "anchor_date": d})).await;
                if r.code() == 200 {
                    anchors.insert(m, ("person", d));
                }
            }
            7 => {
                name = "edit purchase date";
                let (st, sid) = subjects[rng.gen_range(0..subjects.len())].clone();
                if st != "feature" {
                    let d = fmt(parse(&today) - Duration::days(rng.gen_range(0..3000)));
                    let tbl = format!("{st}s");
                    let r = ts.patch(&format!("{p}/{}/{sid}", plural(st)), owner, &json!({"expected_version": ver(&tbl, &sid), "purchase_date": d})).await;
                    assert_eq!(r.code(), 200, "{}", String::from_utf8_lossy(&r.body));
                    for (m, a) in anchors.iter_mut() {
                        let col = format!("{st}_id");
                        let subj: Option<String> = ts.sql(|c| c.query_row(&format!("SELECT {col} FROM maintenance WHERE id = ?1"), [m], |r| r.get(0)).unwrap());
                        if a.0 == "subject" && subj.as_deref() == Some(sid.as_str()) {
                            a.1 = d.clone();
                        }
                    }
                }
            }
            8 => {
                name = "delete schedule";
                let m = &schedules[rng.gen_range(0..schedules.len())];
                ts.delete(&format!("{p}/maintenance/{m}"), owner).await;
                if rng.gen_bool(0.6) {
                    ts.post(&format!("{p}/maintenance/{m}/restore"), owner, &json!({})).await;
                }
            }
            _ => {
                name = "advance and scan";
                ts.advance(DAY * rng.gen_range(0..95));
                scan(ts).await;
            }
        }
        *counts.entry(name).or_default() += 1;
        let today = ts.state.today();
        for (mid, stored, want) in oracle(ts, &today) {
            assert_eq!(stored, want, "[C6] step {step} ({name}), today {today}: schedule {mid}'s next_due_date disagrees with §2.8");
        }
        for (mid, (_, d)) in &anchors {
            let a: String = ts.sql(|c| c.query_row("SELECT anchor_date FROM maintenance WHERE id = ?1", [mid], |r| r.get(0)).unwrap());
            assert_eq!(&a, d, "[C6] step {step} ({name}): schedule {mid}'s anchor");
        }
        if step % 50 == 0 {
            let (lines, ok) = check_lines(ts);
            assert!(ok, "[C6] check found drift at step {step}: {lines:?}");
        }
    }
    // Floors: every kind of operation ran, and schedules rolled over.
    for k in ["create schedule", "add completion", "edit completion", "delete completion", "edit schedule", "edit anchor", "edit purchase date", "delete schedule", "advance and scan"] {
        assert!(counts.get(k).copied().unwrap_or(0) >= 10, "[B19] only {:?} {k}", counts.get(k));
    }
    assert!(schedules.len() >= 30, "[B19] only {} schedules", schedules.len());
}

#[tokio::test]
async fn TestInvCheckFindsNoDrift() {
    let w = world();
    let ts = &w.ts;
    let made = make_all(ts, b(&w.owner), "home", "household", 1).await;
    let (lines, ok) = check_lines(ts);
    assert!(ok, "[C6] {lines:?}");
    // A due date that disagrees with the rule is reported, by id.
    let m = of(&made, "maintenance");
    ts.sql(|c| c.execute("UPDATE maintenance SET next_due_date = '2099-01-01' WHERE id = ?1", [&m]).unwrap());
    let (lines, ok) = check_lines(ts);
    assert!(!ok && lines.iter().any(|l| l.contains(&m)), "[C6] check missed a wrong due date: {lines:?}");
    ts.sql(|c| c.execute("UPDATE maintenance SET next_due_date = NULL WHERE id = ?1", [&m]).unwrap());
    assert!(!check_lines(ts).1, "[C6] check missed a missing due date");
    // Fix it by a write, then a warranty whose length gives an end date it lacks.
    let v = ts.count(&format!("SELECT version FROM maintenance WHERE id = '{m}'"));
    ts.patch(&format!("/api/v1/households/home/maintenance/{m}"), b(&w.owner), &json!({"expected_version": v, "description": "fixed"})).await;
    assert!(check_lines(ts).1, "{:?}", check_lines(ts).0);
    let wid = of(&made, "warranty");
    ts.sql(|c| c.execute("UPDATE warranties SET end_date = NULL WHERE id = ?1", [&wid]).unwrap());
    let (lines, ok) = check_lines(ts);
    assert!(!ok && lines.iter().any(|l| l.contains(&wid)), "[C6] check missed a warranty end date: {lines:?}");
}

// ---- C7 ----

fn add_channel(ts: &TestServer, p: &Person, addr: &str) {
    let now = ts.state.now();
    let cfg = json!({"address": addr});
    let id = homebrew_server::util::new_id();
    let blob = ts.state.secrets.seal(&homebrew_server::secrets::channel_ad(&id, &p.id, "email"), cfg.to_string().as_bytes()).unwrap();
    ts.sql(|c| {
        c.execute(
            "INSERT INTO notification_channels (id, user_id, kind, label, config_encrypted, events_json, created_utc, verified_utc) VALUES (?1, ?2, 'email', 'mail', ?3, ?4, ?5, ?5)",
            rusqlite::params![id, p.id, blob, json!(["maintenance_due", "warranty_expiring"]).to_string(), now],
        )
        .unwrap()
    });
}

fn mails(ts: &TestServer) -> Vec<(String, String, String)> {
    ts.mail.lock().unwrap().iter().map(|m| (m.to.clone(), m.subject.clone(), m.body.clone())).collect()
}

/// Set up notices: a household and a private schedule already overdue, one due in 5 days, one far
/// off; a household warranty ending in 20 days and a private one ending in 3.
async fn notice_world(w: &World) -> Vec<(&'static str, String)> {
    let ts = &w.ts;
    for (p, a) in [(&w.owner, "olive@mail.example"), (&w.member, "max@mail.example"), (&w.reader, "rita@mail.example"), (&w.stranger, "sam@mail.example")] {
        add_channel(ts, p, a);
    }
    let today = parse(&ts.state.today());
    let p = "/api/v1/households/home";
    let mut out = vec![];
    for (vis, desc, last, n) in [("household", "SECRETDESC overdue", 400, 3), ("private", "SECRETDESC private overdue", 200, 1), ("household", "SECRETDESC soon", 25, 30), ("household", "SECRETDESC later", 1, 1)] {
        let r = ts.post(&format!("{p}/maintenance"), b(&w.owner), &json!({"description": desc, "frequency_value": n, "frequency_unit": if n == 30 { "days" } else { "months" }, "visibility": vis, "notes": "SECRETNOTE"})).await;
        assert_eq!(r.code(), 201, "{}", String::from_utf8_lossy(&r.body));
        let m = id(&r.json);
        let r = ts.post(&format!("{p}/completions"), b(&w.owner), &json!({"maintenance_id": m, "completed_date": fmt(today - Duration::days(last)), "cost_amount": "123.45", "currency": "USD", "notes": "SECRETNOTE"})).await;
        assert_eq!(r.code(), 201);
        out.push(("maintenance", m));
    }
    for (vis, days) in [("household", 20), ("private", 3)] {
        let r = ts.post(&format!("{p}/warranties"), b(&w.owner), &json!({"name": "SECRETNAME warranty", "warranty_type": "Extended", "visibility": vis, "end_date": fmt(today + Duration::days(days)), "notes": "SECRETNOTE"})).await;
        assert_eq!(r.code(), 201, "{}", String::from_utf8_lossy(&r.body));
        out.push(("warranty", id(&r.json)));
    }
    out
}

#[tokio::test(flavor = "multi_thread")]
async fn TestInvNotificationsCarryNoContent() {
    let w = world();
    let ts = &w.ts;
    let made = notice_world(&w).await;
    for _ in 0..40 {
        scan(ts).await;
        ts.advance(DAY);
    }
    scan(ts).await;
    let sent = mails(ts);
    assert!(sent.len() >= 8, "[B19] only {} notices were sent", sent.len());
    // Everything a record holds: names, descriptions, notes, amounts, dates and ids.
    let mut secrets: Vec<String> = vec!["SECRET".into(), "123.45".into()];
    for (t, i) in &made {
        secrets.push(i.clone());
        let tbl = cypherlog::app().record(t).unwrap().table;
        let dates: Vec<Option<String>> = ts.sql(|c| {
            let col = if *t == "maintenance" { "next_due_date" } else { "end_date" };
            vec![c.query_row(&format!("SELECT {col} FROM {tbl} WHERE id = ?1"), [i], |r| r.get(0)).unwrap()]
        });
        secrets.extend(dates.into_iter().flatten());
    }
    let completion_dates: Vec<String> = ts.sql(|c| c.prepare("SELECT completed_date FROM completions").unwrap().query_map([], |r| r.get(0)).unwrap().collect::<Result<_, _>>().unwrap());
    secrets.extend(completion_dates);
    for (to, subject, body) in &sent {
        for s in &secrets {
            assert!(!subject.contains(s.as_str()) && !body.contains(s.as_str()), "[C7] a notice to {to} carries record content {s:?}: {subject} / {body}");
        }
        assert!(
            body.contains(cypherlog::jobs::MAINTENANCE_MESSAGE) || body.contains(cypherlog::jobs::WARRANTY_MESSAGE),
            "[C7] a notice that isn't one of §7's fixed texts: {body}"
        );
        assert_ne!(to, "sam@mail.example", "[C7] someone outside the household got a notice");
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn TestInvDueNoticesSentOnce() {
    let w = world();
    let ts = &w.ts;
    notice_world(&w).await;
    // Run the scan many times a day, queue extra scans by hand, and keep going past the point
    // the crate prunes finished jobs (30 days).
    let hid = ts.sql(|c| c.query_row("SELECT id FROM households WHERE slug = 'home'", [], |r| r.get::<_, String>(0)).unwrap());
    for day in 0..70 {
        for _ in 0..3 {
            scan(ts).await;
        }
        ts.enqueue("due_scan", json!({"household_id": hid, "date": format!("extra-{day}")}));
        ts.run_jobs().await;
        ts.advance(DAY);
    }
    let sent = mails(ts);
    let count = |to: &str, body: &str| sent.iter().filter(|(t, _, b)| t == to && b.contains(body)).count();
    let (m, wm) = (cypherlog::jobs::MAINTENANCE_MESSAGE, cypherlog::jobs::WARRANTY_MESSAGE);
    // Maintenance. The overdue household schedule stays overdue (1 notice each), the private one
    // reaches only Olive, and the 30-day schedule falls due again each 30 days with no completion:
    // that is a new due date, so a new notice. The far one (due in about a month, then monthly)
    // the same. Exact counts per person come from the due dates the scan saw.
    let keys: Vec<String> = ts.sql(|c| c.prepare("SELECT key FROM due_notices ORDER BY key").unwrap().query_map([], |r| r.get(0)).unwrap().collect::<Result<_, _>>().unwrap());
    let per = |user: &Person, ev: &str| keys.iter().filter(|k| k.starts_with(ev) && k.ends_with(&user.id)).count();
    for (p, addr) in [(&w.owner, "olive@mail.example"), (&w.member, "max@mail.example"), (&w.reader, "rita@mail.example")] {
        assert_eq!(count(addr, m), per(p, "maintenance_due"), "[C7] {addr} got a maintenance notice more than once per (schedule, due date)");
        assert_eq!(count(addr, wm), per(p, "warranty_expiring"), "[C7] {addr} got a warranty notice more than once");
    }
    // Each key is unique by construction; check there's one key per (record, date, threshold, user).
    let distinct: std::collections::HashSet<&String> = keys.iter().collect();
    assert_eq!(distinct.len(), keys.len());
    // Warranties: the household one gets its 30-day notice and its on-the-day notice, for each of
    // the 3 members; the private one only Olive's, twice.
    assert_eq!(per(&w.owner, "warranty_expiring"), 4, "{keys:?}");
    assert_eq!(per(&w.member, "warranty_expiring"), 2);
    assert_eq!(per(&w.reader, "warranty_expiring"), 2);
    // The overdue private schedule: Olive only.
    assert!(per(&w.owner, "maintenance_due") > per(&w.member, "maintenance_due"));
    assert_eq!(count("sam@mail.example", m) + count("sam@mail.example", wm), 0);
    assert!(sent.len() >= 15, "[B19] only {} notices", sent.len());
}

// ---- B13 ----

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn TestInvJobsFencedCommit() {
    use homebrew_server::jobs::handler;
    use std::sync::Arc;
    use tokio::sync::Notify;
    let started = Arc::new(Notify::new());
    let go = Arc::new(Notify::new());
    let mut app = cypherlog::app();
    let real = cypherlog::jobs::due_scan_handler();
    let (s2, g2) = (started.clone(), go.clone());
    // The real due_scan, held back until the test lets it go.
    app.jobs = vec![(
        "due_scan",
        handler(move |ctx| {
            let (started, go, real) = (s2.clone(), g2.clone(), real.clone());
            async move {
                started.notify_one();
                go.notified().await;
                real(ctx).await
            }
        }),
    )];
    let w = Arc::new(world_with(app));
    notice_world(&w).await;
    let ts = &w.ts;
    let hid = ts.sql(|c| c.query_row("SELECT id FROM households WHERE slug = 'home'", [], |r| r.get::<_, String>(0)).unwrap());
    ts.enqueue("due_scan", json!({"household_id": hid, "date": "x"}));
    let bg = {
        let w = w.clone();
        tokio::spawn(async move { w.ts.run_jobs().await })
    };
    started.notified().await;
    // The lease runs out and another worker takes the job.
    ts.advance(homebrew_server::jobs::LEASE_SECS as u64 + 1);
    let lease = homebrew_server::clock::fmt_utc(ts.state.clock.now() + time::Duration::seconds(120));
    ts.sql(|c| c.execute("UPDATE jobs SET leased_by = 'worker-b', attempts = attempts + 1, lease_expires_utc = ?1 WHERE kind = 'due_scan'", [&lease]).unwrap());
    let snap = || (ts.count("SELECT count(*) FROM due_notices"), ts.count("SELECT count(*) FROM jobs WHERE kind = 'notify'"), ts.count("SELECT coalesce(sum(change_seq), 0) FROM maintenance"));
    let before = snap();
    go.notify_one();
    bg.await.unwrap();
    assert_eq!(before, snap(), "[B13] a due_scan that lost its lease still wrote");
    assert_eq!(before.0, 0);
    // Control: holding the lease, the same scan writes its notices.
    let w2 = world();
    notice_world(&w2).await;
    let hid = w2.ts.sql(|c| c.query_row("SELECT id FROM households WHERE slug = 'home'", [], |r| r.get::<_, String>(0)).unwrap());
    w2.ts.enqueue("due_scan", json!({"household_id": hid, "date": "x"}));
    w2.ts.run_jobs().await;
    assert!(w2.ts.count("SELECT count(*) FROM due_notices") >= 4, "[B19] the control scan wrote nothing");
}

#[tokio::test]
async fn TestUsageOnlyVehicleMaintenance() {
    let w = world();
    let ts = &w.ts;
    let p = "/api/v1/households/home";

    let vr = ts.post(&format!("{p}/vehicles"), b(&w.owner), &json!({"name": "Outback", "vehicle_type": "Personal Vehicle", "visibility": "household"})).await;
    assert_eq!(vr.code(), 201, "{}", String::from_utf8_lossy(&vr.body));
    let vid = id(&vr.json);

    // Usage-only vehicle schedule succeeds with next_due_date = null.
    let mr = ts
        .post(
            &format!("{p}/maintenance"),
            b(&w.owner),
            &json!({"vehicle_id": vid, "description": "Transmission fluid", "usage_interval": 40000, "usage_unit": "miles", "visibility": "household"}),
        )
        .await;
    assert_eq!(mr.code(), 201, "{}", String::from_utf8_lossy(&mr.body));
    assert!(mr.json["next_due_date"].is_null(), "{}", mr.json);
    let mid = id(&mr.json);

    // Attaching a completion keeps next_due_date = null and passes integrity check.
    let cr = ts
        .post(
            &format!("{p}/completions"),
            b(&w.owner),
            &json!({"maintenance_id": mid, "completed_date": "2026-06-01", "usage_reading": 45000, "visibility": "household"}),
        )
        .await;
    assert_eq!(cr.code(), 201, "{}", String::from_utf8_lossy(&cr.body));
    let got = ts.get(&format!("{p}/maintenance/{mid}"), b(&w.owner)).await;
    assert_eq!(got.code(), 200, "{}", String::from_utf8_lossy(&got.body));
    assert!(got.json["next_due_date"].is_null(), "{}", got.json);
    let (lines, ok) = check_lines(ts);
    assert!(ok, "{lines:?}");

    // Card summary formats usage interval cleanly instead of "every 0 ".
    let card = ts.get(&format!("/api/v1/cards/cypherlog:maintenance:{mid}"), b(&w.owner)).await;
    assert_eq!(card.code(), 200, "{}", String::from_utf8_lossy(&card.body));
    let summary = card.json["summary"].as_str().unwrap_or("");
    assert!(summary.contains("every 40000 miles"), "unexpected card summary: {summary}");
    assert!(!summary.contains("every 0"), "unexpected card summary: {summary}");

    // Scheduled row with neither frequency nor usage fails validation with 400.
    let bad_empty = ts
        .post(
            &format!("{p}/maintenance"),
            b(&w.owner),
            &json!({"vehicle_id": vid, "description": "Bad", "is_log_only": false, "visibility": "household"}),
        )
        .await;
    assert_eq!(bad_empty.code(), 400, "{}", String::from_utf8_lossy(&bad_empty.body));

    // Partial frequency pair fails validation with 400.
    let bad_partial = ts
        .post(
            &format!("{p}/maintenance"),
            b(&w.owner),
            &json!({"vehicle_id": vid, "description": "Half", "frequency_value": 6, "visibility": "household"}),
        )
        .await;
    assert_eq!(bad_partial.code(), 400, "{}", String::from_utf8_lossy(&bad_partial.body));

    // Switching a time-based schedule to usage-only via PATCH succeeds and clears next_due_date.
    let time_res = ts
        .post(
            &format!("{p}/maintenance"),
            b(&w.owner),
            &json!({"vehicle_id": vid, "description": "Brake pads", "frequency_value": 12, "frequency_unit": "months", "visibility": "household"}),
        )
        .await;
    assert_eq!(time_res.code(), 201, "{}", String::from_utf8_lossy(&time_res.body));
    assert!(!time_res.json["next_due_date"].is_null());
    let tid = id(&time_res.json);
    let ver = time_res.json["version"].as_i64().unwrap();

    let patched = ts
        .patch(
            &format!("{p}/maintenance/{tid}"),
            b(&w.owner),
            &json!({"expected_version": ver, "frequency_value": null, "frequency_unit": null, "usage_interval": 5000, "usage_unit": "miles"}),
        )
        .await;
    assert_eq!(patched.code(), 200, "{}", String::from_utf8_lossy(&patched.body));
    assert!(patched.json["next_due_date"].is_null(), "{}", patched.json);

    let card_both = ts.patch(
        &format!("{p}/maintenance/{tid}"),
        b(&w.owner),
        &json!({"expected_version": patched.json["version"].as_i64().unwrap(), "frequency_value": 6, "frequency_unit": "months"}),
    ).await;
    assert_eq!(card_both.code(), 200, "{}", String::from_utf8_lossy(&card_both.body));
    let both_card = ts.get(&format!("/api/v1/cards/cypherlog:maintenance:{tid}"), b(&w.owner)).await;
    let both_summary = both_card.json["summary"].as_str().unwrap_or("");
    assert!(both_summary.contains("every 6 months · every 5000 miles"), "unexpected card summary: {both_summary}");
}

#[tokio::test]
async fn TestPetCareSchedules() {
    let w = world();
    let ts = &w.ts;
    let p = "/api/v1/households/home";

    let pr = ts.post(&format!("{p}/pets"), b(&w.owner), &json!({"name": "Luna", "pet_type": "Dog", "visibility": "household"})).await;
    assert_eq!(pr.code(), 201, "{}", String::from_utf8_lossy(&pr.body));
    let pid = id(&pr.json);

    let vr = ts.post(&format!("{p}/vehicles"), b(&w.owner), &json!({"name": "Civic", "vehicle_type": "Personal Vehicle", "visibility": "household"})).await;
    assert_eq!(vr.code(), 201);
    let vid = id(&vr.json);

    // Reject care_type without pet_id.
    let bad_care = ts
        .post(
            &format!("{p}/maintenance"),
            b(&w.owner),
            &json!({"vehicle_id": vid, "care_type": "vaccine", "description": "Bad", "frequency_value": 1, "frequency_unit": "years", "visibility": "household"}),
        )
        .await;
    assert_eq!(bad_care.code(), 400, "{}", String::from_utf8_lossy(&bad_care.body));

    // Reject setting both vehicle_id and pet_id.
    let bad_multi = ts
        .post(
            &format!("{p}/maintenance"),
            b(&w.owner),
            &json!({"vehicle_id": vid, "pet_id": pid, "description": "Both", "frequency_value": 1, "frequency_unit": "years", "visibility": "household"}),
        )
        .await;
    assert_eq!(bad_multi.code(), 400, "{}", String::from_utf8_lossy(&bad_multi.body));

    // Create 3-year vaccine, 6-month prescription (with extension fields), and general care schedule.
    let vax = ts
        .post(
            &format!("{p}/maintenance"),
            b(&w.owner),
            &json!({"pet_id": pid, "care_type": "vaccine", "description": "Rabies", "frequency_value": 3, "frequency_unit": "years", "visibility": "household"}),
        )
        .await;
    assert_eq!(vax.code(), 201, "{}", String::from_utf8_lossy(&vax.body));
    let vax_id = id(&vax.json);

    let rx = ts
        .post(
            &format!("{p}/maintenance"),
            b(&w.owner),
            &json!({
                "pet_id": pid,
                "care_type": "prescription",
                "description": "Simparica Trio",
                "frequency_value": 6,
                "frequency_unit": "months",
                "dosage": "1 chew monthly",
                "pharmacy": "Vet Clinic",
                "rx_number": "RX-1234",
                "visibility": "household"
            }),
        )
        .await;
    assert_eq!(rx.code(), 201, "{}", String::from_utf8_lossy(&rx.body));
    let rx_id = id(&rx.json);
    assert_eq!(rx.json["dosage"], "1 chew monthly");
    assert_eq!(rx.json["pharmacy"], "Vet Clinic");
    assert_eq!(rx.json["rx_number"], "RX-1234");

    let care = ts
        .post(
            &format!("{p}/maintenance"),
            b(&w.owner),
            &json!({"pet_id": pid, "care_type": "care", "description": "Annual wellness exam", "frequency_value": 1, "frequency_unit": "years", "visibility": "household"}),
        )
        .await;
    assert_eq!(care.code(), 201, "{}", String::from_utf8_lossy(&care.body));

    // Attach completion with vet_visit_id and confirm extension round-trip and due-date roll forward.
    let today = ts.state.today();
    let comp = ts
        .post(
            &format!("{p}/completions"),
            b(&w.owner),
            &json!({"maintenance_id": vax_id, "completed_date": today, "vet_visit_id": "visit-1", "visibility": "household"}),
        )
        .await;
    assert_eq!(comp.code(), 201, "{}", String::from_utf8_lossy(&comp.body));
    assert_eq!(comp.json["vet_visit_id"], "visit-1");

    // Set rx anchor near today so it shows up in /maintenance/due.
    let rx_ver = rx.json["version"].as_i64().unwrap();
    let soon = fmt(parse(&today) - Duration::days(180));
    let rx_patch = ts
        .patch(
            &format!("{p}/maintenance/{rx_id}"),
            b(&w.owner),
            &json!({"expected_version": rx_ver, "anchor_date": soon}),
        )
        .await;
    assert_eq!(rx_patch.code(), 200, "{}", String::from_utf8_lossy(&rx_patch.body));

    // List filter ?pet_id=
    let list = ts.get(&format!("{p}/maintenance?pet_id={pid}"), b(&w.owner)).await;
    assert_eq!(list.code(), 200);
    assert_eq!(list.json["maintenance"].as_array().unwrap().len(), 3);

    // /maintenance/due includes pet schedule with subject.ref and care_type
    let due = ts.get(&format!("{p}/maintenance/due?within_days=30"), b(&w.owner)).await;
    assert_eq!(due.code(), 200);
    let rx_due = due.json["due"].as_array().unwrap().iter().find(|r| r["id"] == rx_id).expect("rx should appear in /maintenance/due");
    assert_eq!(rx_due["care_type"], "prescription");
    assert_eq!(rx_due["subject"]["ref"], format!("cypherlog:pet:{pid}"));

    // /history?ref=cypherlog:pet:<id> includes maintenance schedules & completions
    let hist = ts.get(&format!("{p}/history?ref=cypherlog:pet:{pid}"), b(&w.owner)).await;
    assert_eq!(hist.code(), 200);
    assert_eq!(hist.json["maintenance"].as_array().unwrap().len(), 3);

    // Pet card exposes Next care figure.
    let card = ts.get(&format!("/api/v1/cards/cypherlog:pet:{pid}"), b(&w.owner)).await;
    assert_eq!(card.code(), 200);
    assert!(card.json["url"].as_str().unwrap().ends_with(&format!("/pet/{pid}")));
    let figures = card.json["figures"].as_array().unwrap();
    let next_care = figures.iter().find(|f| f["label"] == "Next care").expect("pet card missing Next care figure");
    assert_ne!(next_care["value"], "—");

    let (lines, ok) = check_lines(ts);
    assert!(ok, "{lines:?}");
}
