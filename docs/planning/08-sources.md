# Technical sources consulted

Public documentation consulted for the design, December 2, 2026. The references support specific capabilities or restrictions; they do not prove that YamPdf works. Review versions and licenses during the spikes.

- Chromium Headless: https://developer.chrome.com/docs/automation-and-testing/headless/ — headless and standalone shell.
- CDP Page: https://chromedevtools.github.io/devtools-protocol/tot/Page/#method-printToPDF — sizes, options and PDF stream. Use a protocol compatible with the pinned binary, do not assume TOT matches.
- Chrome for Testing: https://github.com/GoogleChromeLabs/chrome-for-testing — distribution and endpoints; check real platforms.
- Chromium Security FAQ: https://chromium.googlesource.com/chromium/src/+/main/docs/security/faq.md — trusted content for Chrome for Testing/headless-shell, lack of auto-update.
- CSS printing: https://developer.chrome.com/blog/print-margins — margin boxes and support evolution.
- Sass Embedded: https://github.com/sass/sass/blob/main/spec/embedded-protocol.md — compiler and host.
- qpdf: https://github.com/qpdf/qpdf and https://qpdf.readthedocs.io/en/stable/cli.html — structural transformations, overlays, license and limits.
- Composer scripts: https://getcomposer.org/doc/articles/scripts.md — root scripts, not dependency scripts.
- Node-API: https://nodejs.org/api/n-api.html — stable ABI with conditions; https://bun.com/docs/runtime/nodejs-compat — validate Bun separately.
- Python stable ABI: https://docs.python.org/3/c-api/stable.html — abi3/limited API and restrictions.
- GitHub Actions runners: https://docs.github.com/en/actions/how-tos/write-workflows/choose-where-workflows-run/choose-the-runner-for-a-job ; https://docs.github.com/en/actions/reference/limits ; https://docs.github.com/en/billing/concepts/product-billing/github-actions — matrix, runners, costs.
- TUF: https://theupdateframework.io/docs/security/ and https://theupdateframework.github.io/specification/latest/ — signed metadata, rollback, freeze and limits.
- MDN print: https://developer.mozilla.org/en-US/docs/Web/API/Window/print — does not return PDF bytes.
- MDN CSS units: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/length — absolute print units.
- Gotenberg: https://gotenberg.dev/docs/chromium/convert-html — reference of an existing Chromium conversion; evaluate the differentiator.
