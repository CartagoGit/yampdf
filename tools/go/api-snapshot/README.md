# Go API snapshot

This standalone tool records the exported Go SDK surface as sorted JSON. It uses only the Go standard library (`go/build`, `go/parser`, and `go/types`) and runs with the repository's pinned `yampdf-toolbox` image. It does not ship with the SDK or introduce a Go dependency.

Each record contains a stable API name, a canonical type signature, and whether a Go `Deprecated:` paragraph applies. Parameter names, function bodies, ordinary comments, and unexported package declarations are omitted. Exported struct fields, methods (including promoted methods), interface methods, aliases, constants, and variables are included. Build constraints select the files for the toolbox's Linux/amd64 target; cgo packages fail closed.

From the repository root, regenerate or verify `product/yampdf/bindings/go/api.snapshot.json`:

```text
docker run --rm -v "$PWD:/work" -w /work/tools/go/api-snapshot yampdf-toolbox:latest go run ./cmd/apisnap
docker run --rm -v "$PWD:/work" -w /work/tools/go/api-snapshot yampdf-toolbox:latest go run ./cmd/apisnap -check
```

The first command writes the snapshot; the second exits nonzero if the checked-in file is stale. Unit tests use only synthetic source fixtures:

```text
docker run --rm -v "$PWD:/work" -w /work/tools/go/api-snapshot yampdf-toolbox:latest go test ./...
```
