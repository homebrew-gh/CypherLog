//! [B16] CypherLog's migrations re-run safely after a crash between applying and recording.
//! Alone in its own test binary: it sets the crate's process-wide crash switch.
#![allow(non_snake_case)]

mod common;
use common::*;

fn schema(ts: &TestServer) -> Vec<String> {
    ts.sql(|c| {
        let mut st = c.prepare("SELECT type || ' ' || name || ' ' || coalesce(sql, '') FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name").unwrap();
        st.query_map([], |r| r.get(0)).unwrap().collect::<Result<_, _>>().unwrap()
    })
}

static CRASH_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

#[tokio::test]
async fn TestInvMigrationsRerunnable() {
    let _guard = CRASH_LOCK.lock().await;
    use homebrew_server::testkit::TempDir;
    let clean = TestServer::new(cypherlog::app());
    let want = schema(&clean);
    drop(clean);
    let ids: Vec<&'static str> = homebrew_server::migrations::CRATE.iter().map(|m| m.id).chain(cypherlog::app().migrations.iter().map(|m| m.id)).collect();
    let own: Vec<&str> = cypherlog::app().migrations.iter().map(|m| m.id).collect();
    assert!(!own.is_empty());
    let mut crashed = 0;
    for (i, crash_at) in ids.iter().enumerate() {
        if !own.contains(crash_at) {
            continue;
        }
        let dir = TempDir::new("migr");
        let mut cfg = homebrew_server::config::Config::for_app("cypherlog");
        cfg.public_url = homebrew_server::testkit::PUBLIC_URL.into();
        *homebrew_server::db::FAIL_AFTER_APPLY.lock().unwrap() = Some(crash_at.to_string());
        let res = TestServer::start(cypherlog::app(), cfg.clone(), dir, homebrew_server::clock::Clock::fake());
        *homebrew_server::db::FAIL_AFTER_APPLY.lock().unwrap() = None;
        let (err, dir) = match res {
            Err(e) => e,
            Ok(_) => panic!("[B16] the injected crash after {crash_at} didn't stop startup"),
        };
        assert!(err.contains(crash_at), "{err}");
        {
            let c = rusqlite::Connection::open(dir.path().join("cypherlog.db")).unwrap();
            let applied: Vec<String> = c.prepare("SELECT id FROM schema_migrations ORDER BY rowid").unwrap().query_map([], |r| r.get(0)).unwrap().collect::<Result<_, _>>().unwrap();
            assert_eq!(applied, ids[..i].iter().map(|s| s.to_string()).collect::<Vec<_>>(), "[B16] after a crash in {crash_at}");
            if *crash_at == "cypherlog_0003" {
                let needle = "OR (usage_interval IS NOT NULL AND usage_unit IS NOT NULL)";
                assert!(want.iter().any(|w| w.contains(needle)), "[B19] expected maintenance constraint in final schema");
                let temp_left: i64 = c
                    .query_row(
                        "SELECT count(*) FROM sqlite_master WHERE name IN ('_cypherlog_0003_maintenance', '_cypherlog_0003_completions')",
                        [],
                        |r| r.get(0),
                    )
                    .unwrap();
                assert_eq!(temp_left, 0, "[B16] cypherlog_0003 left staging tables behind");
                let maint_sql: String = c
                    .query_row("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'maintenance'", [], |r| r.get(0))
                    .unwrap();
                assert!(!maint_sql.contains(needle), "[B16] cypherlog_0003 altered maintenance before committing");
            } else if *crash_at == "cypherlog_0004" {
                assert!(want.iter().any(|w| w.contains("idx_maintenance_pet")), "[B19] expected idx_maintenance_pet in final schema");
                let temp_left: i64 = c
                    .query_row(
                        "SELECT count(*) FROM sqlite_master WHERE name IN ('_cypherlog_0004_maintenance', '_cypherlog_0004_completions')",
                        [],
                        |r| r.get(0),
                    )
                    .unwrap();
                assert_eq!(temp_left, 0, "[B16] cypherlog_0004 left staging tables behind");
                let maint_sql: String = c
                    .query_row("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'maintenance'", [], |r| r.get(0))
                    .unwrap();
                assert!(!maint_sql.contains("pet_id"), "[B16] cypherlog_0004 altered maintenance before committing");
            } else {
                let tables = match *crash_at {
                    "cypherlog_0001" => "'properties', 'maintenance', 'record_files', 'due_notices'",
                    "cypherlog_0002" => "'payment_receipts', 'idx_payment_receipts_once', 'idx_payment_receipts_record'",
                    "cypherlog_0005" => "'utility_readings', 'idx_utility_readings_property', 'idx_utility_readings_company', 'idx_utility_readings_type_period'",
                    other => panic!("[B19] say what {other} makes"),
                };
                assert!(want.iter().any(|w| w.contains(tables.split('\'').nth(1).unwrap())), "[B19]");
                let has: i64 = c.query_row(&format!("SELECT count(*) FROM sqlite_master WHERE name IN ({tables})"), [], |r| r.get(0)).unwrap();
                assert_eq!(has, 0, "[B16] {crash_at} left tables behind");
            }
        }
        let ts = TestServer::start(cypherlog::app(), cfg, dir, homebrew_server::clock::Clock::fake()).map_err(|e| e.0).expect("[B16] restart after the crash");
        assert_eq!(schema(&ts), want, "[B16] after recovering from a crash in {crash_at}");
        let p = ts.person("olive", false);
        ts.household("home", &p);
        assert_eq!(ts.post("/api/v1/households/home/pets", b(&p), &json!({"name": "Rex", "pet_type": "Dog"})).await.code(), 201);
        crashed += 1;
    }
    assert_eq!(crashed, own.len(), "[B19] not every CypherLog migration was crashed");
}

