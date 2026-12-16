# 06 — Calidad, rendimiento y CI/CD

## Pruebas compartidas
Fixtures declarativas versionadas y ejecutables por cada SDK; oráculo independiente del core para inspeccionar PDF (por ejemplo herramienta PDF separada). Comparar páginas, cajas, texto extraíble, fuentes, enlaces, geometría y render visual a DPI fijo. Fijar fuentes, motor, locale, zona horaria, recursos y configuración. No comparar hashes PDF como única prueba: timestamps/IDs pueden variar. Baselines visuales por motor/plataforma cuando proceda, con tolerancias calibradas y revisión humana; no actualizar snapshots automáticamente para ocultar regresiones.

Casos mínimos: CSS Grid/Flexbox/nesting/variables/calc/gradientes/pseudo/SVG; @page/márgenes/saltos/tablas/cabeceras; 100×50 mm, A4 y tamaños mezclados; fuentes locales y texto Unicode; etiquetas condicionales generadas por callback; múltiples estilos con imports y rutas; 1, 100, 1000 etiquetas; repeat idéntico sin browser; merge/split/compose sin raster y sin escala silenciosa; PDFs dañados; errores de permisos; fallos de motor y cleanup; dos trabajos simultáneos; caché y update inválido; recursos de red bloqueados; instalación sin toolchain en máquina limpia.

Dimensión objetivo: error de página <=0.2 mm (provisional; medir cuantización de motor, ajustar/documentar solo con evidencia), sin escalado implícito. Verificar cajas y contenido; impresora física puede escalar y tiene tolerancias/márgenes propios, no prometer exactitud mecánica. Medición de elementos solo si existe geometría real validada en PDF o trazas de layout; no deducir de DOM de pantalla como garantía.

## Benchmark gate
Máquina de referencia descrita (CPU, RAM, OS, motor, fuente, fixtures, fecha); p50/p95 y RSS pico del árbol completo, CPU, bytes PDF, tiempo de startup, compilación, render, composición y cleanup; registrar primera descarga aparte. Al menos 20 iteraciones para operaciones pequeñas y muestra razonable declarada para lotes grandes; sin red. Comparar con Chromium directo (mismos parámetros) y baseline de procesador PDF. Hipótesis iniciales, no garantías: PDF simple 0.3–2 s con motor ya instalado y arranque por trabajo; 100 etiquetas <=5 s y 1000 <=30 s en hardware de referencia a definir, memoria acotada; verificar si alcanzables. Si no se alcanza, perfilar, revisar arquitectura o declarar objetivos realistas. No sacrificar sandbox o precisión para obtener cifras. Ningún benchmark validado todavía.

## CI por cambios
- PR: format/lint, unit tests y contratos del core en Linux; si cambia ABI/runtime, smoke de JS/PHP/Python y plataformas principales. Cambios de wrapper, sus tests y smoke core. Documentación: links/schema. Regresión visual reducida. Un job agregador siempre ejecutado para branch protection, incluso si se omiten jobs por cambios. Cancelar PR obsoletos. No secrets para forks.
- Main: compilar artefactos de targets activos, integración, regresión visual ampliada, instalación limpia.
- Nightly/programado: matriz de runtimes/targets declarados, pruebas pesadas, escaneo de seguridad y benchmarks comparables. No todas las combinaciones cartesianas si no se declaran soportadas; para soporte explícito definir cobertura mínima por combinación y documentar excepciones.
- Release: build reproducible cuando sea viable, SBOM, firma, prueba de paquetes finales, validación de todos los targets anunciados, revisión licencias, publicación autorizada y smoke post-publicación. Fallo bloquea target/release, no ocultar fallo.
- Engine update: validar candidato separado de core; probar versión nueva con cores soportados y rollback; aprobación/metadatos firmados.

Runners nativos para Windows/macOS/Linux; Docker pequeño para Linux distro/libc y packaging cuando se necesite. Reutilizar artefactos y caché por toolchain/lockfile/target, no caché no confiable como fuente de binarios firmados. GitHub limita una matriz a 256 jobs; evitar explosión por runtime+OS+arch+motor. Repos público usa runners estándar gratuitos según condiciones actuales, pero almacenamiento, runners grandes, artefactos y mantenimiento pueden costar. No prometer coste cero.

## Definition of Done
Código, pruebas reales, documentación y errores; aceptación del sprint demostrada; no dependencias de servicio manual; comprobar proceso cerrado; registrar limitaciones y resultados fallidos; reproducibilidad de comandos; ningún nombre publicado ni credencial incorporada sin aprobación. Un target sin evidencia permanece experimental. No declarar un test pasado sin ejecutarlo.
