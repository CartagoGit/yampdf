# Necessity: execute the real Ruby consumer, stdlib-only assertions and fixtures.
require 'tmpdir'
require 'fileutils'
require 'digest'
require 'rbconfig'
require_relative '../lib/yampdf'

def check(value, message)
  raise message unless value
end

def error(code)
  begin
    yield
  rescue YamPdf::Error => exception
    check(exception.code == code, "expected #{code}, got #{exception.code}: #{exception.message}")
    return exception
  end
  raise "expected #{code}"
end

client = YamPdf::Client.new
checks = []
Dir.mktmpdir('yampdf-ruby-') do |dir|
  Dir.chdir(dir) do
    pdf = client.render({ 'html' => '<main>Ruby native PDF proof</main>', 'size' => 'A5', 'network' => false, 'js' => false }, engine_path: ENV.fetch('YAMPDF_ENGINE'))
    check(pdf.encoding == Encoding::BINARY && pdf.start_with?('%PDF-'), 'binary render')
    client.save(pdf, 'á Unicode ; $path.pdf')
    check(client.inspect('á Unicode ; $path.pdf')['pages'] == 1, 'real inspection')
    check(system('qpdf', '--check', 'á Unicode ; $path.pdf', out: File::NULL, err: File::NULL), 'qpdf real render')
    check(IO.popen(['pdftotext', 'á Unicode ; $path.pdf', '-'], &:read).include?('Ruby native PDF proof'), 'independent PDF text')
    error('IO_ERROR') { client.save(pdf, 'á Unicode ; $path.pdf') }
    client.save(pdf, 'á Unicode ; $path.pdf', overwrite: true)
    merged = client.merge_bytes([pdf, pdf])
    client.save(merged, 'merged.pdf')
    check(client.inspect('merged.pdf')['pages'] == 2, 'offline merge bytes')
    check(system('qpdf', '--check', 'merged.pdf', out: File::NULL, err: File::NULL), 'qpdf merged')
    target = client.merge_files(['á Unicode ; $path.pdf', 'á Unicode ; $path.pdf'], 'file merge.pdf')
    check(client.inspect(target)['pages'] == 2, 'offline merge files')
    batch = client.render_batch([{ 'html' => '<p>first</p>', 'size' => 'A5' }, { 'html' => '<p>second</p>', 'size' => 'A4' }])
    client.save(batch, 'batch.pdf')
    check(client.inspect('batch.pdf')['pages'] == 2, 'batch render')
    repeated = client.repeat('<p>Repeated</p>', 2)
    client.save(repeated, 'repeat.pdf')
    check(client.inspect('repeat.pdf')['pages'] == 2, 'repeat by count')
    checks << 'real render/batch/repeat/mergeBytes/mergeFiles/inspect/save/qpdf/text/Unicode/no-overwrite'

    fake = File.join(dir, 'worker á ; $fake')
    pidfile = File.join(dir, 'owned.pid')
    make_worker = lambda do |body|
      File.write(fake, "#!#{RbConfig.ruby}\nrequire 'json'\nSTDOUT.binmode\nSTDIN.binmode\nFile.write(#{pidfile.dump}, Process.pid.to_s)\n#{body}\n")
      File.chmod(0o755, fake)
      YamPdf::Client.new(worker: fake)
    end
    assert_reaped = lambda do
      pid = Integer(File.read(pidfile))
      begin Process.kill(0, pid); raise "owned child #{pid} remains"; rescue Errno::ESRCH; end
    end
    frame = lambda { |header, payload = ''.b| encoded = JSON.generate(header); [encoded.bytesize].pack('N') + encoded + payload }
    malformed = {
      'short prefix' => "\0\0",
      'oversized header' => [YamPdf::Client::HEADER_CAP + 1].pack('N'),
      'non JSON header' => [1].pack('N') + '{',
      'invalid kind' => frame.call({ 'ok' => true, 'kind' => 'other', 'payloadLength' => 5 }, '%PDF-'),
      'fraction length' => frame.call({ 'ok' => true, 'kind' => 'pdf', 'payloadLength' => 5.5 }, '%PDF-'),
      'truncated payload' => frame.call({ 'ok' => true, 'kind' => 'pdf', 'payloadLength' => 50 }, '%PDF-'),
      'extra bytes' => frame.call({ 'ok' => true, 'kind' => 'pdf', 'payloadLength' => 5 }, '%PDF-extra'),
      'invalid PDF' => frame.call({ 'ok' => true, 'kind' => 'pdf', 'payloadLength' => 5 }, 'xxxxx'),
      'untyped error' => frame.call({ 'ok' => false }),
      'invalid JSON payload' => frame.call({ 'ok' => true, 'kind' => 'json', 'payloadLength' => 1 }, '{')
    }
    malformed.each do |name, bytes|
      broken = make_worker.call("STDIN.read; STDOUT.write(#{bytes.dump})")
      if name == 'invalid JSON payload'
        error('IO_ERROR') { broken.inspect('any.pdf') }
      else
        error('IO_ERROR') { broken.render({ 'html' => 'x' }) }
      end
      assert_reaped.call
    end
    checks << "#{malformed.length} malformed frames, exact kinds and lengths"
    typed = make_worker.call("STDIN.read; STDOUT.write(#{frame.call({ 'ok' => false, 'code' => 'INVALID_INPUT', 'operation' => 'render', 'message' => 'synthetic diagnostic' }).dump})")
    check(error('INVALID_INPUT') { typed.render({ 'html' => 'x' }) }.operation == 'render', 'typed diagnostics')
    assert_reaped.call
    blocked = make_worker.call("sleep 60")
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    error('RENDER_TIMEOUT') { blocked.render({ 'html' => 'x' * 1_000_000 }, timeout: 0.1) }
    check(Process.clock_gettime(Process::CLOCK_MONOTONIC) - started < 2, 'bounded blocked stdin deadline')
    assert_reaped.call
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    error('CANCELLED') { blocked.render({ 'html' => 'x' }, cancel: -> { Process.clock_gettime(Process::CLOCK_MONOTONIC) - started > 0.05 }) }
    assert_reaped.call
    flood = make_worker.call("STDIN.read; STDERR.write('e' * 1_000_000); STDOUT.write(#{frame.call({ 'ok' => true, 'kind' => 'pdf', 'payloadLength' => 5 }, '%PDF-').dump})")
    check(flood.render({ 'html' => 'x' }) == '%PDF-', 'stderr drains without deadlock')
    assert_reaped.call
    filtered = make_worker.call("STDIN.read; abort('unsafe environment') if ENV.key?('LD_PRELOAD') || ENV.key?('YAMPDF_SIGNER_CONFIG') || ENV.key?('RUBYOPT'); STDOUT.write(#{frame.call({ 'ok' => true, 'kind' => 'pdf', 'payloadLength' => 5 }, '%PDF-').dump})")
    ENV['YAMPDF_SIGNER_CONFIG'] = 'must not cross'
    check(filtered.render({ 'html' => 'x' }) == '%PDF-', 'environment allowlist')
    assert_reaped.call
    descendant_file = File.join(dir, 'descendant.pid')
    descendants = make_worker.call("STDIN.read; child = fork { STDIN.close; STDOUT.close; STDERR.close; sleep 60 }; File.write(#{descendant_file.dump}, child.to_s); STDOUT.write(#{frame.call({ 'ok' => true, 'kind' => 'pdf', 'payloadLength' => 5 }, '%PDF-').dump})")
    check(descendants.render({ 'html' => 'x' }) == '%PDF-', 'descendant fixture succeeds')
    descendant = Integer(File.read(descendant_file))
    # Container PID 1 may delay reaping an adopted dead child; a zombie is no
    # running descendant and cannot retain browser profiles or descriptors.
    if File.exist?("/proc/#{descendant}/stat")
      check(File.read("/proc/#{descendant}/stat").split(') ')[1].start_with?('Z '), 'owned descendant remains live')
    end
    assert_reaped.call
    checks << 'typed errors/deadline/cancellation/child and descendant cleanup/stderr drainage/environment filtering/no shell' 
  end
end
puts JSON.generate({ result: 'passed', ruby: RUBY_DESCRIPTION, workerSha256: Digest::SHA256.file(ENV.fetch('YAMPDF_WORKER')).hexdigest, checks: checks })
