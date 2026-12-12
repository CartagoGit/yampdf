# 07 — Preview (opcional, después del núcleo)

## Objetivo y límites
Laboratorio/inspector local de documentos, no IDE universal, no intérprete de frameworks ni capturador automático de datos. No obligar a duplicar ni traducir templates. Comando opcional `yampdf preview` disponible mediante el paquete cuando se implemente. Sesión de desarrollo temporal (visor local o Tauri posterior) que termina al cerrar; no servicio de producción. No dependencia pesada en instalación base.

## Modos viables
1. Abrir PDF existente: medir dimensiones reales de página, visualizar, zoom, guías, páginas mixtas, inspección básica. Exportar exactamente bytes vistos.
2. HTML/CSS independiente: seleccionar varios archivos explícitamente, respetar orden y raíces/imports, edición en tabs y guardar cambios con confirmación, diff, detección de modificaciones externas. Render real con mismo motor/configuración que producción. Datos dinámicos no se interpolan automáticamente; HTML debe llegar resuelto por el anfitrión.
3. Script de prueba: el consumidor registra una función o comando explícito del lenguaje que devuelve PDF o escribe un fichero de salida acordado. Usa el mismo código de producción con fixtures voluntarias. Frameworks/BD son responsabilidad del consumidor; no prometer ejecutar arbitrariamente componentes Angular/Blade/Livewire. El visor no analiza ni traduce código de 3000 líneas.

Catálogo opcional de vistas y ficheros asociados definidos explícitamente por usuario, sin esquema obligatorio para la librería. Guardar definiciones/fixtures voluntarias fuera de caché si se desean versionar. La caché no es almacén de fuentes. No importar datos en automático, no guardar resultados sin permiso excepto temporales imprescindibles.

## Precisión
Vista autoritativa: PDF realmente generado, no HTML aproximado. PDF.js candidato. Las reglas se calculan a partir de cajas PDF/rotación/escala/UserUnit; unidades mm/cm/pt/in. Zoom no altera documento. No se exige que 100 mm en monitor midan físicamente 100 mm; sí que la regla y geometría PDF correspondan. Impresión a tamaño real en papel adecuado; impresora puede modificar escala. Medición de elemento interno solo cuando se dispone de geometría fiable y trazabilidad, no inferir por CSS calculado. Preview parcial de un lote marcado provisional. Regeneración con debounce/cancelación y versión de motor fija durante sesión.

## Seguridad y alcance
Archivos editables permitidos explícitamente dentro de roots autorizados, comprobar rutas y symlinks, escritura atómica y conflicto; no escribir ficheros no seleccionados. Ejecución de código arbitrario solo bajo autorización explícita: puede tener permisos del usuario, no afirmar sandbox universal. Si usa servidor local de UI, bind loopback, token de sesión, validación origen/CSRF, sin acceso remoto; detener al cerrar. Alternativa Tauri solo después de comprobar coste de distribución y seguridad. Priorizar inspector antes de playground multilenguaje. Si no aporta valor suficiente, mantener ejemplos y visor PDF externo.
