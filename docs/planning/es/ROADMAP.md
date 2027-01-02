# Roadmap — sprints, dependencias y puertas de salida

Estimaciones de planificación para una persona a tiempo completo con asistencia IA, no mediciones ni promesas. Cada sprint 1–2 semanas salvo indicación. Tiempo se revisa tras S0; las tareas pueden agruparse o partirse. No ejecutar todos los sprints a la vez. Aceptación y pruebas primero.

| Sprint | Trabajo | Puerta de salida verificable |
|---|---|---|
| S0 (1–2 sem) | Spike Chromium/CDP, qpdf/alternativa, Sass, worker vs FFI, licencias, seguridad, benchmarks, paquetes de prueba | PDF real Grid/SCSS de 100×50 mm, lote y merge; importación de prueba TS/PHP/Python sin servicio; dimensiones medidas; tiempos y RSS; cleanup; ADR go/no-go |
| S1 (2 sem) | Core y planner mínimos, contrato y errores, tamaño y render CSS, recursos aislados | Render reproducible, inputs inválidos, CSS moderno, fonts y cleanup; API neutral versionada provisional |
| S2 (2 sem) | Sass, múltiples estilos, imports, fuentes/assets, unidades/paginación | Fixtures pasan, rutas de origen correctas y diagnósticos; sin interpretar CSS manualmente |
| S3 (2 sem) | PDF backend, merge/split/inspect, repeat y batch | Páginas mixtas, orden correcto, 100/1000 etiquetas medidas, operaciones PDF puras sin iniciar browser |
| S4 (2 sem) | Compose/imposición, geometría, sin escala, recursos/optimización | Tamaño y posición dentro tolerancia; overflow explícito; vectores/texto conservados en fixtures |
| S5 (2 sem) | Bindings funcionales TS/JS, PHP, Python; ABI/worker; clases opcionales mínimas si necesarias | Pruebas desde paquetes locales reales y fixtures comunes; callbacks anfitrión; sin CLI manual |
| S6 (2 sem) | Empaquetado Linux x64, macOS ARM64, Windows x64 según disponibilidad; SDK TAR, slim/full | Instalación limpia y offline preparada; compatibilidad en runners nativos; licencia e inventario; fallos honestos |
| S7 (2 sem) | Runtime updater seguro, caché, políticas pinned/offline/auto, tests negativos | Descarga corrupta, firma inválida, locks, revocación, interrupción y activación verificadas |
| S8 (2 sem) | Hardening y CI/release, regresión visual, benchmarks, docs y release candidate | Paquetes finales instalados desde staging, auditoría de superficie, resultados publicados; publicación solo con permiso |
| S9+ | Preview inspector y editor, script runner opcional; luego nuevos lenguajes según demanda | PDF real, medidas, guardar archivos explícitos; cada nuevo SDK supera contrato, instalación y mantenimiento |

S0 no es una demo cosmética: comparar Chromium directo, motor candidato y backend PDF. Si el coste de arranque impide el objetivo, evaluar batch, optimización de recursos y alternativas antes de fijar Rust/FFI como justificación de velocidad. Si no se puede distribuir con seguridad, limitar plataformas/contenido o cambiar motor. Si FFI PHP no es viable, worker privado incluido; si ambos bloqueados, documentar incompatibilidad.

## Hitos orientativos acumulados
- 1–2 semanas: evidencia inicial o decisión de parar/reformular.
- 4–8 semanas: alpha de motor y operaciones básicas en una plataforma, según resultados.
- 3–5 meses: beta de tres ecosistemas con lotes y empaquetado limitado.
- 4–6 meses: primera versión estable acotada si pasa seguridad/QA/release; puede ampliarse si fallan gates.
- 6–12 meses o más: inspector/playground y expansión de plataformas/adaptadores; 20+ ecosistemas mantenidos es un programa continuado, no una tarea finita de un sprint.

No se ha presupuestado certificación PDF/A/X/UA, soporte HTML hostil ni móvil. No usar estimaciones anteriores de latencia/plazos como mediciones. Priorizar casos reales de etiquetas, facturas y albaranes antes que número de SDK.

## De alfa a beta

- Documentar y estabilizar la API pública y el contrato neutro. Ejecutar casos compartidos en cada SDK, CLI y entorno de Preview compatible, incluidos cancelación, tiempos de espera, aprovisionamiento y limpieza de recursos.
- Validar instalaciones normales desde cada registro en la matriz declarada de entornos, sistemas operativos y arquitecturas. Verificar la procedencia de los artefactos, su reutilización sin conexión y las guías de instalación publicadas.
- Fijar y medir presupuestos para la generación de PDF en frío y en caliente, memoria, trabajos grandes y capacidad de respuesta del Preview. Comprobar la fidelidad, el texto buscable y la accesibilidad con documentos representativos y publicar comparativas reproducibles.
- Resolver los defectos que bloqueen la release y revisar de forma independiente la evidencia de la candidata beta.

## De beta a producción

- Resolver problemas críticos de corrección y seguridad. Verificar límites de recursos, operaciones interrumpidas, cargas prolongadas y regresiones multiplataforma en la release certificada.
- Revisar de forma independiente la procedencia de los paquetes, la integridad de binarios, las dependencias, las licencias y el proceso de publicación. Ensayar el despliegue gradual y la recuperación con los canales de distribución reales.
- Documentar el contrato estable de compatibilidad, las migraciones, las plataformas admitidas y la verificación de seguridad. Certificar los artefactos, las instalaciones, la documentación y las apps antes de publicar 1.0.0.

## Inicio de cada sprint
Leer ADR y restricciones, listar cambios/criterios, implementar mínimo vertical, ejecutar pruebas y registrar resultados con comandos y entorno, riesgos, cambios de alcance y siguiente puerta. No marcar completado por código generado o tests mock sin prueba real correspondiente.
