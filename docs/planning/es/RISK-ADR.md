# Registro de riesgos y decisiones (ADR inicial)

Estados: A = acuerdo de producto; P = propuesta de arquitectura a validar; E = excluido de v1. No confundir con implementación.

| ID | Estado | Decisión |
|---|---|---|
| ADR-001 | A | Dependencia importable, sin CLI/servidor obligatorio ni daemon |
| ADR-002 | A | Funciones públicas, clases opcionales; un núcleo |
| ADR-003 | A | Sin motor CSS propio ni sintaxis de interpolación propia/obligatoria |
| ADR-004 | P | Rust + CDP + backend PDF; validar binario real, no fijar librerías prematuramente |
| ADR-005 | P | Worker privado inicialmente; C ABI como frontera universal; FFI según pruebas |
| ADR-006 | A | Lotes, tamaños físicos y composición; no escalar/rasterizar silenciosamente |
| ADR-007 | P | Actualizaciones de motor verificadas, TTL, pinned/offline, core no auto-reemplazado |
| ADR-008 | A | Caché ignorada; sin capturas automáticas de datos |
| ADR-009 | P | TS/JS, PHP, Python primero; matriz pequeña, expansión por demanda |
| ADR-010 | E | Preview integral antes de núcleo, intérpretes de frameworks, soporte universal navegador |
| ADR-011 | P | MVP contenido de confianza; seguridad de contenido hostil es gate separado |

| Riesgo | Impacto | Acción y señal de parada |
|---|---|---|
| Startup Chromium | Alto | Medir cold/warm instalado y lote; no prometer ms sin evidencia |
| CSS de impresión incompleto | Alto | Fixtures reales, publicar capacidades y limitaciones, no inventar CSS |
| Seguridad Chrome for Testing | Crítico | Restricción contenido confiable, sandbox y patches; no habilitar HTML hostil sin backend validado |
| Dependencias sistema (libc, fuentes, librerías) | Alto | Test máquina limpia, mensajes accionables, targets explícitos |
| Actualizador comprometido | Crítico | TUF/firmas, version lock, expiración, revocación, CI seguro |
| Cambios visuales por actualización | Alto | pin, regresión visual, versión por trabajo; reproducibilidad no byte-identidad |
| PHP FFI/proc_open deshabilitado | Alto | No ocultar restricción; adapter alternativo cuando disponible |
| CI/SDK multiplicativo | Alto | Matriz declarativa, pruebas por cambios, maintainers, releases limitadas |
| PDF malicioso/firmado/formularios | Alto | Límites y sandbox; documentar pérdida de propiedades o rechazar |
| Precisión física y códigos de barras | Alto | Cajas reales, no escala, medición independiente; tolerancia impresora aparte |
| Licencias/registro/nombre | Alto | Verificación previa a redistribución/publicación; no asumir permisos |
| Mercado ya cubierto | Medio/alto | Comparar con Chromium directo, Gotenberg/Playwright y librerías existentes, medir conveniencia |
| Scope creep Preview | Alto | Fase posterior; probar utilidad; no interpretar frameworks |
| Datos sensibles en caché/diagnósticos | Alto | Sin persistencia por defecto, permisos, quotas, no logs de documentos |

## Preguntas que S0 debe cerrar con evidencia
- ¿Qué distribución de Chromium funciona bajo demanda, con sandbox, licencias y dependencias aceptables en targets iniciales?
- ¿Cuánto tarda y consume una etiqueta, 100, 1000; cuánto añade worker vs FFI respecto a Chromium directo?
- ¿Qué backend PDF conserva páginas y recursos con tamaños mixtos, y cómo implementar composición?
- ¿Qué formato de paquetes locales permite instalar y utilizar en Node/Bun, PHP y Python sin scripts privilegiados ni toolchain?
- ¿Cuál es la tolerancia dimensional real de la ruta elegida? ¿Qué propiedades CSS de impresión fallan?
- ¿Qué seguridad/actualización y distribución se pueden mantener con los recursos disponibles?

Registrar resultados en nuevos ADR numerados con alternativas, fuentes, comandos, entorno, evidencia, decisión y consecuencias. Si no hay evidencia, marcar pendiente; no convertir suposiciones en requisitos de soporte.
