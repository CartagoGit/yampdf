# 04 — Integraciones y publicación

## Estrategia
Un repositorio y una versión de contrato. Compilar core/worker/FFI por target OS/arquitectura/libc, no por lenguaje. Los adaptadores pueden exigir compilación adicional para sus ABI. El coste real no es solo CPU: empaquetado, soporte, compatibilidad de runtimes, seguridad y políticas de registros. Agnóstico significa contrato interoperable, no soporte certificado de todo.

| Ecosistema | Distribución prevista | Adaptador candidato / notas |
|---|---|---|
| JS/TS | npm; Bun, pnpm, Yarn consumen npm | ESM/CJS si se valida, worker privado inicialmente; Node-API opcional, comprobar Bun por separado |
| PHP | Packagist/Composer | wrapper puro con proc_open seguro o FFI optativa; no depender de scripts de dependencias ni extensión PHP propia |
| Python | PyPI | wheel por plataforma con worker, o PyO3/maturin abi3 si aporta valor; verificar instalación sin compilador |
| Rust | crates.io | API directa; separar dependencias nativas y distribución de runtimes |
| C / C++ | TAR/ZIP y posteriormente Conan/vcpkg | header C ABI, biblioteca, ejemplo CMake y ownership documentado |
| C#/F#/VB.NET | NuGet | P/Invoke, native runtime assets por RID |
| Java/Kotlin/Scala | Maven Central | JVM FFM o JNI; validar versiones JDK y carga nativa |
| Go | Go Modules | worker o cgo; comprobar cross-compilation |
| Ruby | RubyGems | FFI o gems por plataforma |
| Dart | pub.dev | dart:ffi; escritorio primero |
| Swift/Obj-C | SwiftPM; CocoaPods si demanda | C ABI, macOS primero, iOS no prometido |
| Elixir/Erlang | Hex | worker/Port o NIF con scheduler seguro |
| Lua | LuaRocks | C module / FFI según runtime |
| Julia | General/JLL | ccall y distribución binaria |
| R | CRAN | .Call; revisar restricciones de descargas durante tests/ejecución |
| Perl | CPAN | FFI |
| Haskell | Hackage | FFI |
| OCaml | opam | C stubs / ctypes |

Las filas posteriores a JS/PHP/Python/Rust/C son guía de expansión, no implementaciones comprometidas. Para cada nuevo lenguaje exigir maintainer, pruebas de contrato, instalación, recursos, límites, error/cancelación y release dry-run. No anunciar plataforma solo porque compila.

## Empaquetado
Paquetes ligeros incluyen wrapper, selector de plataforma y, si políticas/tamaño lo permiten, core nativo. Componentes pesados se descargan con política configurada o se proporcionan en paquete full. Sin scripts postinstall obligatorios, especialmente Composer. No usar downloads no verificadas; no exigir compilador al instalar en targets oficialmente soportados. Disponibilidad offline tras aprovisionamiento o full; error claro si el motor no existe. No descargar nada al importar. Permitir ruta de motor explícita aprobada, no ejecutar cualquier binario encontrado en PATH.

Distribución independiente `yampdf-{target}-{version}.{tar.gz,zip}`: lib, include, worker privado opcional, CLI de desarrollo opcional, ejemplos, licencia, licencias terceros, SBOM, checksums y firma/metadatos. Slim sin runtime HTML; full con runtime permitido por licencia, fuentes redistribuibles y dependencias declaradas. Source TAR separado. Paquetes y nombres son propuestas: comprobar disponibilidad y permisos, firmas y límites de cada registro. No afirmar que Chrome for Testing se puede redistribuir sin revisar licencia aplicable y términos.

## Plataformas
Primer spike Linux x64 glibc. Añadir macOS ARM64, Windows x64 y Linux ARM64 con binarios reales verificados. Linux musl/Alpine, macOS x64 y Windows ARM64 son posteriores. Docker Linux no prueba Windows/macOS. Distinguir soporte del núcleo PDF del soporte de Chromium y del visor. Hosting compartido, serverless, móvil, web y edge requieren capacidades específicas. Navegador normal: print DOM o WASM PDF limitado, no exportación universal de HTML a PDF binario.

## Automatización y versionado
SemVer del core y wrappers; ABI/protocolo y motor tienen versiones independientes. Manifest de compatibilidad declara qué core soporta qué motores y plataformas. Construir artefactos una vez por target, reutilizarlos en paquetes, firmar y publicar mismos hashes probados. Release en fases: staging, smoke de paquete final, aprobación, publicar, verificar instalación desde registro, reconciliar fallos parciales (no fingir rollback de versiones inmutables). Credenciales/identidad de publicación por registro, OIDC cuando se admita; PR sin secretos. No publicar nada automáticamente mientras se desarrolla el prototipo.
