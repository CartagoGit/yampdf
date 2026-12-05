//! The contract's `margin` is applied — the render honours what the job says.
//!
//! `margin` was validated by the contract and then thrown away: `RenderJob`
//! had no `margin` field and the render set the four print margins to zero,
//! so a caller that asked for a 20mm margin got a document with no margin.
//! For a library whose value is physical precision, that is the worst kind
//! of defect: a silent one.
//!
//! cargo test --release --test render_margin_spec -- --test-threads=1
use yampdf::contract::job_contract::{margin_mm, validate_job, Job};
use yampdf::errors_constant::INVALID_INPUT;

/// The margin reaches the render options: it is stored on the job and
/// converted with the same rules as the size.
#[test]
fn the_margin_is_stored_and_converted() {
    let job = validate_job(&serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>",
        "size": "A4",
        "margin": "20mm",
    }))
    .expect("the job is valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    assert_eq!(margin_mm(&job).unwrap(), Some(20.0));

    // Without a margin there is no margin: the default is unchanged.
    let job = validate_job(&serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>",
        "size": "A4",
    }))
    .expect("the job is valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    assert_eq!(margin_mm(&job).unwrap(), None);
}

/// The margin is converted with the SAME rules as the size, so the forms a
/// caller may write all mean the same thing: "20mm" and "2cm" are the same
/// margin.
#[test]
fn the_margin_is_converted_with_the_size_rules() {
    for (written, expected) in [("20mm", 20.0), ("2cm", 20.0), ("10pt", 25.4 / 72.0 * 10.0)] {
        let job = validate_job(&serde_json::json!({
            "contractVersion": 0,
            "operation": "render",
            "html": "<p>x</p>",
            "size": "A4",
            "margin": written,
        }))
        .expect("the job is valid");
        let Job::Render(job) = job else { panic!("expected a render job") };
        let got = margin_mm(&job).unwrap().expect("the margin is present");
        assert!(
            (got - expected).abs() < 0.001,
            "the margin {written:?} must mean {expected}mm, got {got}"
        );
    }
}

/// A margin that does not fit the page is refused with a stable diagnostic:
/// Chromium would otherwise silently produce a document whose content does
/// not fit.
#[test]
fn a_margin_that_does_not_fit_the_page_is_refused() {
    let job = validate_job(&serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>",
        "size": "A4",
        "margin": "200mm",
    }))
    .expect("the job itself is valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    let e = match yampdf::render_service::render_options(&job) {
        Ok(_) => panic!("a margin that does not fit the page must be refused"),
        Err(e) => e,
    };
    assert_eq!(e.code, INVALID_INPUT);
    assert!(
        e.message.contains("does not fit"),
        "the error must name the cause: {}",
        e.message
    );
}

/// The render options carry the margin in millimetres, so the renderer
/// applies the declared value rather than a hard-coded zero.
#[test]
fn the_render_options_carry_the_margin() {
    let job = validate_job(&serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>",
        "size": ["100mm", "50mm"],
        "margin": "5mm",
    }))
    .expect("the job is valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    let opts = yampdf::render_service::render_options(&job).expect("the options are valid");
    assert_eq!(opts.margin_mm, Some(5.0));
    assert_eq!(opts.size_mm, Some([100.0, 50.0]));
}
