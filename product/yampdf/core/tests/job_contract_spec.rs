//! The contract REFUSES a malformed job; it never panics.
//!
//! The renderer stamps the operation into every document of a batch, and
//! stamping a NUMBER is a panic, not an error: a caller that sends a
//! number instead of a job took the worker down instead of being
//! answered. A malformed job is an INVALID_INPUT, and that is what a
//! caller may rely on.
//!
//! cargo test --release --test job_contract_spec -- --test-threads=1
use serde_json::json;
use yampdf::contract::job_contract::{length_to_mm, margin_mm, size_mm, validate_job, ImageOptimization, Job};
use yampdf::planner_service::{execute, PlannerOptions};

/// A batch whose documents array holds `entry` where a job belongs.
fn batch_with(entry: serde_json::Value) -> serde_json::Value {
    json!({
        "contractVersion": 0,
        "operation": "renderBatch",
        "documents": [entry]
    })
}

/// The refusal a malformed job gets: a code and a message, never a panic.
fn refusal(job: &serde_json::Value) -> (String, String) {
    match validate_job(job) {
        Ok(_) => panic!("the job must be refused, not accepted"),
        Err(e) => (e.code.to_string(), e.message.clone()),
    }
}

#[test]
fn a_document_that_is_not_a_job_is_refused() {
    let (code, message) = refusal(&batch_with(json!(123)));
    assert_eq!(code, "INVALID_INPUT", "the refusal must carry the stable code");
    assert!(
        message.contains("documents[0]"),
        "the refusal must name the entry it refused: {message}"
    );
}

#[test]
fn every_malformed_document_is_refused_the_same_way() {
    // A string, a boolean, an array and a null are refused exactly like
    // the number: the same code, and the refusal names the entry.
    for entry in [
        json!("not a job"),
        json!(true),
        json!([1, 2]),
        json!(null),
    ] {
        let (code, message) = refusal(&batch_with(entry.clone()));
        assert_eq!(code, "INVALID_INPUT", "the refusal must carry the stable code");
        assert!(
            message.contains("documents[0]"),
            "the refusal must name the entry it refused: {message}"
        );
    }
}

#[test]
fn the_planner_answers_a_malformed_batch_instead_of_dying() {
    // The same job through the planner: the caller gets the refusal, and
    // the process is still alive to answer the next one.
    let err = execute(&batch_with(json!(123)), &PlannerOptions::default())
        .expect_err("the malformed batch must be refused");
    assert_eq!(err.code, "INVALID_INPUT", "the refusal must carry the stable code");
    // The process survived: a second, well-formed refusal still comes back.
    let err = execute(&batch_with(json!("x")), &PlannerOptions::default())
        .expect_err("the malformed batch must be refused");
    assert_eq!(err.code, "INVALID_INPUT");
}

#[test]
fn a_well_formed_batch_is_still_accepted() {
    // The refusal must not swallow the valid jobs: the contract accepts
    // what it always accepted.
    let job = json!({
        "contractVersion": 0,
        "operation": "renderBatch",
        "documents": [
            {"html": "<p>a</p>", "size": ["100mm", "50mm"]}
        ]
    });
    assert!(
        validate_job(&job).is_ok(),
        "a well-formed batch must still be accepted"
    );
}

