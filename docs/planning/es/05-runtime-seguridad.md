# 05 — Runtime, caché, privacidad y actualizaciones

## Política de motores
La especificación CSS no es ejecutable. El motor implementa las capacidades reales. La actualización debe seleccionar la última versión compatible y validada, nunca descargar y ejecutar la última versión arbitraria sin control. Versiones del core/wrapper no se auto-reemplazan a espaldas del gestor de dependencias.

Modos: `auto` (propuesta por defecto, última aprobada, comprobación al iniciar render si venció TTL); `latest-compatible` estricto (comprobar antes del trabajo, descargar y validar si procede); `pinned` (versión exacta + lock y recursos fijados); `offline` (sin consultas/descargas). Configuración explícita, respetar políticas corporativas y proxies. TTL propuesto 24h, configurable; no hacer llamada de red en cada etiqueta. Timeout corto para metadatos. Un trabajo fija su versión al inicio. Sin procesos de actualización residentes. Primera descarga puede ser lenta y no forma parte del benchmark caliente. Permitir preaprovisionar vía función de librería o herramienta opcional.

Implementación por fases: primero versión fija verificada; luego manifiesto de compatibilidad y updater basado en TUF o biblioteca auditada. CI valida candidato upstream (PDF visual, tamaños, seguridad, instalación) y publica metadata firmada con hashes, tamaños, plataforma, versión y expiración. Locks interproceso, descarga a temporal, tamaño limitado, verificación previa a extracción/ejecución, defensa contra traversal/symlinks, activación atómica; conservar versión anterior válida para recuperación según política de seguridad, no volver a una versión revocada. Si manifiesto caducado o firma incorrecta, no instalar; política documentada para usar runtime local previamente verificado y no revocado o fallar. No falsear 'última versión' cuando offline. Test de descarga interrumpida, concurrente, firma incorrecta y versión incompatible. No afirmar que pasar tests equivale a seguridad demostrada.

## Caché
```
.cache/yampdf/
  .gitignore
  styles/   # solo si se habilita caché persistente
  assets/   # opt-in y con límites
  tmp/      # permisos privados, limpieza al finalizar
  preview/  # temporales de desarrollo
  logs/     # redactados, opt-in
```
Crear `.gitignore` interno con `*` y `!.gitignore` al crear la caché; recomendar o aplicar con permiso `/.cache/yampdf/` en el root. No modificar configuración de Git silenciosamente. Detectar archivos ya rastreados y avisar (ignore no los elimina). Si no hay proyecto/escritura, usar temporal privado del sistema o ruta configurada y limpiar. Datos/HTML/PDF del usuario no se persisten automáticamente; cuando un motor necesita temporales, borrado best effort, no garantía contra crash/forense. Cuotas, TTL, locks, limpieza de huérfanos y no borrar trabajos activos. Runtimes grandes en caché de usuario separada de caché del proyecto (XDG/LocalAppData/Library Caches), compartición solo entre ámbitos de confianza equivalentes.

## Modelo de amenaza
HTML/templates/CSS/JS, PDF existentes, fuentes y recursos pueden ser maliciosos. Chrome for Testing y headless-shell están destinados a contenido confiable según Chromium; el MVP declara exclusivamente documentos de confianza. Los datos de negocio deben escaparse en el lenguaje anfitrión. Incluso contenido de confianza puede referenciar URLs inesperadas. Para HTML de terceros, no ampliar soporte hasta tener una estrategia de parches, aislamiento y auditoría validada.

Por defecto: JS y red del documento deshabilitados salvo autorización; recursos locales limitados a roots explícitos; validar URLs/redirecciones, SSRF, DNS/IP privados/metadatos cloud y file://; evitar exfiltración por CSS, imágenes y fuentes. Usar aislamiento de proceso/SO y sandbox real, no confiar solo en interceptación de red CDP. Restringir entorno heredado y permisos, evitar exposición de credenciales, depuración remota no pública (preferir pipe local), perfiles únicos. Limitar tiempo, memoria, tamaño, cantidad de páginas, profundidad y descompresión. Limpiar árbol de procesos en success/error/cancel, con pruebas específicas Windows/Linux/macOS. No usar shell interpolation. Sin telemetría ni subida de documentos por defecto.

## Licencias
Inventario de licencias de Chromium/Skia, binarios upstream, Sass, qpdf, fuentes y cualquier dependencia. Registrar procedencia y SBOM; revisar obligaciones de redistribución, avisos y nombres de marca. Licencia del proyecto (propuesta MIT o Apache-2.0) requiere aprobación. No asumir licencia del código fuente igual a términos de cualquier binario distribuido.
