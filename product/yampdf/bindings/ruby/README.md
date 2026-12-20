# Experimental Ruby worker consumer

This source-only milestone uses Ruby's standard library and an explicitly
provisioned native YamPdf worker. It has no gem artifact, registry publication,
release component identity or Preview language registration. Requiring
`lib/yampdf.rb` starts no process and performs no download.

```ruby
require_relative 'lib/yampdf'
client = YamPdf::Client.new(worker: '/absolute/trusted/yampdf-worker')
pdf = client.render({ 'html' => '<main>Hello</main>', 'size' => 'A5' },
                    engine_path: '/absolute/verified/chrome-headless-shell')
client.save(pdf, 'hello.pdf')
puts client.inspect('hello.pdf')['pages']
```

The caller provisions and verifies the worker and pinned browser. The explicit
worker override is mandatory; there is no PATH search, archive selection,
network acquisition or hidden fallback. Trusted release asset lookup and gem
installation belong to a later milestone. Do not equate this local proof with
published support or cross-platform certification.

Implemented entry points are `render` (including neutral renderBatch/repeat
jobs), `render_batch`, `repeat` by count, `merge_bytes`, `merge_files`, `inspect`
and `save`. They invoke the existing native contract; save and file merge use
its atomic publication and no-overwrite semantics. Bytes are binary Ruby
strings. `timeout:` is a positive finite duration in seconds; `cancel:` is an
optional callable returning true to cancel. A separate worker process group is
owned per call and terminated/reaped on deadline or cancellation, with leftover
descendants terminated on successful completion too. This milestone deliberately
supports Linux only. Error diagnostics use `YamPdf::Error` with `code` and
`operation`. The client enforces bounded requests, one exact length-prefixed
result, result kinds, bounded stderr and response bytes, binary nonblocking IO,
and a generated environment allowlist. It never uses a command shell.

The neutral job schema generates limits through
`tools/scripts/bindings/inline-pdf-limits.script.ts`; the core environment policy
generates the worker keys through `worker-environment.script.ts`. Neither Ruby
constant file is edited manually.

Executed proof: Linux x64 glibc, Debian toolbox `ruby3.1` package
`3.1.7+really3.1.2-0+deb12u1`, actual `Ruby 3.1.2p20`. No other Ruby version is
claimed. The cumulative project toolbox includes this pinned dependency; no
host installation or additional toolbox image is needed. The test command is:

```text
ruby product/yampdf/bindings/ruby/tests/contract.spec.rb
```

Run inside that toolbox with networking disabled, an explicit `YAMPDF_WORKER`,
`YAMPDF_HOME` and verified `YAMPDF_ENGINE`. Mount only the test source and trusted
candidate/browser as needed. Tests render actual PDFs, independently check them
with qpdf and Poppler, exercise offline merge/inspect/save, Unicode/metacharacter
paths and no-overwrite, reject malformed frames, and check blocked-child
deadlines, cancellation, process ownership and filtered environment. Synthetic
workers test transport failure paths and never substitute for actual PDF proof.