#[test]
fn the_wire_schema_requires_an_exclusive_source_and_count_mode() {
    let schema: serde_json::Value =
        serde_json::from_str(include_str!("../contract/job.schema.json")).expect("job schema");
    let when = |operation: &str| {
        let rule = schema["allOf"]
            .as_array()
            .unwrap()
            .iter()
            .find(|rule| rule["if"]["properties"]["operation"]["const"] == operation)
            .unwrap_or_else(|| panic!("missing wire schema for {operation}"));
        &rule["then"]
    };
    let source_ref = json!({"$ref": "#/definitions/renderSource"});
    let source = &schema["definitions"]["renderSource"];
    assert_eq!(source["type"], "object");
    assert_eq!(
        source["oneOf"],
        json!([{"required": ["html"]}, {"required": ["htmlFile"]}])
    );
    for field in ["html", "htmlFile"] {
        assert_eq!(
            source["properties"][field]["$ref"],
            format!("#/properties/{field}")
        );
        assert_eq!(schema["properties"][field]["type"], "string");
    }
    assert_eq!(*when("render"), source_ref);
    let batch = when("renderBatch");
    assert_eq!(batch["required"], json!(["documents"]));
    assert_eq!(batch["properties"]["documents"]["minItems"], 1);
    assert_eq!(
        batch["properties"]["documents"]["items"],
        json!({"$ref": "#/definitions/renderBatchDocument"})
    );
    assert_eq!(
        schema["definitions"]["renderBatchDocument"]["allOf"],
        json!([source_ref])
    );
    let repeat = when("repeat");
    assert_eq!(repeat["required"], json!(["repeat"]));
    assert!(repeat["allOf"].as_array().unwrap().contains(&source_ref));
    assert_eq!(repeat["properties"]["repeat"]["required"], json!(["count"]));
    assert_eq!(
        repeat["properties"]["repeat"]["not"]["required"],
        json!(["data"])
    );
}

#[test]
fn the_render_batch_parity_corpus_matches_rust_validation() {
    let corpus: serde_json::Value =
        serde_json::from_str(include_str!("../contract/fixtures/render-batch-parity.json"))
            .expect("render batch parity corpus");
    for case in corpus.as_array().expect("array of render batch cases") {
        let name = case["name"].as_str().expect("case name");
        let expected = case["valid"].as_bool().expect("case verdict");
        match validate_job(&case["job"]) {
            Ok(Job::Batch(documents)) if expected => {
                if let Some(policies) = case["enginePolicies"].as_array() {
                    let actual: Vec<_> = documents.iter()
                        .map(|document| document.engine_policy.as_str())
                        .collect();
                    assert_eq!(json!(actual), json!(policies), "{name}");
                }
            }
            Err(error) if !expected => assert_eq!(error.code, "INVALID_INPUT", "{name}"),
            result => panic!("{name}: expected valid={expected}, received {result:?}"),
        }
    }
}

#[test]
fn the_planner_refuses_incomplete_batch_and_count_jobs() {
    let cases = [
        (
            json!({"contractVersion": 0, "operation": "renderBatch", "documents": []}),
            "non-empty documents",
        ),
        (batch_with(json!({})), "html / htmlFile"),
        (
            json!({
                "contractVersion": 0,
                "operation": "repeat",
                "html": "<p>x</p>",
                "repeat": {"count": 2, "data": [1]}
            }),
            "exactly one of count",
        ),
        (
            json!({"contractVersion": 0, "operation": "repeat", "repeat": {"count": 2}}),
            "identical source",
        ),
    ];
    for (job, reason) in cases {
        let (code, message) = refusal(&job);
        assert_eq!(code, "INVALID_INPUT", "{job}: {message}");
        assert!(message.contains(reason), "{job}: {message}");
    }
}

#[test]
fn a_batch_cannot_relax_its_offline_engine_policy() {
    let mut batch = json!({
        "contractVersion": 0,
        "operation": "renderBatch",
        "documents": [
            {"html": "<p>a</p>"},
            {"html": "<p>b</p>", "enginePolicy": "pinned"},
            {"html": "<p>c</p>", "enginePolicy": "offline"}
        ]
    });
    for (root_policy, expected) in [
        (None, ["omitted", "pinned", "offline"]),
        (Some("pinned"), ["pinned", "pinned", "offline"]),
        (Some("offline"), ["offline", "offline", "offline"]),
    ] {
        if let Some(policy) = root_policy {
            batch["enginePolicy"] = json!(policy);
        }
        let Job::Batch(documents) = validate_job(&batch).unwrap() else { panic!("expected a batch") };
        let policies: Vec<_> = documents.iter().map(|doc| doc.engine_policy.as_str()).collect();
        assert_eq!(policies, expected);
    }
    batch["documents"][1]["enginePolicy"] = json!("unsupported");
    let (code, message) = refusal(&batch);
    assert_eq!(code, "INVALID_INPUT");
    assert!(message.contains("enginePolicy"));
}

