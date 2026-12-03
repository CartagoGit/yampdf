# Política obligatoria del proyecto YamPdf

Fuente de verdad operativa para **todos** los agentes. Complementa (no sustituye) los requisitos de producto de `docs/planning/` y las reglas de `AGENTS.md`. Si un documento contradice esta política en lo relativo a ramas, releases, entorno o UX, esta política gana; los requisitos de producto solo cambian con aprobación del propietario.

## 1. Ramas y flujo de integración (SIEMPRE)

- **`develop` es la rama principal** de trabajo e integración, y la rama por defecto del repositorio en GitHub.
- El checkout compartido **solo sigue a `develop`** por fast-forward. Nadie commitea, cambia, rebasea ni resetea el checkout compartido.
- Todo trabajo empieza con `delendai work enter --proposal=<id> --slice=<slice> --agent=<modelo>` y se edita/commitea **en el worktree que imprime**, pasándolo como `checkout` a las tools de delendai.
- Los WIP y PRs **salen siempre de `develop`** (las refs `wip/…` se crean desde su cabeza).
- El trabajo aterriza en `develop` **solo** con `delendai work publish` (merge certificado por el gate local). Nunca merge/push manual a `develop`.
- La unidad termina en `publish` o `retire`; commits frecuentes por paso coherente, nunca trabajo suelto al final.

## 2. Releases (SIEMPRE, sin excepciones)

1. Cuando `develop` está listo para una release, se abre un **PR `develop` → `main`**.
2. El PR debe pasar **todas las validaciones** (gate local + CI cuando exista) antes de mergearse.
3. El merge a `main` se hace por ese PR; **`main` nunca recibe commits directos**.
4. El **tag de versión se genera únicamente en `main`**, sobre el commit del merge del PR.
5. Tras el tag, **`develop` se rehidrata desde `main`** (merge de `main` en `develop` vía el flujo delendai, o fast-forward si es posible) para que ambas ramas compartan historia.
6. Ninguna publicación de paquetes, registros o binarios sin autorización explícita del propietario (regla heredada de AGENTS.md).

## 3. Entorno de ejecución: una sola imagen Docker

- Esta máquina de desarrollo es **WSL (Linux)**. Las pruebas empíricas se ejecutan y registran aquí (OS, versiones, comandos, métricas, fallos).
- Cualquier herramienta/librería que no esté en el host se añade a **una única imagen Docker de toolbox del proyecto** (`docker/toolbox/Dockerfile`, se crea en el sprint que la necesite — S0), **reutilizable y acumulativa**: una imagen con todo, nunca veinte imágenes especializadas ni instalaciones invasivas en el host.
- La imagen se versiona en el repo, se construye con dependencias fijadas y licencias revisadas, y se documenta en el registro de pruebas.
- Excepción: el toolchain ya presente y estándar del repo (bun/node, git, gh) se usa del host.

## 4. UX/UI de toda superficie visual

Todo lo visual del proyecto (docs web, playground/preview de PDFs de `docs/planning/07-preview.md`, futuras apps) cumple:

- **Multi-idioma (i18n)** desde el diseño: nada de cadenas hardcodeadas; español e inglés como mínimo, arquitectura preparada para más.
- **Multi-tema**: sistema de temas con tokens; el **tema principal usa la paleta de marca** derivada de `assets/branding/`: azul marino `#0A1E5E`, turquesa `#3FE0D0`, crema `#F7F0E3`, azul medio `#2E6FD8`, acento rojo `#E63946`. Debe existir al menos un tema claro y uno oscuro además del de marca.
- Buen UX/UI: accesible (contraste, foco, teclado), responsive, estados de carga/error explícitos.
- **Branding canonical**: `assets/branding/banner.png`, `assets/branding/logo.png`, `assets/branding/favicon.svg` son los únicos assets de marca; se referencian, no se copian ni se generan variantes sin aprobación.

## 5. Forma de trabajar de los agentes

- **Fuente de verdad**: `docs/planning/PLAN.md` + roadmap para producto; `docs/delendai/proposals/` para el trabajo; esta política para el cómo. Una propuesta por unidad de trabajo relevante, con slices atómicos, gates y aceptación verificable.
- **Autonomía**: el propietario ha pedido trabajo autónomo sin preguntas salvo decisiones irreversibles de producto/licencia/publicación.
- **Economía de tokens**: leer primero los índices y resúmenes; delegar investigación multi-archivo a subagentes; mantener el hilo principal para orquestación (`auto_work` → plan → delegate); un solo Docker toolbox evita re-instalaciones; commits por paso coherente.
- **Evidencia**: nada se declara soportado, rápido, seguro o tested sin prueba ejecutada y registrada. Si una prueba no puede ejecutarse, se dice por qué.
- **Clean code**: SOLID donde aporte, reutilizar antes que duplicar, nombres y estructura homogéneos con el proyecto, sin stubs masivos: prototipos pequeños que produzcan PDFs reales.
- **Identidad**: commits y pushes a nombre del propietario (`Cartago <cartago.relaxingcup@gmail.com>`, ya configurado en git). `DELENDAI_AGENT_ID` con el id real del modelo en cada sesión.
- **Prohibiciones heredadas** (AGENTS.md): sin motor CSS propio, sin lenguaje de templates, sin daemon obligatorio, sin CLI global, sin envío remoto de documentos, sin publicar/crear cuentas/usar secretos/cambiar licencias sin autorización, `.cache/` ignorado, fixtures sintéticas.

## 6. Gates de validación

- Gate local declarado en `package.json` → `bun run validate` (hoy: etapa de documentos; crecerá con typecheck/test reales conforme llegue código de producto).
- `delendai work publish` ejecuta el gate sobre el merge candidato; nada aterriza sin certificar.
- Los PRs de release a `main` deben pasar el mismo gate y el CI del repo cuando exista.