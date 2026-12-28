# YamPdf Java SDK

Generate, merge and inspect PDFs in Java or Kotlin with the YamPdf native worker.

## Install

YamPdf runs on Java 17 or newer. Install `io.github.cartagogit:yampdf-java`
from [Maven Central](https://central.sonatype.com/artifact/io.github.cartagogit/yampdf-java).
The examples pin a published version. Check Maven Central for newer versions.

### Maven

Add this dependency to your `pom.xml`:

```xml
<dependency>
  <groupId>io.github.cartagogit</groupId>
  <artifactId>yampdf-java</artifactId>
  <version>0.3.6</version>
</dependency>
```

### Gradle

Add this to `build.gradle.kts`:

```kotlin
repositories {
    mavenCentral()
}

dependencies {
    implementation("io.github.cartagogit:yampdf-java:0.3.6")
}
```

## Use

The default client selects the certified native worker for supported platforms on
first use. Merge and inspection need only the worker. Rendering also needs the
managed browser or an explicitly configured compatible browser.

```java
import io.yampdf.YamPdfClient;
import java.nio.file.Path;
import java.util.List;

var client = new YamPdfClient();
var inputs = List.of(Path.of("first.pdf"), Path.of("second.pdf"));
byte[] merged = client.merge(inputs);
Path published = client.mergeFiles(inputs, Path.of("merged.pdf"));
String metadata = client.inspect(published);
```

`mergeBytes(List<byte[]>)` merges local memory in array order. It reads the
arrays synchronously while constructing the bounded request; callers should not
mutate them until the call returns. `merge(List<Path>)` uses the worker's
path-based merge. `mergeFiles(List<Path>, Path)` sends ordered local paths to the
worker and returns its published destination `Path` without loading the PDF
into Java memory. It refuses to overwrite an existing destination by default.
The overload `mergeFiles(inputs, destination, true, deadlineMs)` permits atomic
replacement and accepts a positive cooperative native deadline up to 600,000
milliseconds. The worker applies the neutral file-merge limits. With automatic
client timeouts the transport allows the native deadline plus the schema's
5,000 millisecond grace; an explicit constructor timeout overrides that
transport deadline. The default timeout for the byte-returning merge and
inspection calls remains two minutes. `inspect(Path)` returns the worker's
neutral inspection JSON as UTF-8 text so applications may choose their own result mapping. Use
`inspect(path, true)` to also receive a bounded catalog with metadata, page
labels, bookmarks and local page destinations, form names, and attachment names.

The same client also renders neutral HTML fields using the native Chromium engine.
With a current native worker on a managed target, the first valid HTML render
provisions its exact verified browser and reuses the verified cache. Setting
`YAMPDF_ENGINE` or `YAMPDF_CHROME` is optional operator configuration and the
fallback on targets without a managed browser pin. Offline use of the managed browser needs a
warmed verified cache; recognized source checkouts and older workers retain
their own policy. The client still needs a local worker and starts it only during an
operation.

```java
byte[] rendered = client.render("""
    {"html":"<h1>Invoice</h1>","size":"A5","network":false}
    """);
byte[] batch = client.renderBatch("""
    {"documents":[
      {"html":"<p>First</p>","size":"A5","network":false},
      {"html":"<p>Second</p>","size":"A4","network":false}
    ]}
    """);
byte[] copies = client.repeat("""
    {"html":"<p>Copy</p>","size":"A5","repeat":{"count":3},"network":false}
    """);
byte[] neutral = client.renderNeutral("""
    {"contractVersion":0,"operation":"render","html":"<p>Invoice</p>","network":false}
    """);
```

`render(String)`, `renderBatch(String)` and `repeat(String)` accept a JSON object
containing the corresponding neutral fields and supply the contract version and
operation. `renderNeutral(String)` accepts a complete neutral job with an explicit
version and one of `render`, `renderBatch` or `repeat`. The input is checked for
valid JSON, duplicate properties and matching reserved contract fields before
worker launch. Native validation owns the rendering rules and limits. PDF-returning
repeat applies the neutral in-memory page limits; `repeat.allowLargeOutput: true`
requires a destination API that returns a file receipt. All rendering methods use
the client's configured operation timeout (two minutes by default).

Select the executable with a constructor path, `YAMPDF_WORKER`, or
`YAMPDF_HOME`. The client looks for `yampdf-worker.exe` on Windows and
`yampdf-worker` on other platforms. Without a configured path or home, it looks
beside its loaded Java artifact. When none of those overrides are present, the
default client lazily selects and downloads the matching certified native worker
from the embedded release manifest. The download is checked for its SHA-256 and
size before activation in the private worker cache. Set `YAMPDF_WORKER_CACHE`
to an absolute directory to override the cache location, or set
`YAMPDF_OFFLINE=1` to require an already verified local worker. Constructing the
client and rejecting invalid inputs do not download anything. Merge and
inspection do not need a rendering engine.

The adapter derives contract version, input byte limits and request size from the
neutral worker schema, including the file merge path count, deadline and transport grace.
It streams JSON directly to the worker's stdin under the operation deadline and
counts encoded bytes against the schema request limit without building a second
full request buffer.
The schema has no response-size limit, so this SDK applies explicit local caps of
512 MiB for PDF output and 16 MiB for inspection JSON. It reads and
validates the framed header before allocating the declared payload, then makes
one payload allocation. On timeout it requests forced termination and waits up
to 100 ms in a separate cleanup reserve; the timeout diagnostic says whether
the worker was reaped in that interval. Worker stderr is drained and discarded in 4 KiB chunks. It is not included in
public exceptions.
## Install from a local archive

If you already have a Linux x64 YamPdf slim archive for the required release,
extract it locally before adding the SDK to your application.
Add the packaged YamPdf Java and Jackson Core JARs to the classpath and supply
the matching native worker with `new YamPdfClient(workerPath)` or `YAMPDF_WORKER`.
Offline rendering also requires a verified warm browser cache or an explicit
compatible browser path.

## Project and distribution

[YamPdf project](https://github.com/CartagoGit/yampdf#readme) · [SDK distribution and compatibility](https://cartagogit.github.io/yampdf/downloads/java/) · [Maven Central](https://central.sonatype.com/artifact/io.github.cartagogit/yampdf-java) · [SDK source](https://github.com/CartagoGit/yampdf/tree/main/product/yampdf/bindings/java)
