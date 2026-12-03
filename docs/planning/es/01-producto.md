# 01 — Producto y alcance

## Requisitos confirmados
- Nombre: YamPdf. API funcional primero; clases opcionales para construir trabajos complejos, sin métodos estáticos obligatorios.
- Instalar mediante el gestor del lenguaje; importar y usar. No exigir CLI global, Rust, Node, Chromium o un servicio gestionado manualmente por el consumidor.
- Núcleo reutilizable desde múltiples lenguajes. No duplicar el motor por SDK.
- HTML y CSS estándar, sin catálogo artificial de propiedades. Usar un motor existente que implemente CSS moderno; Sass/SCSS y posteriormente Less u otros mediante preprocesadores reales. CSS no soportado por el motor no se vuelve mágicamente compatible.
- HTML y estilos inline o archivos, múltiples hojas ordenadas, rutas de recursos explícitas. El código anfitrión resuelve variables, condiciones, iteraciones y templates. No inventar sintaxis ni obligar a Jinja/Liquid/Twig.
- Tamaños personalizados, márgenes, formatos estándar, páginas mixtas, texto seleccionable y vectores cuando el motor los preserve.
- Render, renderBatch, repeat, merge, split, compose (imposición), inspect, save. Posibilidad de ampliar a rotate, extract, watermark y compress tras estabilizar el contrato.
- Sin proceso residente por defecto; un motor como máximo por trabajo de renderizado ordinario, reutilizable dentro del lote. Operaciones PDF puras no requieren motor HTML.
- Gestión de motores autónoma, verificable, con modo fijo/offline y sin instalar dependencias del sistema a escondidas.
- Distribución en registros oficiales y archivos TAR/ZIP (fuentes, SDK nativo, slim y full donde sean viables).
- Caché de proyecto `.cache/yampdf/` excluida de Git. No guardar datos de negocio por defecto. Preview opcional y tardío.

## Primera versión publicable (propuesta)
Rust core + C ABI; TS/JS (Node y Bun), PHP, Python; CSS/SCSS; render HTML, lotes, repetir, merge, split, compose, tamaños mixtos, inspección dimensional; descarga/selección segura del runtime y empaquetado offline. Priorizar Linux x64; macOS ARM64 y Windows x64 como siguientes plataformas verificadas. No afirmar soporte de las tres hasta que pasen pruebas finales de instalación. Rust y C son interfaces del propio núcleo/SDK; publicar crates.io solo tras verificar distribución y políticas.

## Fuera de alcance de v1
Motor HTML/CSS propio, lenguaje de templates, interpretación de Angular/React/Vue/Livewire, descubrimiento de componentes, acceso a bases de datos, capturas automáticas, servidor HTTP obligatorio, editor visual WYSIWYG, firmas, PDF/A/X/UA certificados, edición arbitraria de contenido, OCR, móvil y edge. El navegador web normal puede imprimir HTML, pero no recuperar los bytes del PDF de impresión nativo; no prometer equivalencia con el backend nativo. WASM para operaciones PDF puras es una investigación separada.

## Usuario objetivo y valor
Desarrolladores que producen documentos a partir de sus propios datos, especialmente etiquetas, facturas, albaranes y catálogos. El diferencial debe demostrarse frente a llamar a Chromium directamente: instalación sencilla, lotes eficientes, tamaños exactos, operaciones PDF integradas y una API coherente. No afirmar superioridad sin pruebas comparativas.
