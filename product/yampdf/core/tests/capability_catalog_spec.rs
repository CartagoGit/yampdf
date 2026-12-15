use serde_json::Value;

use yampdf::contract::capability_registry::{capability_catalog, validate_catalog_sources};

fn job_schema() -> Value {
    serde_json::from_str(include_str!("../contract/job.schema.json")).expect("job schema")
}

#[test]
fn embedded_catalog_exactly_covers_the_core_job_contract() {
    let catalog = capability_catalog().expect("embedded capability catalog");
    let operations = catalog["operations"].as_array().expect("operation array");
    let ids = operations.iter().map(|operation| operation["id"].as_str().unwrap()).collect::<std::collections::HashSet<_>>();

    for id in ["render", "renderBatch", "repeat", "merge", "split", "inspect", "compose", "save"] {
        assert!(ids.contains(id), "missing operation {id}");
    }
    assert_eq!(catalog["contractVersion"], 0);
    assert_eq!(catalog["sourceSchema"], "job.schema.json");
}

#[test]
fn catalog_fields_are_owned_by_the_job_schema_or_explicit_transport() {
    let catalog = capability_catalog().expect("catalog");
    let schema = job_schema();
    let properties = schema["properties"].as_object().expect("schema properties");

    for operation in catalog["operations"].as_array().expect("operations") {
        if operation["source"] != "job" {
            continue;
        }
        for field in operation["requiredFields"].as_array().expect("required").iter()
            .chain(operation["optionalFields"].as_array().expect("optional"))
        {
            for name in field.as_str().unwrap().split('|') {
                assert!(properties.contains_key(name), "{} references unknown field {name}", operation["id"]);
            }
        }
    }
}

#[test]
fn a_new_schema_field_reaches_the_catalog_inputs_without_preview_state() {
    let mut catalog = capability_catalog().expect("catalog");
    let mut schema = job_schema();
    schema["properties"]["deliveryOptions"] = serde_json::json!({ "type": "object" });
    catalog["operations"][0]["optionalFields"]
        .as_array_mut()
        .expect("render optional fields")
        .push(serde_json::json!("deliveryOptions"));

    validate_catalog_sources(&catalog, &schema).expect("new field is valid");
    assert!(catalog["operations"][0]["optionalFields"]
        .as_array()
        .unwrap()
        .iter()
        .any(|field| field == "deliveryOptions"));
}

#[test]
fn dangling_and_duplicate_operations_are_refused() {
    let mut catalog = capability_catalog().expect("catalog");
    catalog["operations"][0]["id"] = serde_json::json!("not-in-core");
    let error = validate_catalog_sources(&catalog, &job_schema()).expect_err("dangling operation");
    assert!(error.message.contains("not declared"));

    let mut duplicate = capability_catalog().expect("catalog");
    let first = duplicate["operations"][0].clone();
    duplicate["operations"].as_array_mut().unwrap().push(first);
    let error = validate_catalog_sources(&duplicate, &job_schema()).expect_err("duplicate operation");
    assert!(error.message.contains("duplicate operation"));
}

#[test]
fn capability_sources_match_the_operations_declared_by_the_job_schema() {
    for source in ["unrecognized", "transport"] {
        let mut catalog = capability_catalog().expect("catalog");
        let render = catalog["operations"]
            .as_array_mut()
            .expect("operations")
            .iter_mut()
            .find(|operation| operation["id"] == "render")
            .expect("render operation");
        render["source"] = serde_json::json!(source);

        let error = validate_catalog_sources(&catalog, &job_schema())
            .expect_err("render must have the job source");
        assert!(error.message.contains("operation render"), "{error:?}");
        assert!(error.message.contains("source"), "{error:?}");
    }
}
