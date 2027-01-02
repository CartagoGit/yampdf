# frozen_string_literal: true
# Ruby necessity: exercise the Ruby SDK decoder and its binary-string/error semantics.

require 'yampdf'
require 'yampdf/worker_service'

checks = 0
assert = lambda do |condition|
  raise 'Unexpected worker frame result' unless condition

  checks += 1
end
frame = lambda do |kind, payload, length = payload.bytesize|
  header = JSON.generate(ok: true, kind: kind, payloadLength: length)
  [header.bytesize].pack('N') + header.b + payload.b
end
header_frame = lambda do |header|
  bytes = JSON.generate(header)
  [bytes.bytesize].pack('N') + bytes.b
end
pdf = frame.call('pdf', "%PDF-first\x00\xff".b)
other = frame.call('pdf', '%PDF-second'.b)
json = frame.call('json', '{"pages":2}')
parse = ->(bytes, kinds) { YamPdf::WorkerService.parse_frames(bytes, kinds) }
bad = lambda do |bytes, kinds = ['pdf']|
  begin
    parse.call(bytes, kinds)
    raise 'Expected a typed malformed-frame error'
  rescue YamPdf::Error => error
    assert.call(error.code == 'IO_ERROR' && error.operation == 'worker')
  end
end

single = YamPdf::WorkerService.parse_frame(pdf)
assert.call(single.kind == 'pdf' && single.value == "%PDF-first\x00\xff".b && single.value.encoding == Encoding::BINARY)
assert.call(YamPdf::WorkerService.parse_frame(json).value == { 'pages' => 2 })
parts = parse.call(pdf + other, %w[pdf pdf])
assert.call(parts.map(&:value) == ["%PDF-first\x00\xff".b, '%PDF-second'.b])
assert.call(parts.all? { |part| part.kind == 'pdf' && part.value.encoding == Encoding::BINARY })
mixed = %w[pdf json]
assert.call(parse.call(pdf + json, mixed).map(&:value) == [single.value, { 'pages' => 2 }])
bad.call(pdf, mixed)
bad.call(json + pdf, mixed)
bad.call(pdf + json + pdf, mixed)
bad.call(pdf + other, mixed)
bad.call(pdf + frame.call('json', 'null'), mixed)
bad.call(pdf + frame.call('json', '[1]'), mixed)
bad.call(frame.call('pdf', 'wrong') + json, mixed)
bad.call(pdf + json, [nil])
bad.call(frame.call('json', 'null'), [nil])
bad.call(frame.call('json', '[1]'), [nil])
bad.call(frame.call('pdf', 'wrong'), [nil])

[''.b, "\x00".b, [65_537].pack('N'), [3].pack('N') + '{}',
 [1].pack('N') + '{', header_frame.call([]), header_frame.call(ok: true),
 frame.call('unknown', 'x'), frame.call('json', '{'), frame.call('pdf', 'x', -1),
 frame.call('pdf', 'x', 1.5), frame.call('pdf', 'x', '1'), frame.call('pdf', 'x', 2),
 frame.call('pdf', 'x', 0), pdf + 'x', pdf + other,
 header_frame.call(ok: false, code: 'INVALID_INPUT', operation: 'split')].each { |bytes| bad.call(bytes) }
bad.call(pdf, %w[pdf pdf])
bad.call(pdf + other.byteslice(0, other.bytesize - 1), %w[pdf pdf])
bad.call(pdf + json, %w[pdf pdf])
bad.call(json, ['pdf'])
bad.call(pdf, [])
diagnostic = header_frame.call(ok: false, code: 'INVALID_INPUT', operation: 'split', message: 'Bad range')
bad.call(pdf + diagnostic, %w[pdf pdf])
bad.call(diagnostic + other, %w[pdf pdf])
begin
  parse.call(diagnostic, %w[pdf pdf])
  raise 'Expected the original worker diagnostic'
rescue YamPdf::Error => error
  assert.call(error.code == 'INVALID_INPUT' && error.operation == 'split' && error.message == 'Bad range')
end

puts "Worker frame decoder passed #{checks} checks"
