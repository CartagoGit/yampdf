# YamPdf — especificación inicial de ingeniería

**Estado:** propuesta de diseño v0.1, 2 de diciembre de 2026. No contiene una implementación ni resultados de benchmarks. Las decisiones propuestas deben validarse en el sprint 0; el alcance de producto recoge lo acordado en la conversación.

## Objetivo
Una dependencia importable para generar, repetir, concatenar y componer PDF con CSS moderno, sin servidor ni CLI obligatorios, sin procesos residentes y sin inventar un lenguaje de plantillas. Un solo núcleo y adaptadores idiomáticos por lenguaje; distribución nativa descargable además de los registros habituales.

## Orden de lectura para el agente

1. `docs/01-producto.md`: alcance y exclusiones.
2. `docs/02-arquitectura.md`: núcleo, renderizado y ciclo de vida.
3. `docs/03-api-contrato.md`: contrato y semántica pública.
4. `docs/04-integraciones.md`: lenguajes, distribución y compatibilidad.
5. `docs/05-runtime-seguridad.md`: actualizaciones, caché y seguridad.
6. `docs/06-calidad-ci.md`: pruebas, rendimiento, CI y release.
7. `docs/07-preview.md`: herramienta opcional y límites.
8. `planning/ROADMAP.md`: sprints y criterios de salida.
9. `planning/RIESGOS-ADR.md`: decisiones y experimentos pendientes.
10. `planning/support-matrix.json`: matriz objetivo, no soporte anunciado.
11. `docs/08-fuentes.md`: documentación técnica consultada.
12. `AGENTS.md` y `PROMPT-AGENTE.md`: reglas e inicio del trabajo.

## Cómo utilizarlo
Descomprimir en un repositorio nuevo o copiar estos archivos a su raíz. Entregar /docs/planning/`PROMPT-AGENTE.md` al agente de programación; pedir primero Sprint 0, no toda la implementación. Mantener el estado real de pruebas y decisiones en el repositorio. Antes de publicar, comprobar disponibilidad de nombres, licencias y requisitos de cada registro.

## Principio rector
No vender como implementado lo que solo está diseñado. No ampliar la matriz de soporte antes de validar el camino completo instalación → importación → render → PDF → limpieza de procesos.
