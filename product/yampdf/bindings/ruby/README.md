# YamPdf for Ruby

Generate PDFs on demand from resolved HTML and CSS using the native YamPdf worker. The Ruby client returns binary strings for PDFs and ordinary hashes for inspection data. It has no runtime gem dependencies.

The Ruby package is being qualified for its first release. A certified gem will use this installation:

```sh
gem install yampdf
```

With Bundler, add `gem "yampdf"` to your Gemfile and run `bundle install`.

```ruby
require 'yampdf'

client = YamPdf::Client.new
document = { html: '<main><h1>Invoice</h1></main>', size: %w[100mm 50mm] }
File.binwrite('invoice.pdf', client.render(document))
File.binwrite('copies.pdf', client.repeat(source: document, count: 3))
File.binwrite('merged.pdf', client.merge(%w[invoice.pdf copies.pdf]))
puts client.inspect_pdf('merged.pdf').fetch('pages')
```

Use `client.execute(job)` for a versioned [neutral job](https://github.com/CartagoGit/yampdf/blob/main/product/yampdf/core/contract/job.schema.json). Catch `YamPdf::Error` to handle the worker's stable `code` and `operation`. Pass `timeout:` in seconds when constructing a client.

Loading the gem does not provision native assets. On first use, a certified gem selects the worker listed in its packaged manifest and checks its byte length and SHA-256. A warm cache works with `YAMPDF_OFFLINE=1`. Set `YAMPDF_WORKER` or pass `worker:` to use an explicitly provisioned executable. Rendering also needs the native core's verified browser or an explicit `engine:` path. The lifecycle of those assets is described in the [distribution guide](https://cartagogit.github.io/yampdf/distribution/).

The initial installed-package qualification covers MRI Ruby 3.1.2 and 4.1.0 on Linux x64 glibc. Additional runtime and platform claims require installed-package evidence.

See [Ruby package documentation](https://cartagogit.github.io/yampdf/downloads/ruby/) for exact package versions, verified installation evidence and source links. The [YamPdf project](https://github.com/CartagoGit/yampdf) documents the shared Rust core and other SDKs.
