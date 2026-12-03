// YamPdf core entry (PROVISIONAL contract v0 — roadmap S1, workspace-only).
// Functional API first (docs/planning/01-product.md): import and call.
// The planner is the provisional neutral layer; the Rust core + C ABI remains
// the S1+ candidate (ADR-005 P) and will implement the same contract.
import { Planner, type PlannerOptions } from './planner/planner.service.ts';
import type { RenderJob, BatchJob, RepeatJob } from './contract/index.ts';

export * from './contract/index.ts';
export { Planner } from './planner/planner.service.ts';
export { inspect, merge, split, type InspectResult } from './pdf/backend.service.ts';

/** Render one resolved HTML document to PDF bytes. */
export async function render(job: Omit<RenderJob, 'contractVersion' | 'operation'>, opts?: PlannerOptions): Promise<Buffer> {
	return new Planner(opts).execute({ ...job, contractVersion: 0, operation: 'render' });
}

/** Render independent documents and concatenate in order (mixed sizes kept). */
export async function renderBatch(job: Omit<BatchJob, 'contractVersion' | 'operation'>, opts?: PlannerOptions): Promise<Buffer> {
	return new Planner(opts).execute({ ...job, contractVersion: 0, operation: 'renderBatch' });
}

/** Repeat: identical source count times (render once + qpdf duplicate) or a
 * host callback per data item (runs in the caller's runtime, never in the engine). */
export async function repeat(job: Omit<RepeatJob, 'contractVersion' | 'operation'>, opts?: PlannerOptions): Promise<Buffer> {
	return new Planner(opts).execute({ ...job, contractVersion: 0, operation: 'repeat' });
}

export { compose, type ComposeOptions, type ComposeResult } from './pdf/compose.service.ts';
export { save, type SaveOptions } from './io/save.service.ts';
