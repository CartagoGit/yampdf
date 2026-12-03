# YamPdf — initial engineering specification

**Status:** design proposal v0.1, December 2, 2026. Contains no implementation or benchmark results. Proposed decisions must be validated in sprint 0; the product scope records what was agreed in the conversation.

## Goal
An importable dependency to generate, repeat, concatenate and compose PDF with modern CSS, with no mandatory server or CLI, no resident processes and no invented template language. A single core and idiomatic adapters per language; downloadable native distribution in addition to the usual registries.

## Reading order for the agent

1. `docs/planning/01-producto.md`: scope and exclusions.
2. `docs/planning/02-arquitectura.md`: core, rendering and lifecycle.
3. `docs/planning/03-api-contrato.md`: contract and public semantics.
4. `docs/planning/04-integraciones.md`: languages, distribution and compatibility.
5. `docs/planning/05-runtime-seguridad.md`: updates, cache and security.
6. `docs/planning/06-calidad-ci.md`: testing, performance, CI and release.
7. `docs/planning/07-preview.md`: optional tool and limits.
8. `docs/planning/ROADMAP.md`: sprints and exit criteria.
9. `docs/planning/RISK-ADR.md`: decisions and pending experiments.
10. `docs/planning/support-matrix.json`: target matrix, not announced support.
11. `docs/planning/08-fuentes.md`: technical documentation consulted.
12. `AGENTS.md` and `PROMPT-AGENTE.md`: rules and start of work.

## How to use it
Unpack into a new repository or copy these files to its root. Hand `docs/planning/PROMPT-AGENTE.md` to the coding agent; ask for Sprint 0 first, not the whole implementation. Keep the real state of tests and decisions in the repository. Before publishing, check name availability, licenses and requirements of each registry.

## Guiding principle
Do not sell as implemented what is only designed. Do not expand the support matrix before validating the full path installation → import → render → PDF → process cleanup.