#[test]
fn a_batch_inherits_managed_without_relaxing_explicit_pinned_or_offline() {
    let mut batch = json!({
        "contractVersion": 0, "operation": "renderBatch", "enginePolicy": "managed",
        "documents": [{"html": "a"}, {"html": "b", "enginePolicy": "pinned"},
                      {"html": "c", "enginePolicy": "offline"}]
    });
    let policies = |input: &serde_json::Value| {
        let Job::Batch(documents) = validate_job(input).unwrap() else { panic!("expected a batch") };
        documents.iter().map(|doc| doc.engine_policy.as_str()).collect::<Vec<_>>()
    };
    assert_eq!(policies(&batch), ["managed", "pinned", "offline"]);
    batch["enginePolicy"] = json!("pinned");
    batch["documents"][1]["enginePolicy"] = json!("managed");
    assert_eq!(policies(&batch), ["pinned", "pinned", "offline"]);
    batch.as_object_mut().unwrap().remove("enginePolicy");
    assert_eq!(policies(&batch), ["omitted", "managed", "offline"]);
}

#[test]
fn batch_root_options_are_validated_before_the_planner_uses_them() {
    for (field, invalid) in [
        ("enginePolicy", json!("unsupported")),
        ("enginePolicy", json!(null)),
        ("recycleEvery", json!(0)),
        ("recycleEvery", json!("17")),
    ] {
        let mut batch = batch_with(json!({"html": "<p>a</p>"}));
        batch[field] = invalid;
        let (code, message) = refusal(&batch);
        assert_eq!(code, "INVALID_INPUT");
        assert!(message.contains(field));
    }
    for count in [1, 250] {
        let mut batch = batch_with(json!({"html": "<p>a</p>"}));
        batch["recycleEvery"] = json!(count);
        assert!(validate_job(&batch).is_ok());
    }
}

/// A render job with the extra field under test.
fn job_with(field: &str, value: serde_json::Value) -> serde_json::Value {
    let mut job = json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>"
    });
    job[field] = value;
    job
}

fn jobs_with_image_optimization(policy: Option<serde_json::Value>) -> Vec<serde_json::Value> {
    let source = {
        let mut source = json!({"html": "<p>x</p>", "size": "A5"});
        if let Some(policy) = policy {
            source["imageOptimization"] = policy;
        }
        source
    };
    let mut render = source.clone();
    render["contractVersion"] = json!(0);
    render["operation"] = json!("render");
    let batch = json!({
        "contractVersion": 0,
        "operation": "renderBatch",
        "documents": [source.clone()]
    });
    let mut repeat = source;
    repeat["contractVersion"] = json!(0);
    repeat["operation"] = json!("repeat");
    repeat["repeat"] = json!({"count": 1});
    vec![render, batch, repeat]
}

fn normalized_image_optimization(job: &serde_json::Value) -> ImageOptimization {
    match validate_job(job).expect("the image optimization policy must be valid") {
        Job::Render(source) => source.image_optimization,
        Job::Batch(mut sources) => sources.remove(0).image_optimization,
        Job::RepeatCount { source, count: 1 } => source.image_optimization,
        other => panic!("expected a render surface, got {other:?}"),
    }
}

#[test]
fn image_optimization_defaults_and_valid_policies_normalize_on_every_render_surface() {
    for job in jobs_with_image_optimization(None) {
        assert_eq!(normalized_image_optimization(&job), ImageOptimization::Lossless);
    }

    for (policy, expected) in [
        (json!({"mode": "none"}), ImageOptimization::None),
        (json!({"mode": "lossless"}), ImageOptimization::Lossless),
    ] {
        for job in jobs_with_image_optimization(Some(policy.clone())) {
            assert_eq!(normalized_image_optimization(&job), expected);
        }
    }

    for quality_percent in [1, 50, 100] {
        let expected = ImageOptimization::Lossy { quality_percent };
        for job in jobs_with_image_optimization(Some(json!({
            "mode": "lossy",
            "qualityPercent": quality_percent
        }))) {
            assert_eq!(normalized_image_optimization(&job), expected);
        }
    }
}

