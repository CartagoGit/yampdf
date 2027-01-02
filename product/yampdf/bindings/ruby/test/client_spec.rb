# frozen_string_literal: true

require 'base64'
require 'json'
require 'rbconfig'
require 'tmpdir'
require 'yampdf'

def assert(condition, message)
  raise message unless condition
end

def expect_error(code)
  yield
  raise "Expected YamPdf::Error with code #{code}"
rescue YamPdf::Error => error
  assert(error.code == code, "Expected #{code}, got #{error.code}: #{error.message}")
end

def check_document(client, name, bytes, pages, width)
  assert(bytes.encoding == Encoding::BINARY && bytes.start_with?('%PDF-'), "#{name} is not binary PDF data")
  File.binwrite(name, bytes)
  receipt = client.inspect_pdf(name)
  assert(receipt.fetch('pages') == pages, "#{name} has the wrong number of pages")
  assert((receipt.fetch('boxesMm').first.fetch('w') - width).abs < 1, "#{name} has the wrong paper width")
end

spec = Gem.loaded_specs.fetch('yampdf')
assert(spec.full_gem_path.start_with?(ENV.fetch('YAMPDF_RUBY_INSTALLED_AT') + '/'), 'Loaded YamPdf outside the installed gem')

if ENV['YAMPDF_RUBY_IMPORT_ONLY'] == '1'
  assert(YamPdf::Client.new.is_a?(YamPdf::Client), 'Client initialization failed')
  assert(!File.exist?(ENV.fetch('YAMPDF_WORKER_CACHE')), 'Import or initialization provisioned the worker')
  assert(!$LOADED_FEATURES.any? { |file| file.end_with?('/worker_assets_service.rb') }, 'Import loaded provisioning code')
  puts 'Import did not provision assets'
  exit
end

fixture_root = ENV.fetch('YAMPDF_RUBY_FIXTURES')
fixtures = JSON.parse(File.read(File.join(fixture_root, 'fixtures/contract/cases.json')))
label = fixtures.fetch('cases').find { |fixture| fixture['id'] == 'label-100x50' }
document = label.reject { |key, _| %w[id expect].include?(key) }
expected = label.fetch('expect')
client = YamPdf::Client.new

check_document(client, 'render.pdf', client.render(document), expected.fetch('pages'), expected.fetch('widthMm'))
check_document(client, 'repeat.pdf', client.repeat(source: document, count: 3), 3, 100)
check_document(client, 'batch.pdf', client.render_batch([document, document]), 2, 100)
check_document(client, 'merge.pdf', client.merge(%w[render.pdf repeat.pdf]), 4, 100)
render_job = document.merge('contractVersion' => 0, 'operation' => 'render')
rendered, evidence = client.execute(render_job.merge('includeImageEvidence' => true))
check_document(client, 'with-evidence.pdf', rendered, 1, 100)
assert(evidence.fetch('schemaVersion') == 1, 'Expected versioned image evidence')
batch = { contractVersion: 0, operation: 'renderBatch', documents: [render_job, render_job] }
repeated = render_job.merge('operation' => 'repeat', 'repeat' => { 'count' => 2 })
[[batch, 2], [repeated, 1]].each do |job, sources|
  bytes, metadata = client.execute(job.merge(includeImageEvidence: true))
  check_document(client, "evidence-#{sources}.pdf", bytes, 2, 100)
  assert(metadata.fetch('documents').length == sources, 'Wrong image evidence source count')
end

# The Rust worker reads transport flags on the outer job only.
nested = batch.merge(documents: [render_job.merge(includeImageEvidence: true)])
check_document(client, 'nested-flag.pdf', client.execute(nested), 1, 100)
merged, inspection = client.execute(contractVersion: 0, operation: 'merge', inputsBase64: [Base64.strict_encode64(rendered)] * 2,
                                    includeInspection: true, includeMergeMetrics: true)
check_document(client, 'with-inspection.pdf', merged, 2, 100)
assert(inspection.fetch('pages') == 2 && inspection.fetch('mergeMetrics').is_a?(Hash), 'Expected merge inspection and metrics')
offline = YamPdf::Client.new(worker: File.expand_path('missing-worker'))
expect_error('INVALID_INPUT') { offline.render(document.merge(includeImageEvidence: true)) }
expect_error('INVALID_INPUT') { offline.render_batch([document, document.merge('includeImageEvidence' => true)]) }
expect_error('INVALID_INPUT') { offline.repeat(source: document.merge(includeImageEvidence: true), count: 2) }
expect_error('INVALID_INPUT') { client.execute(render_job.merge('includeImageEvidence' => 'true')) }