#[tokio::test]
async fn TestMigration0003PreservesExistingRows() {
    let _guard = CRASH_LOCK.lock().await;
    use homebrew_server::testkit::TempDir;

    let dir = TempDir::new("migr0003");
    let mut cfg = homebrew_server::config::Config::for_app("cypherlog");
    cfg.public_url = homebrew_server::testkit::PUBLIC_URL.into();
    *homebrew_server::db::FAIL_AFTER_APPLY.lock().unwrap() = Some("cypherlog_0003".to_string());
    let res = TestServer::start(cypherlog::app(), cfg.clone(), dir, homebrew_server::clock::Clock::fake());
    *homebrew_server::db::FAIL_AFTER_APPLY.lock().unwrap() = None;
    let (_, dir) = match res {
        Err(e) => e,
        Ok(_) => panic!("expected stop before committing cypherlog_0003"),
    };

    // Seed a user, household, vehicle, time-based maintenance row, and completion on the cypherlog_0002 schema.
    let now = "2026-01-01T00:00:00Z";
    {
        let c = rusqlite::Connection::open(dir.path().join("cypherlog.db")).unwrap();
        c.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        c.execute(
            "INSERT INTO users (id, username, display_name, created_utc) VALUES ('u1', 'owner', 'Owner', ?1)",
            [now],
        )
        .unwrap();
        c.execute(
            "INSERT INTO households (id, slug, title, created_utc) VALUES ('h1', 'home', 'Home', ?1)",
            [now],
        )
        .unwrap();
        c.execute(
            "INSERT INTO vehicles (id, household_id, owner_user_id, visibility, version, change_seq, created_utc, updated_utc, created_by, updated_by, creator_user_id, name, vehicle_type)
             VALUES ('v1', 'h1', 'u1', 'household', 1, 1, ?1, ?1, 'u1', 'u1', 'u1', 'Outback', 'Personal Vehicle')",
            [now],
        )
        .unwrap();
        c.execute(
            "INSERT INTO maintenance (id, household_id, owner_user_id, visibility, version, change_seq, created_utc, updated_utc, created_by, updated_by, creator_user_id, vehicle_id, description, is_log_only, frequency_value, frequency_unit, anchor_date, anchor_source, next_due_date)
             VALUES ('m1', 'h1', 'u1', 'household', 1, 2, ?1, ?1, 'u1', 'u1', 'u1', 'v1', 'Oil change', 0, 6, 'months', '2025-12-01', 'created', '2026-06-01')",
            [now],
        )
        .unwrap();
        c.execute(
            "INSERT INTO completions (id, household_id, owner_user_id, visibility, version, change_seq, created_utc, updated_utc, created_by, updated_by, creator_user_id, maintenance_id, completed_date, usage_reading, notes)
             VALUES ('c1', 'h1', 'u1', 'household', 1, 3, ?1, ?1, 'u1', 'u1', 'u1', 'm1', '2025-12-01', 42000.0, 'synthetic')",
            [now],
        )
        .unwrap();
        c.execute(
            "INSERT INTO server_meta (key, value) VALUES ('change_seq', '10') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [],
        )
        .unwrap();
    }

    let ts = TestServer::start(cypherlog::app(), cfg, dir, homebrew_server::clock::Clock::fake())
        .map_err(|e| e.0)
        .expect("cypherlog_0003 should migrate populated DB");

    let (maint_desc, comp_reading, fk_errors): (String, f64, i64) = ts.sql(|c| {
        let desc: String = c.query_row("SELECT description FROM maintenance WHERE id = 'm1'", [], |r| r.get(0)).unwrap();
        let reading: f64 = c.query_row("SELECT usage_reading FROM completions WHERE id = 'c1'", [], |r| r.get(0)).unwrap();
        let fks: i64 = c
            .prepare("PRAGMA foreign_key_check")
            .unwrap()
            .query_map([], |_| Ok(1i64))
            .unwrap()
            .count() as i64;
        (desc, reading, fks)
    });
    assert_eq!(maint_desc, "Oil change");
    assert_eq!(comp_reading, 42000.0);
    assert_eq!(fk_errors, 0);

    let p = ts.person("olive", false);
    ts.household("fresh", &p);
    let vr = ts.post("/api/v1/households/fresh/vehicles", b(&p), &json!({"name": "Civic", "vehicle_type": "Personal Vehicle"})).await;
    assert_eq!(vr.code(), 201, "{}", String::from_utf8_lossy(&vr.body));
    let vid = id(&vr.json);
    let mr = ts.post(
        "/api/v1/households/fresh/maintenance",
        b(&p),
        &json!({"vehicle_id": vid, "description": "Brake fluid", "usage_interval": 30000, "usage_unit": "miles"}),
    ).await;
    assert_eq!(mr.code(), 201, "{}", String::from_utf8_lossy(&mr.body));
}

