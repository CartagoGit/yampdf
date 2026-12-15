# Fuentes técnicas consultadas

Documentación pública consultada para el diseño, 2 de diciembre de 2026. Las referencias apoyan capacidades o restricciones concretas; no prueban que YamPdf funcione. Revisar versiones y licencias durante los spikes.

- Chromium Headless: https://developer.chrome.com/docs/automation-and-testing/headless/ — headless y shell independiente.
- CDP Page: https://chromedevtools.github.io/devtools-protocol/tot/Page/#method-printToPDF — tamaños, opciones y stream PDF. Usar protocolo compatible con binario fijado, no asumir que TOT coincide.
- Chrome for Testing: https://github.com/GoogleChromeLabs/chrome-for-testing — distribución y endpoints; comprobar plataformas reales.
- Chromium Security FAQ: https://chromium.googlesource.com/chromium/src/+/main/docs/security/faq.md — contenido confiable para Chrome for Testing/headless-shell, falta de autoactualización.
- CSS impresión: https://developer.chrome.com/blog/print-margins — cajas de margen y evolución de soporte.
- Sass Embedded: https://github.com/sass/sass/blob/main/spec/embedded-protocol.md — compilador y host.
- qpdf: https://github.com/qpdf/qpdf y https://qpdf.readthedocs.io/en/stable/cli.html — transformaciones estructurales, overlays, licencia y límites.
- Composer scripts: https://getcomposer.org/doc/articles/scripts.md — scripts de raíz, no scripts de dependencias.
- Node-API: https://nodejs.org/api/n-api.html — ABI estable con condiciones; https://bun.com/docs/runtime/nodejs-compat — validar Bun por separado.
- Python stable ABI: https://docs.python.org/3/c-api/stable.html — abi3/limited API y restricciones.
- GitHub Actions runners: https://docs.github.com/en/actions/how-tos/write-workflows/choose-where-workflows-run/choose-the-runner-for-a-job ; https://docs.github.com/en/actions/reference/limits ; https://docs.github.com/en/billing/concepts/product-billing/github-actions — matriz, runners, costes.
- TUF: https://theupdateframework.io/docs/security/ y https://theupdateframework.github.io/specification/latest/ — metadatos firmados, rollback, freeze y límites.
- MDN print: https://developer.mozilla.org/en-US/docs/Web/API/Window/print — no retorna bytes PDF.
- MDN unidades CSS: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/length — unidades absolutas de impresión.
- Gotenberg: https://gotenberg.dev/docs/chromium/convert-html — referencia de conversión Chromium existente; evaluar diferencial.