split_source = [100, 110, 120, 130].map do |width|
  { html: "<p>PART#{width}</p>", size: ["#{width}mm", '50mm'],
    styles: [{ type: 'css', content: "@page{size:#{width}mm 50mm;margin:0}*{margin:0}" }] }
end
File.binwrite('split-source.pdf', client.render_batch(split_source))
[['1', '2-4'], ['3-4', '1-2'], ['2', '2']].each_with_index do |ranges, index|
  parts = client.execute(contractVersion: 0, operation: 'split', inputs: ['split-source.pdf'], ranges: ranges)
  assert(parts.is_a?(Array) && parts.length == ranges.length, 'Split did not return one PDF per range')
  parts.each_with_index do |bytes, part|
    name = "split-#{index}-#{part}.pdf"
    assert(bytes.encoding == Encoding::BINARY && bytes.start_with?('%PDF-'), 'Split result is not binary PDF data')
    File.binwrite(name, bytes)
    widths = client.inspect_pdf(name).fetch('boxesMm').map { |box| box.fetch('w').round }
    expected_widths = ranges[part].split('-').map(&:to_i)
    expected_widths = expected_widths.length == 1 ? expected_widths : (expected_widths.first..expected_widths.last).to_a
    assert(widths == expected_widths.map { |page| 90 + page * 10 }, 'Split changed the range or page order')
  end
end
single = client.execute('contractVersion' => 0, 'operation' => 'split', 'inputs' => ['split-source.pdf'], 'ranges' => ['2'])
check_document(client, 'split-single.pdf', single, 1, 110)
expect_error('INVALID_INPUT') { client.execute(contractVersion: 0, operation: 'split', inputs: ['split-source.pdf'], ranges: []) }
invalid = JSON.parse(File.read(File.join(fixture_root, 'product/yampdf/core/contract/fixtures/render-job-operations.json')))
invalid.fetch('invalid').each do |job|
  code = job['operation'] == 'signPdf' ? 'UNSUPPORTED_CAPABILITY' : 'INVALID_INPUT'
  expect_error(code) { client.execute(job) }
end

expect_error('IO_ERROR') { YamPdf::WorkerService.parse_frame("\x00\x00\xff\xff".b) }
expect_error('IO_ERROR') { YamPdf::WorkerService.parse_frame([2].pack('N') + '{}') }
expect_error('INVALID_INPUT') { YamPdf::Client.new(timeout: 0).render(document) }
expect_error('INVALID_INPUT') { client.render_batch('not a list') }
expect_error('INVALID_INPUT') { client.render(document.merge('outputPath' => 'unexpected.pdf')) }
assert(!File.exist?('unexpected.pdf'), 'PDF byte API unexpectedly wrote an output file')
expect_error('ENGINE_UNAVAILABLE') { YamPdf::Client.new(worker: './missing-worker').render(document) }

if RUBY_PLATFORM.include?('linux')
  Dir.mktmpdir('yampdf-ruby-timeout-') do |owned|
    script = File.join(owned, 'worker')
    marker = File.join(owned, 'descendant.pid')
    File.write(script, <<~FAKE)
      #!#{RbConfig.ruby}
      child = Process.spawn(#{RbConfig.ruby.inspect}, '-e', 'sleep 30')
      File.write(#{marker.inspect}, child.to_s)
      sleep 30
    FAKE
    File.chmod(0o700, script)
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    expect_error('RENDER_TIMEOUT') { YamPdf::Client.new(worker: script, timeout: 0.5).render(document) }
    assert(Process.clock_gettime(Process::CLOCK_MONOTONIC) - started < 3, 'Worker timeout did not remain bounded')
    descendant = Integer(File.read(marker), 10)
    path = "/proc/#{descendant}/stat"
    deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + 2
    loop do
      begin
        status = File.read(path).split(') ', 2).last[0]
      rescue Errno::ENOENT
        break
      end
      break if %w[Z X].include?(status)

      assert(Process.clock_gettime(Process::CLOCK_MONOTONIC) < deadline, 'Timed-out worker left a live process')
      sleep 0.02
    end
  end
end

puts "Installed YamPdf #{YamPdf::VERSION} passed render, repeat, renderBatch, merge, ordered multi-range and single-range split, inspect, malformed jobs and timeout checks on Ruby #{RUBY_VERSION}"
