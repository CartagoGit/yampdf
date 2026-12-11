# YamPdf MCP

The optional local server provides the native capability catalog, SDK setup
instructions, and generated examples. It has no network listener. Discovery
uses the packaged worker and does not launch a rendering engine.

From an extracted YamPdf slim package, start the server with Node.js 22 or
later. For example, configure an MCP client with this command and argument:

```json
{
  "command": "node",
  "args": ["/absolute/path/to/yampdf/mcp/server.mjs"]
}
```

Read `yampdf://capabilities` for the native operations and list the
`yampdf://sdk/…` resources to find examples for each available binding. A web
example is an HTTP client for the Preview application. Native SDK examples
that render documents require a separately provisioned rendering engine, as
explained in the package README. The MCP server leaves rendering to the caller.