#[test]
fn invalid_image_optimization_combinations_are_refused_on_every_render_surface() {
    for policy in [
        json!("lossless"),
        json!(null),
        json!({}),
        json!({"mode": 7}),
        json!({"mode": "unknown"}),
        json!({"mode": "none", "qualityPercent": 50}),
        json!({"mode": "lossless", "qualityPercent": 50}),
        json!({"mode": "lossy"}),
        json!({"mode": "lossy", "qualityPercent": 0}),
        json!({"mode": "lossy", "qualityPercent": 101}),
        json!({"mode": "lossy", "qualityPercent": -1}),
        json!({"mode": "lossy", "qualityPercent": 50.5}),
        json!({"mode": "lossy", "qualityPercent": "50"}),
    ] {
        for job in jobs_with_image_optimization(Some(policy.clone())) {
            let (code, message) = refusal(&job);
            assert_eq!(code, "INVALID_INPUT", "{policy} must be refused: {message}");
        }
    }
}

#[test]
fn a_field_of_the_wrong_type_is_refused_and_named() {
    for (field, value) in [
        ("waitForNetwork", json!("yes")),
        ("baseDir", json!(42)),
        ("margin", json!(true)),
        ("size", json!(42)),
    ] {
        let (code, message) = refusal(&job_with(field, value));
        assert_eq!(code, "INVALID_INPUT", "the refusal must carry the stable code");
        assert!(
            message.contains(field),
            "the refusal must name the field it refused ({field}): {message}"
        );
    }
}

#[test]
fn the_other_fields_are_refused_too() {
    // The rest of the fields that carry a meaning: a wrong type is a
    // refusal in every one of them, and the refusal names the field.
    for (field, value) in [
        ("html", json!(7)),
        ("htmlFile", json!(7)),
        ("js", json!("true")),
        ("styles", json!("body{}")),
        ("recycleEvery", json!("250")),
        ("enginePolicy", json!(3)),
    ] {
        let (code, message) = refusal(&job_with(field, value));
        assert_eq!(code, "INVALID_INPUT", "the refusal must carry the stable code");
        assert!(
            message.contains(field),
            "the refusal must name the field it refused ({field}): {message}"
        );
    }
}

#[test]
fn a_valid_job_keeps_its_meaning() {
    // The refusal must not swallow the valid jobs: every field with the
    // right type keeps what it means.
    let job = json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>",
        "baseDir": "/tmp",
        "waitForNetwork": true,
        "js": false,
        "margin": "10mm",
        "size": ["100mm", "50mm"],
        "recycleEvery": 250,
        "enginePolicy": "pinned",
        "styles": [{"type": "css", "content": "body{color:red}"}]
    });
    let parsed = validate_job(&job).expect("a valid job must be accepted");
    let rendered = match parsed {
        yampdf::contract::job_contract::Job::Render(r) => r,
        other => panic!("expected a render job, got {other:?}"),
    };
    assert_eq!(rendered.base_dir.as_deref(), Some("/tmp"), "the base directory keeps its meaning");
    assert!(rendered.wait_for_network, "the network wait keeps its meaning");
    assert_eq!(rendered.margin.as_deref(), Some("10mm"), "the margin keeps its meaning");
    assert_eq!(rendered.recycle_every, Some(250), "the recycle count keeps its meaning");
    assert_eq!(rendered.engine_policy.as_str(), "pinned", "the engine policy keeps its meaning");
    assert_eq!(rendered.styles.len(), 1, "the styles keep their meaning");
}

