//! Integration tests for utility readings, validation, idempotency, bill PDFs, agent draft-first MCP flow, and summaries.
#![allow(non_snake_case)]

mod common;
use common::*;

#[tokio::test]
async fn utility_reading_validation_and_idempotency() {
    let w = world();
    let ts = &w.ts;
    let p = "/api/v1/households/home";

    let prop = id(&ts.post(&format!("{p}/properties"), b(&w.owner), &json!({"name": "Main House"})).await.json);
    let comp = id(&ts.post(&format!("{p}/companies"), b(&w.owner), &json!({"name": "City Power", "service_type": "Utility"})).await.json);

    // Invalid period (start after end).
    let bad_period = ts
        .post(
            &format!("{p}/utility-readings"),
            b(&w.owner),
            &json!({
                "utility_type": "electric",
                "period_start": "2026-06-01",
                "period_end": "2026-05-01",
                "usage_amount": 500.0,
                "unit": "kWh",
            }),
        )
        .await;
    assert_eq!(bad_period.code(), 400, "start > end should fail: {}", String::from_utf8_lossy(&bad_period.body));

    // Negative usage.
    let bad_usage = ts
        .post(
            &format!("{p}/utility-readings"),
            b(&w.owner),
            &json!({
                "utility_type": "electric",
                "period_start": "2026-05-01",
                "period_end": "2026-06-01",
                "usage_amount": -10.0,
                "unit": "kWh",
            }),
        )
        .await;
    assert_eq!(bad_usage.code(), 400, "negative usage should fail");

    // Invalid utility_type / unit.
    let bad_type = ts
        .post(
            &format!("{p}/utility-readings"),
            b(&w.owner),
            &json!({
                "utility_type": "coal",
                "period_start": "2026-05-01",
                "period_end": "2026-06-01",
                "usage_amount": 100.0,
                "unit": "kWh",
            }),
        )
        .await;
    assert_eq!(bad_type.code(), 400, "invalid utility_type should fail");

    let bad_unit = ts
        .post(
            &format!("{p}/utility-readings"),
            b(&w.owner),
            &json!({
                "utility_type": "water",
                "period_start": "2026-05-01",
                "period_end": "2026-06-01",
                "usage_amount": 100.0,
                "unit": "barrels",
            }),
        )
        .await;
    assert_eq!(bad_unit.code(), 400, "invalid unit should fail");

    // Idempotent external_id create (Plop re-processing same bill).
    let body = json!({
        "external_id": "plop:electric:2026-05-01:2026-05-31",
        "property_id": prop,
        "company_id": comp,
        "utility_type": "electric",
        "period_start": "2026-05-01",
        "period_end": "2026-05-31",
        "usage_amount": 600.0,
        "unit": "kWh",
        "bill_amount": "96.00",
        "currency": "USD",
    });
    let first = ts.post(&format!("{p}/utility-readings"), b(&w.owner), &body).await;
    assert_eq!(first.code(), 201, "{}", String::from_utf8_lossy(&first.body));
    let first_id = id(&first.json);

    let repeat = ts.post(&format!("{p}/utility-readings"), b(&w.owner), &body).await;
    assert!(repeat.code() == 200 || repeat.code() == 201, "repeat status: {}", repeat.code());
    assert_eq!(id(&repeat.json), first_id, "idempotent external_id must return existing reading");

    let listed = ts.get(&format!("{p}/utility-readings?utility_type=electric"), b(&w.member)).await;
    assert_eq!(listed.code(), 200);
    assert_eq!(listed.json["utility_readings"].as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn agent_draft_first_mcp_flow_and_summary() {
    let w = world();
    let ts = &w.ts;
    let p = "/api/v1/households/home";

    let prop = id(&ts.post(&format!("{p}/properties"), b(&w.owner), &json!({"name": "Maple St"})).await.json);
    let comp = id(&ts.post(&format!("{p}/companies"), b(&w.owner), &json!({"name": "Metro Electric", "service_type": "Utility"})).await.json);

    // Seed historical readings (today in TestServer clock — let's check via summary as_of).
    let baseline = ts.get(&format!("{p}/utility-readings/summary"), b(&w.owner)).await;
    assert_eq!(baseline.code(), 200);
    let today_str = baseline.json["as_of"].as_str().unwrap();
    let today = cypherlog::rules::parse_date(today_str).unwrap();

    let fmt = |d: time::Date| cypherlog::rules::fmt_date(d);
    let yoy_end = cypherlog::rules::add_months(today, -12).unwrap();
    let yoy_start = yoy_end - time::Duration::days(30);
    let prev_end = today - time::Duration::days(31);
    let prev_start = prev_end - time::Duration::days(30);
    let curr_start = today - time::Duration::days(30);

    // YoY reading: 600 kWh / 30 days = 20.0 kWh/day.
    assert_eq!(
        ts.post(
            &format!("{p}/utility-readings"),
            b(&w.owner),
            &json!({
                "property_id": prop,
                "company_id": comp,
                "utility_type": "electric",
                "period_start": fmt(yoy_start),
                "period_end": fmt(yoy_end),
                "usage_amount": 600.0,
                "unit": "kWh",
                "bill_amount": "90.00",
                "currency": "USD",
            }),
        )
        .await
        .code(),
        201
    );

    // Previous period: 750 kWh / 30 days = 25.0 kWh/day.
    assert_eq!(
        ts.post(
            &format!("{p}/utility-readings"),
            b(&w.owner),
            &json!({
                "property_id": prop,
                "company_id": comp,
                "utility_type": "electric",
                "period_start": fmt(prev_start),
                "period_end": fmt(prev_end),
                "usage_amount": 750.0,
                "unit": "kWh",
                "bill_amount": "120.00",
                "currency": "USD",
            }),
        )
        .await
        .code(),
        201
    );

    // Upload a bill PDF attachment and attach via invoice role.
    let pdf = ts.send_bytes("POST", &format!("{p}/files"), b(&w.owner), Some(b"%PDF-1.4\nbill"), Some("application/pdf")).await;
    assert_eq!(pdf.code(), 201, "upload pdf: {}", String::from_utf8_lossy(&pdf.body));
    let sha = pdf.json["sha256"].as_str().unwrap().to_string();

    // Agent drafts the latest reading (900 kWh / 30 days = 30.0 kWh/day) via MCP create_draft.
    let (_, mcp_tok) = ts.mint(&w.owner, "mcp", &["read", "draft"], &["*"], &["household"]);
    let (is_err, text) = mcp(
        ts,
        &mcp_tok,
        "create_draft",
        json!({
            "household": "home",
            "record_type": "utility_reading",
            "note": "Parsed from Dec electric bill in Plop",
            "content": {
                "external_id": "plop:sha256:dec-electric",
                "property_id": prop,
                "company_id": comp,
                "utility_type": "electric",
                "period_start": fmt(curr_start),
                "period_end": fmt(today),
                "usage_amount": 900.0,
                "unit": "kWh",
                "bill_amount": "150.00",
                "currency": "USD",
                "peak_kwh": 420.5,
                "files": [{"sha256": sha, "role": "invoice", "name": "dec-electric.pdf"}],
            }
        }),
    )
    .await;
    assert!(!is_err, "create_draft failed: {text}");
    let parse_mcp = |s: &str| -> Value {
        let json_part = s.split_once('\n').map(|(_, rest)| rest).unwrap_or(s);
        serde_json::from_str(json_part).unwrap_or_else(|e| panic!("invalid mcp json ({e}): {s}"))
    };
    let draft_json = parse_mcp(&text);
    let draft_id = id(&draft_json);

    // Before approval, only 2 readings are live.
    let pre = ts.get(&format!("{p}/utility-readings?utility_type=electric"), b(&w.member)).await;
    assert_eq!(pre.json["utility_readings"].as_array().unwrap().len(), 2);

    // Human approves the draft.
    let approved = ts.post(&format!("{p}/drafts/{draft_id}/done"), b(&w.owner), &json!({})).await;
    assert_eq!(approved.code(), 200, "approve draft: {}", String::from_utf8_lossy(&approved.body));

    // Agent queries list_records and utility_summary.
    let (is_err, list_text) = mcp(
        ts,
        &mcp_tok,
        "list_records",
        json!({"household": "home", "type": "utility_reading", "filters": {"utility_type": "electric"}}),
    )
    .await;
    assert!(!is_err, "list_records failed: {list_text}");
    let list_json = parse_mcp(&list_text);
    let rows = list_json["utility_readings"].as_array().unwrap();
    assert_eq!(rows.len(), 3);
    assert_eq!(rows[0]["peak_kwh"], json!(420.5));
    assert_eq!(rows[0]["files"][0]["role"], json!("invoice"));
    assert_eq!(rows[0]["files"][0]["name"], json!("dec-electric.pdf"));

    let (is_err, sum_text) = mcp(
        ts,
        &mcp_tok,
        "utility_summary",
        json!({"household": "home", "utility_type": "electric", "months": 12}),
    )
    .await;
    assert!(!is_err, "utility_summary failed: {sum_text}");
    let sum_json = parse_mcp(&sum_text);
    let elec = &sum_json["utilities"][0];
    assert_eq!(elec["utility_type"], json!("electric"));
    assert_eq!(elec["unit"], json!("kWh"));
    assert_eq!(elec["reading_count"], json!(3));
    assert_eq!(elec["total_usage"], json!(2250.0));
    assert_eq!(elec["total_days"], json!(90));
    assert_eq!(elec["avg_daily_usage"], json!(25.0));
    assert_eq!(elec["total_cost"], json!({"USD": "360.00"}));
    assert_eq!(elec["effective_unit_rate"], json!({"USD": "0.1600"}));
    assert_eq!(elec["latest"]["daily_usage"], json!(30.0));
    assert_eq!(elec["previous_period_daily_pct"], json!(20.0));
    assert_eq!(elec["yoy_daily_pct"], json!(50.0));
}
