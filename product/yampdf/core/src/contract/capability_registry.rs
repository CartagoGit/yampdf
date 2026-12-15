use std::collections::HashSet;

use serde_json::Value;

use crate::contract::errors_constant::{YamPdfError, IO_ERROR};

const REGISTRY_JSON: &str = include_str!("../../contract/capability.registry.json");
const JOB_SCHEMA_JSON: &str = include_str!("../../contract/job.schema.json");

pub fn capability_catalog() -> Result<Value, YamPdfError> {
    let mut catalog: Value = serde_json::from_str(REGISTRY_JSON).map_err(|error| {
        YamPdfError::new(IO_ERROR, "capabilities", format!("embedded capability registry is invalid: {error}"))
    })?;
    let schema: Value = serde_json::from_str(JOB_SCHEMA_JSON).map_err(|error| {
        YamPdfError::new(IO_ERROR, "capabilities", format!("embedded job schema is invalid: {error}"))
    })?;
    validate_catalog_sources(&catalog, &schema)?;
    if let Some(operations) = catalog.get_mut("operations").and_then(Value::as_array_mut) {
        for operation in operations {
            if operation.get("id").and_then(Value::as_str) == Some("verifySignatures") {
                operation["available"] = Value::Bool(cfg!(feature = "pdf-signatures"));
            }
        }
    }
    Ok(catalog)
}

pub fn validate_catalog_sources(catalog: &Value, schema: &Value) -> Result<(), YamPdfError> {
    let operations = catalog
        .get("operations")
        .and_then(Value::as_array)
        .ok_or_else(|| YamPdfError::new(IO_ERROR, "capabilities", "operations must be an array"))?;
    let schema_operations = schema
        .pointer("/properties/operation/enum")
        .and_then(Value::as_array)
        .ok_or_else(|| YamPdfError::new(IO_ERROR, "capabilities", "job schema has no operation enum"))?;
    let schema_fields = schema
        .pointer("/properties")
        .and_then(Value::as_object)
        .ok_or_else(|| YamPdfError::new(IO_ERROR, "capabilities", "job schema has no properties"))?;
    let contract_version = catalog
        .get("contractVersion")
        .and_then(Value::as_u64)
        .ok_or_else(|| YamPdfError::new(IO_ERROR, "capabilities", "catalog contractVersion must be an integer"))?;
    if contract_version != crate::contract::job_contract::CONTRACT_VERSION as u64 {
        return Err(YamPdfError::new(IO_ERROR, "capabilities", "catalog contractVersion does not match the core contract"));
    }

    let mut schema_ids = HashSet::new();
    for operation in schema_operations {
        let id = operation
            .as_str()
            .ok_or_else(|| YamPdfError::new(IO_ERROR, "capabilities", "job schema operation id must be a string"))?;
        schema_ids.insert(id);
    }

    let mut catalog_ids = HashSet::new();
    for operation in operations {
        let id = operation
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(|| YamPdfError::new(IO_ERROR, "capabilities", "operation id must be a string"))?;
        if !catalog_ids.insert(id) {
            return Err(YamPdfError::new(IO_ERROR, "capabilities", format!("duplicate operation: {id}")));
        }
        let source = if schema_ids.contains(id) {
            "job"
        } else if id == "save" {
            "transport"
        } else {
            return Err(YamPdfError::new(
                IO_ERROR,
                "capabilities",
                format!("catalog operation {id} is not declared by the core contract"),
            ));
        };
        if operation.get("source").and_then(Value::as_str) != Some(source) {
            return Err(YamPdfError::new(
                IO_ERROR,
                "capabilities",
                format!("operation {id} has invalid source: expected {source}"),
            ));
        }
        for key in ["group", "title", "description", "resultKind", "bindingExport"] {
            if operation.get(key).and_then(Value::as_str).is_none_or(str::is_empty) {
                return Err(YamPdfError::new(IO_ERROR, "capabilities", format!("operation {id} has invalid {key}")));
            }
        }
        for field_name in ["requiredFields", "optionalFields"] {
            let fields = operation
                .get(field_name)
                .and_then(Value::as_array)
                .ok_or_else(|| YamPdfError::new(IO_ERROR, "capabilities", format!("operation {id} has invalid {field_name}")))?;
            for field in fields {
                let field = field.as_str().unwrap_or_default();
                if field.is_empty() {
                    return Err(YamPdfError::new(IO_ERROR, "capabilities", format!("operation {id} has an empty field")));
                }
                if source == "job" && !field.contains('|') && !schema_fields.contains_key(field) {
                    return Err(YamPdfError::new(IO_ERROR, "capabilities", format!("operation {id} references unknown job field {field}")));
                }
                if field.contains('|') {
                    for alternative in field.split('|') {
                        if !schema_fields.contains_key(alternative) {
                            return Err(YamPdfError::new(IO_ERROR, "capabilities", format!("operation {id} references unknown job field {alternative}")));
                        }
                    }
                }
            }
        }
        if operation.get("examples").and_then(Value::as_array).is_none_or(Vec::is_empty) {
            return Err(YamPdfError::new(IO_ERROR, "capabilities", format!("operation {id} has no examples")));
        }
    }

    for id in &schema_ids {
        if !catalog_ids.contains(*id) {
            return Err(YamPdfError::new(IO_ERROR, "capabilities", format!("job operation {id} is missing from the catalog")));
        }
    }
    Ok(())
}