#[test]
fn an_absent_field_keeps_its_default() {
    // A field that is not there is not a wrong type: the defaults hold.
    let job = json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>"
    });
    let parsed = validate_job(&job).expect("a job without optional fields must be accepted");
    let rendered = match parsed {
        yampdf::contract::job_contract::Job::Render(r) => r,
        other => panic!("expected a render job, got {other:?}"),
    };
    assert_eq!(rendered.base_dir, None, "no base directory keeps the default");
    assert!(!rendered.wait_for_network, "no network wait keeps the default");
    assert_eq!(rendered.margin, None, "no margin keeps the default");
    assert_eq!(rendered.recycle_every, None, "no recycle count keeps the default");
    assert_eq!(rendered.engine_policy.as_str(), "omitted", "no engine policy preserves contextual default selection");
    assert!(rendered.styles.is_empty(), "no styles keeps the default");
}

#[test]
fn the_repeat_and_compose_fields_are_refused_too() {
    // The other operations carry fields of their own, and a wrong type is
    // refused in them too.
    let repeat = json!({
        "contractVersion": 0,
        "operation": "repeat",
        "html": "<p>x</p>",
        "repeat": {"count": "3"}
    });
    let (code, message) = refusal(&repeat);
    assert_eq!(code, "INVALID_INPUT", "the refusal must carry the stable code");
    assert!(message.contains("count"), "the refusal must name the field: {message}");

    let compose = json!({
        "contractVersion": 0,
        "operation": "compose",
        "inputs": "a.pdf",
        "sheet": ["100mm", "50mm"]
    });
    let (code, message) = refusal(&compose);
    assert_eq!(code, "INVALID_INPUT", "the refusal must carry the stable code");
    assert!(message.contains("inputs"), "the refusal must name the field: {message}");
}

#[test]
fn render_rejects_nonrepresentable_physical_dimensions_before_engine_startup() {
    let parse_overflow = format!("1{}mm", "0".repeat(309));
    let unit_overflow = format!("1{}in", "0".repeat(307));
    let underflow = format!("0.{}1mm", "0".repeat(324));
    for size in ["0mm", "00.000in", &parse_overflow, &unit_overflow, &underflow] {
        let job = json!({
            "contractVersion": 0, "operation": "render", "html": "<p>x</p>",
            "size": ["100mm", size],
        });
        let (code, message) = refusal(&job);
        assert_eq!(code, "INVALID_INPUT");
        assert!(message.contains("size"), "{message}");
        assert_eq!(execute(&job, &PlannerOptions::default()).err().unwrap().code, "INVALID_INPUT");
    }
    for length in [&parse_overflow, &unit_overflow] {
        assert_eq!(length_to_mm(length).unwrap_err().code, "INVALID_INPUT");
        let job = json!({
            "contractVersion": 0, "operation": "render", "html": "<p>x</p>", "margin": length,
        });
        assert_eq!(refusal(&job).0, "INVALID_INPUT");
    }
}

#[test]
fn render_preserves_named_and_css_sizes_and_accepts_zero_margin() {
    for (size, expected) in [
        (json!("A4"), Some([210.0, 297.0])),
        (json!("css"), None),
        (json!([" 2.54cm ", "1in"]), Some([25.4, 25.4])),
    ] {
        let job = json!({
            "contractVersion": 0, "operation": "render", "html": "<p>x</p>",
            "size": size, "margin": " 00.000pt ",
        });
        let Job::Render(mut job) = validate_job(&job).unwrap() else { panic!("expected render job") };
        assert_eq!(size_mm(&job).unwrap(), expected);
        assert_eq!(margin_mm(&job).unwrap(), Some(0.0));
        job.size = Some(json!(["0mm", "100mm"]));
        assert_eq!(size_mm(&job).unwrap_err().code, "INVALID_INPUT");
        job.size = Some(json!(["1mm", "100mm", "100mm"]));
        assert_eq!(size_mm(&job).unwrap_err().code, "INVALID_INPUT");
    }
}

