# SDK gallery release 0.77.0

The [native SDK execution checks](sdk-operations-2026-12-31.md) cover 116 programs, including 27 additional examples. Compare the [previous gallery](sdk-gallery-0.76.0.md) with the following additions.

| SDK | Additional examples to reproduce |
| --- | --- |
| C, C++, Ruby and Rust | Shipping label, three copies, a two-document batch and composition on A4 |
| Ruby and Rust | Merge in memory, merge files, inspect dimensions, arrange pages and save atomically |
| Rust | Split the repeated document into pages 1–2 and page 3 |

On the SDK page, select an operation first, then choose a language and example. Download the input files shown in Setup into the working directory. Run the displayed code there. For Rust, save the source in `src/main.rs` and run Cargo from the project root. Compare the page count, text and page order against the displayed result. Generated PDFs may differ in creation metadata.

The release plan based on `eed6f4b8e1a39338131ac4d88a609ea3f537a8bc` had no blockers. Preparing twice produced byte-identical tracked changes. The compatibility check covered 14 components with contract, protocol and ABI v0. No language package is scheduled for a registry upload in this release.
