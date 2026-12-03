# Reglas para agentes de programación en este proyecto

Lee /docs/planning/PLAN.md, docs y planning antes de modificar código. Las propuestas técnicas se validan, los requisitos de producto no se cambian sin aprobación. No implementes un motor CSS ni lenguaje de templates. No introduzcas servicio/daemon obligatorio, dependencia CLI global, envío remoto de documentos o captura automática de datos. No añadas un framework específico para interpretar templates. No publiques paquetes, crees cuentas, uses secretos o cambies licencias sin autorización.

Trabaja en un sprint a la vez. Empieza por S0. Preferir un prototipo pequeño que produzca PDFs reales y resultados verificables a un monorepo lleno de stubs. No declarar soporte, rendimiento, seguridad ni pruebas superadas sin evidencia. Si no puedes ejecutar una prueba, indica por qué. Mantén ADR y registro de pruebas con versiones, OS, comandos, métricas y fallos. Toda decisión nueva debe indicar alternativas y consecuencias. No fijar APIs irreversibles antes de validar transporte, gestión de memoria, dimensiones y empaquetado.

Caché `.cache/yampdf/` ignorada desde creación; nunca añadir archivos de negocio ni credenciales al repositorio. Fixtures sintéticas. Dependencias con licencia revisada, versiones fijadas para pruebas. No ejecutar binarios descargados sin integridad/procedencia y autorización apropiadas; no desactivar sandbox para ocultar fallos. Mantén procesos bajo demanda y cleanup incluso si falla un trabajo.

## Obligaciones vinculantes del proyecto (leer docs/delendai/PROJECT-POLICY.md)

La política completa vive en `docs/delendai/PROJECT-POLICY.md`; resume y obliga:

1. **Ramas**: `develop` es la rama principal y por defecto; el checkout compartido solo la sigue. Todo WIP/PR sale de `develop`, se trabaja en worktrees (`delendai work enter`) y se aterriza solo con `delendai work publish` tras el gate. Nunca commits directos a `develop` ni a `main`.
2. **Releases**: siempre PR validado `develop` → `main`; el tag se genera solo en `main`; después `develop` se rehidrata desde `main`. Este mecanismo es permanente.
3. **Entorno**: la máquina es WSL. Herramientas ausentes del host van a UNA imagen Docker toolbox reutilizable y acumulativa (`docker/toolbox/`), nunca veinte imágenes ni instalaciones invasivas.
4. **UX/UI**: toda superficie visual es multi-idioma (es/en mínimo) y multi-tema; el tema principal usa la paleta de marca (`assets/branding/`: `#0A1E5E`, `#3FE0D0`, `#F7F0E3`, `#2E6FD8`, `#E63946`). Los únicos assets de marca son `assets/branding/banner.png`, `logo.png` y `favicon.svg`; se referencian, no se duplican.
5. **Método**: propuestas delendai con slices atómicos y aceptación verificable; trabajo autónomo sin preguntar salvo decisiones irreversibles; economía de tokens (delegar investigación a subagentes, hilo principal para orquestar); clean code, SOLID, reutilizar antes que duplicar; commits frecuentes a nombre del propietario (git ya configurado como Cartago).
6. **Gate**: `bun run validate` es la puerta local; nada aterriza sin certificar; nada se declara tested/soportado sin evidencia registrada.


<!-- delendai:begin -->

# delendai host hints (auto-generated)

See `docs/delendai/host-hints/agent-instructions.generated.md` for the live agent catalog.

A unit commits after each coherent step; do not leave its work loose until the end.

- Bootstrap §7 (repo-level rules) is in effect.

<!-- delendai:end -->
