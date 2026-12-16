# 02 — Arquitectura y ciclo de vida

## Diagrama lógico

```text
Aplicación (TS / PHP / Python / otros)
  -> API funcional + constructor opcional
  -> normalización de tipos, rutas, callbacks y recursos en el SDK
  -> contrato versionado de trabajo
  -> C ABI o transporte privado de proceso
  -> Rust core / planner
       -> compilador de estilos bajo demanda
       -> renderizador HTML bajo demanda
       -> procesador PDF bajo demanda
  -> resultado binario / diagnósticos / fichero explícito
  -> cierre y limpieza
```

La C ABI y el transporte privado son dos fronteras posibles, no dos motores. Probar primero un proceso privado distribuido con el paquete: reduce fricción en PHP y aísla fallos nativos. No exponerlo como CLI obligatoria. Medir su sobrecarga frente a FFI y elegir por entorno; ofrecer C ABI para integradores. Un proceso privado no es un servidor ni un servicio residente. Si la ejecución de procesos y FFI están prohibidas, no hay garantía de soporte.

## Backend HTML
Candidato inicial: Chromium mediante CDP, `Page.printToPDF` con tamaño CSS preferido y fondos habilitados, lectura por stream si está disponible. Evaluar Chrome Headless Shell para contenido confiable y una distribución Chromium mantenida/compatible para otros escenarios; no seleccionar un binario definitivo sin verificar licencia, sandbox, parches, plataformas y huella. Google limita Chrome for Testing y headless-shell a contenido confiable. No prometer uso con HTML hostil. No compilar Blink/Skia propios ni Chromium en cada PR. Adaptador interno `Renderer` con capacidades, versión, initialize/render/close; no exponer detalles CDP en la API pública.

Ciclo: resolver versión y plataforma una vez; iniciar browser con perfil temporal aislado; preparar recursos; cargar contenido en un origen aislado; emular medio print; esperar fuentes e imágenes con plazo; imprimir; comprobar dimensiones/páginas; cerrar árbol de procesos incluso ante fallo, timeout o cancelación. JS desactivado o restringido por defecto; modo de ejecución explícito. No usar `--no-sandbox` como solución predeterminada. Validar orígenes, límites y acceso a archivos (ver 05).

## Estilos
CSS intacto al motor, salvo envoltorio/documento mínimo explícito. SCSS/Sass mediante Dart Sass (protocolo embedded o binario privado). Less/Stylus/otros vía plugins de compilación con contrato entrada, base de rutas, dependencias, CSS y diagnósticos; su distribución es posterior y puede requerir runtime propio. Procesar hojas respetando orden y origen; soportar imports, fuentes y url relativas con política de recursos. No interpretar CSS nosotros mismos. Cachear compilación solo si la clave incluye contenido, dependencias, versión y opciones. No compartir resultados privados entre usuarios.

## Backend PDF
Candidato qpdf (biblioteca C++ Apache-2.0) para operaciones estructurales. Comparar con alternativas Rust como lopdf tras pruebas de corrección, mantenimiento, licencia, memoria y robustez. Para compose: reutilizar páginas como objetos gráficos PDF, transformaciones, recorte, recursos, coordenadas y rotación; verificar que links/formularios/etiquetas se preservan o advertir qué se pierde. No suponer que qpdf resuelve por sí solo la imposición. No rasterizar por defecto. Invalidación de firmas cuando se modifica un PDF: documentar y advertir. PDF cifrado o corrupto: error definido si no es compatible.

## Planner de lotes
- RenderBatch: lista ordenada de documentos independientes, un runtime por trabajo, reutilizar compilación y recursos autorizados; limitar páginas/contextos concurrentes y memoria.
- Repeat de PDF idéntico: duplicar páginas/referencias sin Chromium, cuando sea seguro.
- Repeat con datos: callback del anfitrión genera HTML por ítem; agrupar tamaños/estilos compatibles; no fusionar HTML de forma que cambien CSS, contadores o aislamiento. Optimizar renderización conjunta solo si las pruebas demuestran equivalencia.
- Merge, split, inspect y compose de PDF existente: no arrancar browser ni compilador Sass.
- No escalar etiquetas por defecto. Compose rechaza piezas que no caben; rotación y escala son opciones explícitas. Páginas mixtas conservan cajas de origen al concatenar.
- Límite de concurrencia por proceso y pruebas de solicitudes simultáneas; no crear un browser por cada etiqueta. No prometer memoria cero ni streaming end-to-end hasta medirlo.

## Organización de repositorio propuesta
```text
crates/{core,protocol,renderer,pdf,styles,runtime,ffi,worker}/
bindings/{js,php,python}/
include/yampdf.h
schemas/
fixtures/{contracts,visual,pdf,security}/
tests/{integration,performance,packaging}/
examples/{typescript,php,python}/
preview/                     # fase posterior
scripts/{build,release,ci}/
.github/workflows/
docs/{adr,...}/
```
Evitar crear crates vacíos por diseño anticipado: empezar con módulos y extraer cuando haya fronteras reales. Cargo workspace cuando existan varios crates. No duplicar lógica funcional en bindings.
