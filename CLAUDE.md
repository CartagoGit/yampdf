# Reglas para agentes de programación en este proyecto

Lee /docs/planning/PLAN.md, docs y planning antes de modificar código. Las propuestas técnicas se validan, los requisitos de producto no se cambian sin aprobación. No implementes un motor CSS ni lenguaje de templates. No introduzcas servicio/daemon obligatorio, dependencia CLI global, envío remoto de documentos o captura automática de datos. No añadas un framework específico para interpretar templates. No publiques paquetes, crees cuentas, uses secretos o cambies licencias sin autorización.

Trabaja en un sprint a la vez. Empieza por S0. Preferir un prototipo pequeño que produzca PDFs reales y resultados verificables a un monorepo lleno de stubs. No declarar soporte, rendimiento, seguridad ni pruebas superadas sin evidencia. Si no puedes ejecutar una prueba, indica por qué. Mantén ADR y registro de pruebas con versiones, OS, comandos, métricas y fallos. Toda decisión nueva debe indicar alternativas y consecuencias. No fijar APIs irreversibles antes de validar transporte, gestión de memoria, dimensiones y empaquetado.

Caché `.cache/yampdf/` ignorada desde creación; nunca añadir archivos de negocio ni credenciales al repositorio. Fixtures sintéticas. Dependencias con licencia revisada, versiones fijadas para pruebas. No ejecutar binarios descargados sin integridad/procedencia y autorización apropiadas; no desactivar sandbox para ocultar fallos. Mantén procesos bajo demanda y cleanup incluso si falla un trabajo.

## Obligaciones vinculantes del proyecto

Lee `docs/delendai/PROJECT-POLICY.md` (fuente de verdad operativa). Resumen obligatorio: `develop` es la rama principal (WIP/PRs salen de ella, worktrees + `delendai work publish`); releases solo por PR validado `develop`→`main`, tag solo en `main`, luego rehidratar `develop`; una única imagen Docker toolbox reutilizable para herramientas ausentes (máquina WSL); toda UI multi-idioma y multi-tema con tema principal de marca (`assets/branding/`, paleta `#0A1E5E #3FE0D0 #F7F0E3 #2E6FD8 #E63946`); branding canónico solo en `assets/branding/`; propuestas con slices y gates, `bun run validate` como puerta, trabajo autónomo, económico en tokens y con evidencia; commits a nombre del propietario.


<!-- delendai:begin -->

# delendai host hints (auto-generated)

See `docs/delendai/host-hints/agent-instructions.generated.md` for the live agent catalog.

A unit commits after each coherent step; do not leave its work loose until the end.

- Bootstrap §8.2 (keep the main thread cheap) is in effect. Brief subagents with the task and the one fact they cannot find; the prompt cache lasts about an hour, so a large thread awaiting long work takes a turn before then, and one conversation compacts rather than restarting.

<!-- delendai:end -->