#[tokio::test]
async fn TestMigration0004PreservesExistingRows() {
    let _guard = CRASH_LOCK.lock().await;
    use homebrew_server::testkit::TempDir;

    let dir = TempDir::new("migr0004");
    let mut cfg = homebrew_server::config::Config::for_app("cypherlog");
    cfg.public_url = homebrew_server::testkit::PUBLIC_URL.into();
    *homebrew_server::db::FAIL_AFTER_APPLY.lock().unwrap() = Some("cypherlog_0004".to_string());
    let res = TestServer::start(cypherlog::app(), cfg.clone(), dir, homebrew_server::clock::Clock::fake());
    *homebrew_server::db::FAIL_AFTER_APPLY.lock().unwrap() = None;
    let (_, dir) = match res {
        Err(e) => e,
        Ok(_) => panic!("expected stop before committing cypherlog_0004"),
    };

    let now = "2026-01-01T00:00:00Z";
    {
        let c = rusqlite::Connection::open(dir.path().join("cypherlog.db")).unwrap();
        c.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        c.execute(
            "INSERT INTO users (id, username, display_name, created_utc) VALUES ('u1', 'owner', 'Owner', ?1)",
            [now],
        )
        .unwrap();
        c.execute(
            "INSERT INTO households (id, slug, title, created_utc) VALUES ('h1', 'home', 'Home', ?1)",
            [now],
        )
        .unwrap();
        c.execute(
            "INSERT INTO vehicles (id, household_id, owner_user_id, visibility, version, change_seq, created_utc, updated_utc, created_by, updated_by, creator_user_id, name, vehicle_type)
             VALUES ('v1', 'h1', 'u1', 'household', 1, 1, ?1, ?1, 'u1', 'u1', 'u1', 'Outback', 'Personal Vehicle')",
            [now],
        )
        .unwrap();
        c.execute(
            "INSERT INTO maintenance (id, household_id, owner_user_id, visibility, version, change_seq, created_utc, updated_utc, created_by, updated_by, creator_user_id, vehicle_id, description, is_log_only, usage_interval, usage_unit, anchor_date, anchor_source, next_due_date)
             VALUES ('m1', 'h1', 'u1', 'household', 1, 2, ?1, ?1, 'u1', 'u1', 'u1', 'v1', 'Transmission fluid', 0, 40000.0, 'miles', '2025-12-01', 'created', NULL)",
            [now],
        )
        .unwrap();
        c.execute(
            "INSERT INTO completions (id, household_id, owner_user_id, visibility, version, change_seq, created_utc, updated_utc, created_by, updated_by, creator_user_id, maintenance_id, completed_date, usage_reading, notes)
             VALUES ('c1', 'h1', 'u1', 'household', 1, 3, ?1, ?1, 'u1', 'u1', 'u1', 'm1', '2025-12-01', 42000.0, 'synthetic')",
            [now],
        )
        .unwrap();
        c.execute(
            "INSERT INTO server_meta (key, value) VALUES ('change_seq', '10') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [],
        )
        .unwrap();
    }

    let ts = TestServer::start(cypherlog::app(), cfg, dir, homebrew_server::clock::Clock::fake())
        .map_err(|e| e.0)
        .expect("cypherlog_0004 should migrate populated DB");

    let (maint_desc, pet_id_is_null, usage_iv, comp_reading, fk_errors): (String, bool, f64, f64, i64) = ts.sql(|c| {
        let (desc, pet_id, iv): (String, Option<String>, f64) = c
            .query_row("SELECT description, pet_id, usage_interval FROM maintenance WHERE id = 'm1'", [], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?))
            })
            .unwrap();
        let reading: f64 = c.query_row("SELECT usage_reading FROM completions WHERE id = 'c1'", [], |r| r.get(0)).unwrap();
        let fks: i64 = c
            .prepare("PRAGMA foreign_key_check")
            .unwrap()
            .query_map([], |_| Ok(1i64))
            .unwrap()
            .count() as i64;
        (desc, pet_id.is_none(), iv, reading, fks)
    });
    assert_eq!(maint_desc, "Transmission fluid");
    assert!(pet_id_is_null);
    assert_eq!(usage_iv, 40000.0);
    assert_eq!(comp_reading, 42000.0);
    assert_eq!(fk_errors, 0);

    let p = ts.person("olive", false);
    ts.household("fresh", &p);
    let pr = ts.post("/api/v1/households/fresh/pets", b(&p), &json!({"name": "Luna", "pet_type": "Dog"})).await;
    assert_eq!(pr.code(), 201, "{}", String::from_utf8_lossy(&pr.body));
    let pid = id(&pr.json);
    let mr = ts.post(
        "/api/v1/households/fresh/maintenance",
        b(&p),
        &json!({"pet_id": pid, "care_type": "vaccine", "description": "Rabies", "frequency_value": 3, "frequency_unit": "years"}),
    ).await;
    assert_eq!(mr.code(), 201, "{}", String::from_utf8_lossy(&mr.body));
}
