# YamPdf

![YamPdf · Language-Agnostic PDF Generation](assets/branding/banner.png)

**PDFs de verdad desde tu lenguaje, con CSS de verdad.** Una dependencia que importas y usas: generates, repites, concatenas y compones PDF con HTML y CSS modernos — sin servidor, sin CLI global, sin daemon y sin inventarte un lenguaje de plantillas.

> **Estado: diseño validable (pre-alfa).** Este repositorio contiene la especificación completa y el plan de sprints; el núcleo aún no está implementado. Nada de lo que sigue es soporte anunciado: la matriz objetivo se verifica en el sprint S0 antes de prometer nada. Lee [el plan](docs/planning/PLAN.md) y el [roadmap](docs/planning/ROADMAP.md).

---

## Qué es

Un solo núcleo (Rust + C ABI, propuesto) y adaptadores idiomáticos por lenguaje. Tu código anfitrión resuelve variables, condiciones y bucles con su propio motor de plantillas — YamPdf recibe HTML y CSS ya resueltos y devuelve bytes de PDF.

| Operación | Qué hace |
|---|---|
| `render` | HTML + CSS → PDF. Tamaños personalizados, formatos estándar, páginas mixtas |
| `renderBatch` / `repeat` | Lotes eficientes reutilizando el motor dentro del trabajo |
| `merge` / `split` | Concatenar y dividir PDF sin levantar un navegador |
| `compose` | Imposición (N-up) sin escala, con tolerancias dimensionales verificadas |
| `inspect` | Dimensiones y metadatos reales del documento |
| `save` | Escritura en disco con rutas explícitas |

- **CSS moderno real**: el renderizado usa un motor existente (Chromium/CDP en validación), no un subconjunto inventado. Sass/SCSS mediante preprocesadores reales.
- **Texto seleccionable y vectores** cuando el motor los preserva.
- **Sin procesos residentes**: como máximo un motor por trabajo de render, con limpieza garantizada incluso si el trabajo falla.
- **Runtime gestionado y verificable**: descarga con integridad, modo fijado/offline, nada se instala a escondidas.

## Lenguajes objetivo

**TS/JS (Node y Bun) · PHP · Python** — instalas con el gestor de tu lenguaje, importas y usas. La matriz completa (plataformas, versiones, límites) vive en [`support-matrix.json`](docs/planning/support-matrix.json) y solo se marca como soportado lo que pasa pruebas reales de instalación → importación → render → PDF → limpieza.

## Lo que NO es

Sin motor CSS propio. Sin lenguaje de templates. Sin interpretar Angular/React/Vue. Sin servidor HTTP obligatorio. Sin WYSIWYG, OCR ni firmas certificadas en v1. El detalle de exclusiones está en [01-producto](docs/planning/01-producto.md).

---

## Documentación

El orden de lectura recomendado:

| Doc | Contenido |
|---|---|
| [PLAN.md](docs/planning/PLAN.md) | Especificación: objetivo, principio rector, cómo usar el plan |
| [01-producto](docs/planning/01-producto.md) | Alcance, usuario objetivo y exclusiones de v1 |
| [02-arquitectura](docs/planning/02-arquitectura.md) | Núcleo, renderizado y ciclo de vida |
| [03-api-contrato](docs/planning/03-api-contrato.md) | Contrato y semántica pública |
| [04-integraciones](docs/planning/04-integraciones.md) | Lenguajes, distribución y compatibilidad |
| [05-runtime-seguridad](docs/planning/05-runtime-seguridad.md) | Actualizaciones, caché y seguridad |
| [06-calidad-ci](docs/planning/06-calidad-ci.md) | Pruebas, rendimiento, CI y release |
| [07-preview](docs/planning/07-preview.md) | Playground/preview opcional y sus límites |
| [08-fuentes](docs/planning/08-fuentes.md) | Documentación técnica consultada |
| [ROADMAP](docs/planning/ROADMAP.md) | Sprints S0–S9+ con puertas verificables |
| [RISK-ADR](docs/planning/RISK-ADR.md) | Decisiones, riesgos y experimentos pendientes |

## Branding

Los assets oficiales del proyecto viven **solo** en `assets/branding/` — cualquier superficie visual (README, docs, futuro playground/preview de PDFs, paquetes) los referencia desde ahí; no se duplican ni se inventan variantes.

| Archivo | Uso |
|---|---|
| [`assets/branding/banner.png`](assets/branding/banner.png) | Cabecera del README y superficies anchas |
| [`assets/branding/logo.png`](assets/branding/logo.png) | Logotipo cuadrado: docs, apps, tiendas |
| [`assets/branding/favicon.svg`](assets/branding/favicon.svg) | Favicon de cualquier superficie web (p. ej. el preview) |

Paleta principal (derivada del arte, valores de referencia para el tema por defecto de las UIs): azul marino profundo `#0A1E5E`, turquesa `#3FE0D0`, crema `#F7F0E3`, azul medio `#2E6FD8` y rojo de acento `#E63946`. Toda UI del proyecto es multi-idioma y multi-tema, con este tema de marca como principal — ver [política del proyecto](docs/delendai/PROJECT-POLICY.md).

---

## Desarrollo

El trabajo se orquesta con **delendai** y propuestas ([`docs/delendai/proposals/`](docs/delendai/proposals/)). Las reglas completas para agentes están en [AGENTS.md](AGENTS.md) y la [política del proyecto](docs/delendai/PROJECT-POLICY.md).

```bash
bun run validate   # puerta local: documentos, enlaces de marca y configuración
```

| Paso | Qué comprueba |
|---|---|
| `validate` | Docs obligatorios presentes, README enlaza el branding real, config delendai parseable, propuestas con frontmatter válido |

### Ramas y releases (obligatorio)

- **`develop` es la rama principal** de integración y la rama por defecto del repositorio. Todo el trabajo (WIP, propuestas, PRs) sale de `develop`.
- El checkout compartido solo sigue a `develop`; cada unidad de trabajo edita en su propio worktree (`delendai work enter`) y aterriza por merge certificado (`delendai work publish`).
- **Una release** se hace siempre con un **PR validado `develop` → `main`**; el **tag se genera solo en `main`** y después `develop` se rehidrata desde `main`.
- `main` nunca recibe commits directos.

### Entorno

Las herramientas que no estén en la máquina se ejecutan en **una única imagen Docker de toolbox reutilizable** (nada de veinte imágenes ni instalaciones invasivas en el host). Esta máquina de desarrollo es WSL; las pruebas empíricas se registran con OS, versiones y comandos reales.

## Licencia

Pendiente de decisión explícita del propietario del proyecto; no se asume ninguna licencia hasta que se registre aquí.