#[test]
fn compose_validates_the_sheet_before_opening_source_documents() {
    let point_overflow = format!("1{}mm", "0".repeat(308));
    assert!(length_to_mm(&point_overflow).unwrap().is_finite());
    for size in ["0cm", &point_overflow] {
        let job = json!({
            "contractVersion": 0, "operation": "compose", "inputs": ["missing.pdf"],
            "sheet": [size, "100mm"], "margin": "0mm", "gap": "0pt",
        });
        let (code, message) = refusal(&job);
        assert_eq!(code, "INVALID_INPUT");
        assert!(message.contains("sheet"), "{message}");
        assert_eq!(execute(&job, &PlannerOptions::default()).err().unwrap().code, "INVALID_INPUT");
    }
    let job = json!({
        "contractVersion": 0, "operation": "compose", "inputs": ["fixture.pdf"],
        "sheet": "Letter", "margin": "0mm", "gap": "0.00in",
    });
    assert!(matches!(validate_job(&job), Ok(Job::Compose(_))));
}

#[test]
fn render_size_stays_positive_at_the_css_serialization_boundary_on_both_axes() {
    for axis in 0..2 {
        let mut size = ["100mm", "100mm"];
        size[axis] = "0.0000004999999mm";
        let mut job = json!({
            "contractVersion": 0, "operation": "render", "html": "<p>x</p>", "size": size,
        });
        assert_eq!(refusal(&job).0, "INVALID_INPUT");
        assert_eq!(execute(&job, &PlannerOptions::default()).err().unwrap().code, "INVALID_INPUT");

        size[axis] = "0.0000005000001mm";
        job["size"] = json!(size);
        let Job::Render(job) = validate_job(&job).unwrap() else { panic!("expected render job") };
        assert_eq!(size_mm(&job).unwrap().unwrap()[axis], 0.0000005000001);
    }
}

#[test]
fn direct_geometry_helpers_preserve_decimal_forms_outside_the_wire_syntax() {
    let mut render = json!({
        "contractVersion": 0, "operation": "render", "html": "<p>x</p>",
    });
    let Job::Render(mut job) = validate_job(&render).unwrap() else { panic!("expected render job") };
    for (length, expected) in [(".5mm", 0.5), ("1.mm", 1.0)] {
        assert_eq!(length_to_mm(length).unwrap(), expected);
        let size = json!([length, "100mm"]);
        job.size = Some(size.clone());
        assert_eq!(size_mm(&job).unwrap(), Some([expected, 100.0]));
        render["size"] = size.clone();
        assert_eq!(refusal(&render).0, "INVALID_INPUT");
        let compose = json!({
            "contractVersion": 0, "operation": "compose", "inputs": ["missing.pdf"], "sheet": size,
        });
        assert_eq!(refusal(&compose).0, "INVALID_INPUT");
    }
}

#[test]
fn compose_rejects_offset_point_overflow_before_worker_or_planner_document_reads() {
    for field in ["margin", "gap"] {
        let mut job = json!({
            "contractVersion": 0, "operation": "compose", "inputs": ["missing.pdf"],
            "sheet": "Letter", "margin": "0mm", "gap": "0pt",
        });
        job[field] = json!(format!("1{}mm", "0".repeat(308)));
        let (code, message) = refusal(&job);
        assert_eq!(code, "INVALID_INPUT");
        assert!(message.contains(field), "{message}");
        assert_eq!(execute(&job, &PlannerOptions::default()).err().unwrap().code, "INVALID_INPUT");

        let frame = yampdf::transport::worker_service::handle(&job.to_string(), None);
        let header_len = u32::from_be_bytes(frame[..4].try_into().unwrap()) as usize;
        let header: serde_json::Value = serde_json::from_slice(&frame[4..4 + header_len]).unwrap();
        assert_eq!(header["code"], "INVALID_INPUT");
        assert!(header["message"].as_str().unwrap().contains(field));
    }
    let job = json!({
        "contractVersion": 0, "operation": "compose", "inputs": ["missing.pdf"],
        "sheet": "A4", "gap": format!("1{}mm", "0".repeat(307)),
    });
    assert!(matches!(validate_job(&job), Ok(Job::Compose(_))));
}
