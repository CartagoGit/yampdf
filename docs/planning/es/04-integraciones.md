# 04 — Integraciones y publicación

## Elegir un SDK

En [Instalar YamPdf](../../../README.md#install-yampdf) encontrarás el directorio generado con enlaces al registro y a la guía de cada paquete verificado. Por ejemplo, para Java puedes consultar Maven Central y para Ruby puedes instalar la gema desde RubyGems. La guía de cada lenguaje describe las operaciones disponibles.

Antes de elegir una versión del entorno de ejecución, consulta la [matriz de compatibilidad](../../../docs/planning/support-matrix.json). Distingue los requisitos mínimos de las combinaciones probadas. Una instalación con Java no acredita todos los lenguajes de la JVM y una prueba en Linux solo cubre la plataforma comprobada.

## Compromisos de mantenimiento

- **Nivel 1** para TypeScript/JavaScript, PHP, Python y Rust, incluidos la cabecera de la ABI de C y el paquete nativo. Requiere pruebas de contrato, instalación y ensayo de publicación.
- **Nivel 2** para el soporte progresivo de C/C++, Go, Java y .NET. Cada plataforma necesita responsable y pruebas de contrato e instalación.
- **Nivel 3** para integraciones comunitarias basadas en el contrato y los ejemplos públicos.

El SDK de Ruby publicado dispone de pruebas de instalación propias. Publicarlo no asigna automáticamente un nivel de mantenimiento. Cada cambio de nivel requiere pruebas de instalación, importación, generación, inspección del PDF y limpieza.

## Cómo funcionan las integraciones

Compilamos el núcleo de Rust una vez por combinación de sistema operativo, arquitectura y biblioteca de C. Cada adaptador puede usar el proceso nativo o llamar a la ABI de C. El proceso intercambia solicitudes y resultados por la entrada y salida estándar, se inicia bajo demanda y no abre puertos. La aplicación resuelve las plantillas y entrega el HTML y los estilos finales.

La guía de cada SDK debe explicar la instalación, la primera descarga, cómo verificarla y cómo reutilizar la caché sin conexión. El motor y el visor se prueban por separado de las operaciones PDF que funcionan sin navegador.

## Publicación y soporte

La [configuración de distribución](../../../releases/distribution.json) define los publicadores, archivos y canales candidatos. Un canal candidato puede existir antes de que haya un paquete público. El [registro de versiones](../../../releases/state.json) identifica la versión de cada componente. Para instalar un SDK, utiliza la versión de su paquete.

En cada entrega se prueban los archivos exactos del paquete, se publican mediante el flujo autorizado y se instalan desde el registro en un entorno limpio. Se registra el entorno de ejecución, se verifica un PDF real y se comprueba la limpieza. Si falla un canal, hay que comprobar su recibo antes de reintentar. Las solicitudes de cambio no deben recibir credenciales de firma.

## Posibles integraciones futuras

Cada opción necesita responsable, pruebas de contrato, límites de recursos, gestión de errores y cancelación, además de una prueba de instalación y un ensayo de publicación.

| Ecosistema | Canal candidato | Enfoque para evaluar |
|---|---|---|
| Dart | pub.dev | dart:ffi, escritorio primero |
| Swift/Obj-C | SwiftPM, CocoaPods si demanda | C ABI, macOS primero, iOS no prometido |
| Elixir/Erlang | Hex | worker/Port o NIF con scheduler seguro |
| Lua | LuaRocks | C module / FFI según runtime |
| Julia | General/JLL | ccall y distribución binaria |
| R | CRAN | .Call, revisar restricciones de descargas durante tests/ejecución |
| Perl | CPAN | FFI |
| Haskell | Hackage | FFI |
| OCaml | opam | Adaptadores de C o ctypes |
