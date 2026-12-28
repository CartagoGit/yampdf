# Go 0.2.11 public consumer qualification

The ordinary Go module proxy resolves the exact independent version from the
[certified 0.47.0 promotion](https://github.com/CartagoGit/yampdf/pull/90).
The [component release](https://github.com/CartagoGit/yampdf/releases/tag/go/v0.2.11)
links to the [nested module release](https://github.com/CartagoGit/yampdf/releases/tag/product/yampdf/bindings/go/v0.2.11).

An isolated consumer installed from the public Go proxy. The verifier checked
Go's authenticated checksums, compared every installed module file with the
certified source, and verified the managed worker and browser pins. It rendered
and inspected real PDF output on first use and in a disconnected warm invocation.
It also verified scratch cleanup. The exact publication and consumer digests are
recorded in the release ledger.
