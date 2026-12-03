# Reglas para agentes de programación en este proyecto

Lee /docs/planning/PLAN.md, docs y planning antes de modificar código. Las propuestas técnicas se validan, los requisitos de producto no se cambian sin aprobación. No implementes un motor CSS ni lenguaje de templates. No introduzcas servicio/daemon obligatorio, dependencia CLI global, envío remoto de documentos o captura automática de datos. No añadas un framework específico para interpretar templates. No publiques paquetes, crees cuentas, uses secretos o cambies licencias sin autorización.

Trabaja en un sprint a la vez. Empieza por S0. Preferir un prototipo pequeño que produzca PDFs reales y resultados verificables a un monorepo lleno de stubs. No declarar soporte, rendimiento, seguridad ni pruebas superadas sin evidencia. Si no puedes ejecutar una prueba, indica por qué. Mantén ADR y registro de pruebas con versiones, OS, comandos, métricas y fallos. Toda decisión nueva debe indicar alternativas y consecuencias. No fijar APIs irreversibles antes de validar transporte, gestión de memoria, dimensiones y empaquetado.

Caché `.cache/yampdf/` ignorada desde creación; nunca añadir archivos de negocio ni credenciales al repositorio. Fixtures sintéticas. Dependencias con licencia revisada, versiones fijadas para pruebas. No ejecutar binarios descargados sin integridad/procedencia y autorización apropiadas; no desactivar sandbox para ocultar fallos. Mantén procesos bajo demanda y cleanup incluso si falla un trabajo.

## Obligaciones vinculantes del proyecto

Fuente de verdad operativa: `docs/delendai/PROJECT-POLICY.md` (léela antes de trabajar). Resumen obligatorio:

- `develop` es la rama principal y por defecto; el checkout compartido solo la sigue; WIP/PRs salen de `develop`; trabajo en worktrees (`delendai work enter`) y aterrizaje solo por `delendai work publish` con gate. Prohibido commitear directo a `develop` o `main`.
- Releases SIEMPRE por PR validado `develop` → `main`; tag solo en `main`; después rehidratar `develop` desde `main`.
- Máquina WSL: herramientas ausentes del host van a UNA imagen Docker toolbox reutilizable (`docker/toolbox/`), nunca múltiples imágenes ni instalaciones invasivas.
- Toda superficie visual: multi-idioma (es/en mínimo) y multi-tema; tema principal con la paleta de marca `#0A1E5E #3FE0D0 #F7F0E3 #2E6FD8 #E63946`. Branding canónico único en `assets/branding/` (banner.png, logo.png, favicon.svg); referenciar, no duplicar.
- Propuestas delendai con slices atómicos y aceptación verificable; `bun run validate` es la puerta local; trabajo autónomo sin preguntar (salvo decisiones irreversibles de producto/licencia/publicación); economía de tokens: delegar investigación a subagentes y mantener el hilo principal para orquestar; clean code y evidencia empírica registrada; commits y pushes a nombre del propietario (git configurado como Cartago).

<!-- delendai:begin -->

# delendai host hints (auto-generated)

See `docs/delendai/host-hints/agent-instructions.generated.md` for the live agent catalog.

A unit commits after each coherent step; do not leave its work loose until the end.

- Bootstrap §8.1 (Copilot close-marker contract) is in effect. Save a fact, rule or feedback about this project in `/memories/repo/`, never in the user scope `/memories/`, which every workspace reads; the user scope holds only what is true of the person in every project.

<!-- delendai:end -->
