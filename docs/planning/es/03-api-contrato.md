# 03 — Contrato de API (borrador a estabilizar)

## Experiencia pública

```ts
import { render, repeat, merge, compose, save } from 'yampdf';
const pdf = await render({
  html: '<h1>Producto A</h1>',
  styles: [{ type: 'scss', file: './label.scss' }],
  size: ['100mm', '50mm'], margin: '0mm'
});
await save(pdf, './label.pdf');
```

```php
use function YamPdf\render;
$pdf = render([
  'html' => '<h1>Producto A</h1>',
  'styles' => [['type' => 'scss', 'file' => './label.scss']],
  'size' => ['100mm', '50mm'], 'margin' => '0mm'
]);
```

```python
from yampdf import render
pdf = render(html='<h1>Producto A</h1>',
             styles=[{'type': 'scss', 'file': './label.scss'}],
             size=['100mm', '50mm'], margin='0mm')
```

API propuesta, todavía no ejecutable. TS asíncrono y `Uint8Array`; PHP binario en string; Python bytes con API sync y, si se valida, async opcional. Rust Vec/Read/Write con errores tipados. Evitar `render` que a veces devuelve PDF y a veces diálogo de impresión.

## Fuentes y datos
`html` es texto ya generado; `htmlFile` lee HTML sin interpretar sintaxis adicional. Estilos inline (`content`) o archivo (`file`), no ambas cosas en una misma hoja. `baseDir` explícito, rutas relativas al fichero de origen para sus imports. Tipos soportados inicialmente css/scss/sass; otros requieren plugin registrado. La API puede ofrecer callback de repetición, pero el callback se ejecuta en el SDK anfitrión; nunca se envían funciones arbitrarias a Rust. Ejemplo: `repeat({data: products, template: p => renderLabel(p), styles, size})`. El adaptador normaliza el resultado en trabajos de render; errores de callback cancelan el lote y se limpian recursos. Escape HTML en anfitrión o utilidad explícita; no fingir que concatenar strings es seguro. Un objeto de ORM no se serializa a escondidas. El usuario puede usar su propio motor de plantillas o su lenguaje, sin que YamPdf lo imponga.

## Operaciones y resultado
| Operación | Semántica propuesta |
|---|---|
| render | Un HTML -> PDF potencialmente multipágina |
| renderBatch | Documentos independientes -> PDF concatenado en orden; opción separada para resultados individuales después de v1 |
| repeat | count + fuente idéntica, o data + callback, mutuamente excluyentes; devuelve un PDF ordenado |
| merge | PDFs en memoria/rutas explícitas -> concatenación |
| split | Rangos explícitos, indexación pública desde 1 -> lista de PDFs |
| compose | Imposición de páginas/etiquetas sobre hojas, tamaño y separación físicos; sin escala implícita |
| inspect | Páginas, dimensiones, cajas, rotación y metadatos compatibles |
| save | Escribir explícitamente el binario; no sobreescribir por defecto; escritura atómica cuando sea posible |

Clase `Document` opcional: almacena definiciones y ejecuta el mismo planner solo al llamar render; importar o instanciar no carga Chromium.

## Contrato neutral
JSON Schema versionado (metadatos y operaciones), referencias a recursos binarios fuera de JSON; no usar base64 obligatorio para archivos grandes. Con `size: 'css'` o sin `size`, se conserva la geometría declarada en `@page`. Un tamaño explícito en la API prevalece sobre las declaraciones ordinarias de tamaño de `@page` y respeta sus márgenes. Si la cascada de CSS todavía produce dimensiones que difieren en más de 0,5 mm del tamaño solicitado, el trabajo devuelve `INVALID_INPUT` e identifica la primera página que difiere. La tolerancia de 0,5 mm contempla el redondeo de impresión. El motor comprueba las cajas de página del PDF final. Formatos estándar resueltos a medidas; dimensiones mixtas permitidas. Internamente usar pt con precisión suficiente y comprobar MediaBox/CropBox/UserUnit/Rotate. 1 in = 25.4 mm = 72 pt = 96 CSS px. No confundir DPI de pantalla con tamaño PDF.

## C ABI propuesta
Exponer versión ABI, creación/ejecución de trabajo con buffer y longitud, cancelación cuando sea viable, liberación del resultado con la función de la misma biblioteca y recuperación de errores. Punteros opacos o bytes; sin structs Rust expuestos, sin panic cruzando FFI, sin asumir C-string para PDF, sin liberar con allocators de otro runtime. Definir ownership, thread safety, límites, códigos de estado y compatibilidad. Verificar símbolo, versión y arquitectura antes de cargar. Transporte privado: mensajes delimitados por longitud/versiones, salida binaria separada de diagnósticos, sin construir comandos de shell; no imprimir logs en el flujo PDF. No bloquear al leer stdout/stderr. Implementar schema y header tras spike, no congelarlos antes.

## Errores estables
`INVALID_INPUT`, `UNSUPPORTED_PLATFORM`, `UNSUPPORTED_CAPABILITY`, `ENGINE_UNAVAILABLE`, `ENGINE_VERSION_MISMATCH`, `SECURITY_POLICY`, `RESOURCE_MISSING`, `COMPILE_FAILED`, `RENDER_TIMEOUT`, `OVERFLOW`, `PDF_INVALID`, `CANCELLED`, `IO_ERROR`. Diagnósticos sin datos sensibles por defecto; incluir versión, operación y causa segura. Nunca fallback silencioso a raster, otro tamaño, remoto o modo inseguro.
