import { readLocalPdf } from '../../../preview/src/browser/local-pdf-file.service.ts';
type PdfViewer = typeof import("../../../preview/src/client/pdfview.ui.ts");

function mountReader(root: HTMLElement): void {
  const dialog = root.querySelector("dialog")!;
  const open = root.querySelector<HTMLButtonElement>("[data-reader-open]")!;
  const file = dialog.querySelector<HTMLInputElement>('input[type="file"]')!;
  const controls = dialog.querySelector<HTMLElement>(".reader__controls")!;
  const page = controls.querySelector("input")!;
  const total = controls.querySelector<HTMLElement>("[data-reader-total]")!;
  const previous = controls.querySelector<HTMLButtonElement>("[data-reader-previous]")!;
  const next = controls.querySelector<HTMLButtonElement>("[data-reader-next]")!;
  const status = dialog.querySelector<HTMLElement>('[role="status"]')!;
  const sheet = dialog.querySelector<HTMLElement>(".reader__sheet")!;
  const assets = root.dataset.readerAssets!;
  let viewer: PdfViewer | undefined;
  let active: AbortController | undefined;
  let documentState: { bytes: ArrayBuffer; digest: string; pages: number } | undefined;
  let current = 1;
  const report = dialog.querySelector<HTMLOutputElement>("[data-reader-inspection]");
  let cancelInspection: (() => void) | undefined;

  function inspect(source: File, pages: number): void {
    if (!report) return;
    const unavailable = () => { report.value = "Rust · " + report.dataset.unavailable; };
    try {
      const worker = new Worker(assets + "inspect.worker.js");
      const finish = (count?: number) => {
        if (cancelInspection !== cancel) return;
        cancel();
        if (!count || !Number.isSafeInteger(count) || count < 1) return unavailable();
        const comparison = count === pages ? "" : " / PDF.js · " + pages;
        report.value = report.dataset.label + " · Rust (WebAssembly) · " + count + comparison;
      };
      const timer = window.setTimeout(() => finish(), 10_000);
      const cancel = () => {
        window.clearTimeout(timer);
        worker.terminate();
        cancelInspection = undefined;
      };
      cancelInspection = cancel;
      worker.onmessage = event => finish(event.data);
      worker.onerror = worker.onmessageerror = () => finish();
      worker.postMessage(source);
    } catch {
      cancelInspection?.();
      unavailable();
    }
  }

  function reset(): void {
    active?.abort();
    cancelInspection?.();
    if (report) report.value = "";
    documentState = undefined;
    sheet.replaceChildren();
    controls.hidden = true;
    status.textContent = "";
    sheet.removeAttribute("aria-busy");
    void viewer?.destroyPdfRenderCache();
  }

  async function showPage(number: number, source?: File): Promise<void> {
    if (source) reset();
    active?.abort();
    active = new AbortController();
    const { signal } = active;
    sheet.setAttribute("aria-busy", "true");
    status.textContent = status.dataset.loading!;
    try {
      if (source) {
        const [module, bytes] = await Promise.all([import(assets + "pdfview.ui.js") as Promise<PdfViewer>, readLocalPdf(source)]);
        if (signal.aborted) return;
        viewer = module;
        const digest = await viewer.pdfBytesSha256(bytes, signal);
        const pages = await viewer.cachedPageCount(bytes, digest, signal);
        if (signal.aborted) return;
        documentState = { bytes, digest, pages };
        inspect(source, pages);
      }
      if (!documentState || !viewer) return;
      const { pages, bytes, digest } = documentState;
      current = Math.max(1, Math.min(pages, Math.trunc(number) || 1));
      page.max = total.textContent = String(pages);
      page.value = String(current);
      previous.disabled = current === 1;
      next.disabled = current === pages;
      controls.hidden = false;
      const width = Math.max(1, sheet.clientWidth);
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const [render] = await viewer.renderPdfPageWindow(bytes, [current], {
        signal, knownPdfSha256: digest, maxWidthPx: width * ratio,
        rasterBudget: viewer.adaptivePdfRasterBudget({
          viewportWidthCssPx: width, viewportHeightCssPx: window.innerHeight,
          devicePixelRatio: ratio, interaction: "idle",
        }),
      });
      if (signal.aborted || !render) return;
      sheet.replaceChildren(render.canvas);
      status.textContent = "";
    } catch {
      if (signal.aborted) return;
      reset();
      status.textContent = status.dataset.error!;
    } finally {
      if (active.signal === signal) sheet.removeAttribute("aria-busy");
    }
  }

  open.hidden = false;
  open.addEventListener("click", () => dialog.showModal());
  dialog.addEventListener("close", () => {
    file.value = "";
    reset();
  });
  file.addEventListener("change", () => {
    const source = file.files?.[0];
    if (source) void showPage(1, source);
  });
  previous.addEventListener("click", () => void showPage(current - 1));
  next.addEventListener("click", () => void showPage(current + 1));
  page.addEventListener("change", () => void showPage(page.valueAsNumber || current));
}

document.querySelectorAll<HTMLElement>("[data-reader-assets]").forEach(mountReader);
