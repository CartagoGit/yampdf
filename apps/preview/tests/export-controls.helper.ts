/** Run against the same export toolbar in the CLI and the static studio. */
export const inspectExportControls = `(async () => {
  document.getElementById("editorTabSummary").click();
  const language = document.getElementById("summaryLanguage");
  const mode = document.getElementById("summaryMode");
  const trigger = field => field.closest(".dd").querySelector(".dd-btn");
  const deadline = performance.now() + 5000;
  while (language.disabled || !language.options.length || !trigger(language).offsetWidth) {
    if (performance.now() > deadline) throw Error("Export controls did not initialize");
    await new Promise(requestAnimationFrame);
  }
  const fieldLabel = field => field.closest(".field").querySelector(".field-label").getBoundingClientRect();
  const failures = [];
  const options = [...language.options].filter(option => option.value && !option.disabled);
  if (!options.length) throw Error("Missing export languages");
  for (const option of options) {
    language.value = option.value;
    language.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise(requestAnimationFrame);
    const icon = trigger(language).querySelector('img[data-icon-kind="language"]');
    if (!icon) throw Error("Missing export artwork for " + option.value);
    await icon.decode();
    const tile = icon.getBoundingClientRect();
    const left = trigger(language).getBoundingClientRect();
    const right = trigger(mode).getBoundingClientRect();
    const download = document.getElementById("downloadSummaryProject").getBoundingClientRect();
    const adjacent = right.left >= left.right;
    const inset = Math.min(tile.top - left.top, left.bottom - tile.bottom, tile.left - left.left);
    const labelOffset = fieldLabel(mode).top - fieldLabel(language).top;
    if (Math.abs(left.height - right.height) > .5 || (adjacent && (Math.abs(left.top - right.top) > .5 || Math.abs(labelOffset) > .5))
      || (adjacent && Math.abs(left.width - right.width) > .5)
      || (download.width && (Math.abs(download.height - right.height) > .5 || Math.abs(download.top - right.top) > .5))
      || Math.abs(tile.width - 28) > .1 || Math.abs(tile.height - 28) > .1 || inset < 2 || inset > 6 || tile.right > left.right
      || Math.abs(tile.top + tile.height / 2 - left.top - left.height / 2) > .5) {
      failures.push({ value: option.value, language: left.height, mode: right.height, inset, labelOffset, download: download.height, tile: tile.height });
    }
  }
  return failures;
})()`;
