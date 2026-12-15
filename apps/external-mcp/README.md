# YamPdf MCP

The optional local server provides the native capability catalog, SDK setup
instructions, and generated examples. It has no network listener. Discovery
uses the packaged worker and does not launch a rendering engine.

From an extracted YamPdf slim package, start the server with Node.js 22 or
later. The following MCP client configuration starts the server.

```json
{
  "command": "node",
  "args": ["/absolute/path/to/yampdf/mcp/server.mjs"]
}
```

Read `yampdf://capabilities` for the native operations and list the
`yampdf://sdk/…` resources to find examples for each available binding. A web
example is an HTTP client for the Preview application. The Java resource is an archive-local source example: compile against the Java
JAR and Jackson Core JAR included under `bindings/java/lib`, and set
`YAMPDF_WORKER` to the extracted archive's native worker. It does not assume
Maven Central publication. Native SDK examples that render documents require a
separately provisioned rendering engine, as explained in the package README.
The MCP server leaves rendering to the caller.

When running the PHP example directly from the slim archive, point
`YAMPDF_PHP_AUTOLOAD` to `bindings/php/src/functions.php` in its extracted
root. In a Composer application, the generated example uses its ordinary
`vendor/autoload.php`.
