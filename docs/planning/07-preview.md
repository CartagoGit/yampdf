# 07 — Preview (optional, after the core)

## Goal and limits
Local document laboratory/inspector, not a universal IDE, not a framework interpreter or automatic data capturer. Do not force duplicating or translating templates. Optional `yampdf preview` command available through the package when implemented. Temporary development session (local viewer or Tauri later) that ends on close; not a production service. No heavy dependency in the base installation.

## Viable modes
1. Open existing PDF: measure real page dimensions, visualize, zoom, guides, mixed pages, basic inspection. Export exactly the bytes seen.
2. Standalone HTML/CSS: select several files explicitly, respect order and roots/imports, tab editing and save changes with confirmation, diff, detection of external modifications. Real render with the same engine/configuration as production. Dynamic data is not interpolated automatically; HTML must arrive resolved by the host.
3. Test script: the consumer registers a function or explicit command of the language that returns a PDF or writes an agreed output file. Uses the same production code with voluntary fixtures. Frameworks/DB are the consumer's responsibility; do not promise to arbitrarily execute Angular/Blade/Livewire components. The viewer does not analyze or translate 3000-line code.

Optional catalog of views and associated files explicitly defined by the user, no mandatory schema for the library. Save voluntary definitions/fixtures outside the cache if they are to be versioned. The cache is not a source store. Do not import data automatically, do not save results without permission except essential temporaries.

## SDK and projection source truth
Preview generates TypeScript, JavaScript, PHP, Python and C examples from one resolved neutral YamPdf job. Inline mode embeds its input values. The exported file set separates HTML, styles and repeat data where applicable, and its entrypoint reconstructs the same job for the selected binding or C ABI. The TypeScript/JavaScript client mode is a loopback HTTP consumer (`POST /api/render`) and must be labelled as such; YamPdf has no browser-native SDK.

Browser TS/JS projections run in the page. Server TS/JS/PHP/Python projections run only after an explicit user action, through the optional loopback preview endpoint, with bounded temporary processes and the real language binding. C is job-only. Until a server projection has run, the SDK panel cannot represent it as a newly resolved job.

The Options panel stores the image optimization policy with the document.
Choose None to keep the renderer output, Lossless to share equivalent images,
or Lossy to select a JPEG quality from 1 to 100. Quality 100 still allows
pixel changes. Preview includes the selected policy in the exact rendered job
and in the Summary after a successful publication. Older templates without
an image option open with the library default of Lossless.

The PDF operation workspace keeps the current publication visible and offers copyable local SDK examples for supported operations. The language choices follow the compiled binding descriptors. The image optimization controls follow operation availability, mode defaults and quality limits in the neutral job schema. Switching workspaces preserves the selected image policy.

## Precision
Authoritative view: the actually generated PDF, not approximate HTML. PDF.js candidate. Rulers computed from PDF boxes/rotation/scale/UserUnit; units mm/cm/pt/in. Zoom does not alter the document. 100 mm on the monitor is not required to physically measure 100 mm; the ruler and PDF geometry must correspond. Actual-size printing on suitable paper; the printer may modify scale. Internal element measurement only when reliable geometry and traceability are available, do not infer from computed CSS. Partial preview of a batch marked provisional. Regeneration with debounce/cancellation and engine version fixed during the session.

The final browser oracle checks nonblank pixels through ordinary reload, hot
reload, tab changes and template application at desktop and mobile viewports.
It also proves the three fit modes, zoom bounds, one measurement row per
physical page and byte-identical Open/Download responses. Status and progress
changes may announce work, but cannot move the header, render control or
viewer frame. Stopping the optional loopback host leaves the open page and its
draft intact; restarting that host on the same origin restores server-backed
rendering without requiring a hard reload.

## Security and scope
Editable files explicitly allowed within authorized roots, check paths and symlinks, atomic write and conflict; do not write unselected files. Arbitrary code execution only under explicit authorization: it may have the user's permissions, do not claim a universal sandbox. If a local UI server is used, bind loopback, origin/CSRF validation, bounded process groups, no remote access; stop on close. The loopback server is optional developer tooling, never a daemon required by YamPdf imports or calls. Tauri alternative only after checking distribution cost and security. Prioritize the inspector before a multi-language playground. If it does not add enough value, keep examples and an external PDF viewer.

## Local merge and exact publication

The PDF viewer accepts ordered local PDF files through its merge dialog.
Reordering and duplicating inputs update the ordered list. A successful merge
commits one PDF and its page metadata to the viewer session, while the
document editor and its generated summaries keep their own state. The browser
downloads the PDF from its acknowledged publication and reuses the same bytes
for the visible result and export.

The shared-corpus browser benchmark records request payload, stage timings,
worker graph estimates and UI heartbeat gaps. It verifies the first canvas
and compares the exported Blob with the exact bytes and SHA-256 served by the
session. Run it with `bun test apps/preview/tests/merge-performance.spec.ts --bail`.
