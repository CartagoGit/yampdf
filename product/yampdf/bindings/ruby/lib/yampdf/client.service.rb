# Necessity: experimental native Ruby stdlib transport; no service or gem dependency.
require 'json'
require 'base64'
require_relative 'inline-pdf-limits.constant'
require_relative 'worker-environment.constant'

module YamPdf
  class Error < StandardError
    attr_reader :code, :operation
    def initialize(code, operation, message)
      @code, @operation = code, operation
      super(message)
    end
  end

  # One explicit native worker per call. This first milestone never acquires binaries.
  class Client
    HEADER_CAP = 64 * 1024
    STDERR_CAP = 64 * 1024

    def initialize(worker: ENV['YAMPDF_WORKER'])
      @worker = worker
    end

    def render(job, **options)
      invalid('render', 'expected a job object') unless job.is_a?(Hash)
      operation = job.fetch('operation', 'render')
      invalid('render', 'unsupported render operation') unless Limits::RENDER_OPERATIONS.include?(operation)
      request(job.merge('contractVersion' => Limits::CONTRACT_VERSION, 'operation' => operation), 'pdf', **options)
    end

    def render_batch(documents, **options)
      render({ 'operation' => 'renderBatch', 'documents' => documents }, **options)
    end

    def repeat(html, count, **options)
      invalid('repeat', 'count exceeds neutral contract bounds') unless count.is_a?(Integer) && count.between?(1, Limits::MAX_INLINE_REPEAT_COUNT)
      render({ 'operation' => 'repeat', 'html' => html, 'repeat' => { 'count' => count } }, **options)
    end

    def merge_bytes(inputs, **options)
      invalid('merge', 'expected a nonempty bounded array') unless inputs.is_a?(Array) && inputs.length.between?(1, Limits::MAX_INPUTS)
      total = 0
      encoded = inputs.map do |pdf|
        validate_pdf_bytes(pdf, 'merge')
        total += pdf.bytesize
        invalid('merge', 'aggregate input limit exceeded') if total > Limits::MAX_AGGREGATE_BYTES
        Base64.strict_encode64(pdf)
      end
      request({ 'operation' => 'merge', 'inputsBase64' => encoded }, 'pdf', **options)
    end

    def merge_files(paths, output, overwrite: false, deadline_ms: Limits::FILE_MERGE_DEADLINE_MS, **options)
      invalid('mergeFiles', 'expected nonempty bounded paths') unless paths.is_a?(Array) && paths.length.between?(1, Limits::MAX_FILE_MERGE_INPUTS)
      invalid('mergeFiles', 'invalid deadline') unless deadline_ms.is_a?(Integer) && deadline_ms.between?(1, Limits::FILE_MERGE_DEADLINE_MS)
      options[:timeout] ||= (deadline_ms + Limits::FILE_MERGE_TRANSPORT_GRACE_MS) / 1000.0
      result = request({ 'operation' => 'mergeFiles', 'filePaths' => paths.map { |path| absolute(path) }, 'outputPath' => absolute(output), 'overwrite' => boolean(overwrite), 'deadlineMs' => deadline_ms }, 'json', **options)
      published_path(result, 'mergeFiles')
    end

    def inspect(path, **options)
      result = request({ 'operation' => 'inspect', 'inputs' => [absolute(path)] }, 'json', **options)
      fail_io('inspect', 'invalid inspection result') unless result.is_a?(Hash) && result['pages'].is_a?(Integer) && result['pages'].positive?
      result
    end

    def save(pdf, path, overwrite: false, **options)
      validate_pdf_bytes(pdf, 'save')
      result = request({ 'operation' => 'save', 'path' => absolute(path), 'bytesBase64' => Base64.strict_encode64(pdf), 'overwrite' => boolean(overwrite) }, 'json', **options)
      published_path(result, 'save')
    end

    private

    def invalid(operation, message)
      raise Error.new('INVALID_INPUT', operation, message)
    end

    def fail_io(operation, message)
      raise Error.new('IO_ERROR', operation, message)
    end

    def absolute(path)
      invalid('path', 'expected a nonempty path without NUL') unless path.is_a?(String) && !path.empty? && !path.include?("\0")
      # Preserve final filesystem entry and POSIX parent components.
      path.start_with?('/') ? path : "#{Dir.pwd}/#{path}"
    end

    def boolean(value)
      invalid('worker', 'expected a boolean') unless value == true || value == false
      value
    end

    def published_path(result, operation)
      fail_io(operation, 'worker returned no published path') unless result.is_a?(Hash) && result['path'].is_a?(String) && !result['path'].empty?
      result['path']
    end

    def validate_pdf_bytes(pdf, operation)
      invalid(operation, 'expected nonempty bounded PDF bytes') unless pdf.is_a?(String) && pdf.bytesize.between?(1, Limits::MAX_PDF_BYTES)
    end

    def now
      Process.clock_gettime(Process::CLOCK_MONOTONIC)
    end

    def request(job, expected_kind, timeout: 120.0, cancel: nil, engine_path: nil)
      operation = job.fetch('operation')
      invalid(operation, 'timeout must be positive and finite') unless timeout.is_a?(Numeric) && timeout.finite? && timeout.positive?
      invalid(operation, 'cancel must be callable') unless cancel.nil? || cancel.respond_to?(:call)
      raise Error.new('UNSUPPORTED_PLATFORM', operation, 'first milestone supports Linux only') unless RUBY_PLATFORM.include?('linux')
      raise Error.new('ENGINE_UNAVAILABLE', operation, 'configure an absolute executable native worker') unless @worker.is_a?(String) && @worker.start_with?('/') && File.file?(@worker) && File.executable?(@worker)
      begin
        request = JSON.generate(job.merge('contractVersion' => Limits::CONTRACT_VERSION)).b + "\n"
      rescue JSON::GeneratorError, EncodingError, TypeError => error
        invalid(operation, error.message)
      end
      invalid(operation, 'request exceeds neutral contract byte limit') if request.bytesize > Limits::MAX_REQUEST_BYTES
      environment = ENV.to_h.select { |key, _| WORKER_KEYS.include?(key) }
      if engine_path
        invalid(operation, 'engine must be an absolute path') unless engine_path.is_a?(String) && engine_path.start_with?('/')
        environment['YAMPDF_ENGINE'] = engine_path
      end
      deadline = now + timeout
      raise Error.new('CANCELLED', operation, 'cancelled before spawn') if cancel&.call
      input_r, input_w = IO.pipe
      output_r, output_w = IO.pipe
      error_r, error_w = IO.pipe
      pipes = [input_r, input_w, output_r, output_w, error_r, error_w]
      pipes.each(&:binmode)
      pid = nil
      status = nil
      output = ''.b
      diagnostic = ''.b
      begin
        # Explicit [executable, argv0] form guarantees no shell, even with spaces.
        pid = Process.spawn(environment, [@worker, @worker], in: input_r, out: output_w, err: error_w, unsetenv_others: true, pgroup: true, close_others: true)
        [input_r, output_w, error_w].each(&:close)
        readers = [output_r, error_r]
        offset = 0
        until readers.empty? && input_w.closed? && status
          raise Error.new('CANCELLED', operation, 'worker call cancelled') if cancel&.call
          raise Error.new('RENDER_TIMEOUT', operation, 'worker deadline exceeded') if now >= deadline
          ready = IO.select(readers, input_w.closed? ? [] : [input_w], nil, [[0.02, deadline - now].min, 0].max)
          if ready
            ready[0].each do |io|
              data = io.read_nonblock(16 * 1024, exception: false)
              if data.nil?
                readers.delete(io); io.close
              elsif data != :wait_readable
                if io == output_r
                  output << data
                  fail_io(operation, 'worker output exceeds response limit') if output.bytesize > Limits::MAX_PDF_BYTES + HEADER_CAP + 4
                  if output.bytesize >= 4
                    length = output.unpack1('N')
                    fail_io(operation, 'invalid frame header length') unless length.between?(1, HEADER_CAP)
                  end
                else
                  diagnostic << data.byteslice(0, [STDERR_CAP - diagnostic.bytesize, 0].max)
                end
              end
            end
            ready[1].each do |io|
              begin
                count = io.write_nonblock(request.byteslice(offset, 16 * 1024), exception: false)
                offset += count if count.is_a?(Integer)
                io.close if offset == request.bytesize
              rescue Errno::EPIPE
                io.close
              end
            end
          end
          # Do not reap the leader while descendants still hold pipes: cleanup
          # retains the owned process-group identity until their streams close.
          if readers.empty? && input_w.closed? && !status
            exited = Process.waitpid2(pid, Process::WNOHANG)
            status = exited[1] if exited
          end
        end
        fail_io(operation, "worker exited #{status.exitstatus}: #{diagnostic.force_encoding('UTF-8').scrub}") unless status.success?
        parse_frame(output, expected_kind, operation)
      rescue JSON::GeneratorError, ArgumentError => error
        invalid(operation, error.message)
      rescue SystemCallError, IOError => error
        fail_io(operation, error.message)
      ensure
        pipes.each { |io| io.close unless io.closed? }
        if pid
          # A surviving descendant retains the owned process-group id even if
          # its leader has exited. Close it on success as well as cancellation.
          begin
            Process.kill('TERM', -pid)
            limit = now + 0.1
            sleep(0.005) while now < limit
            begin Process.kill('KILL', -pid); rescue Errno::ESRCH; end
          rescue Errno::ESRCH
          end
          begin Process.waitpid(pid) unless status; rescue Errno::ECHILD; end
        end
      end
    end

    def parse_frame(bytes, expected_kind, operation)
      fail_io(operation, 'truncated frame prefix') if bytes.bytesize < 4
      header_length = bytes.unpack1('N')
      fail_io(operation, 'invalid frame header length') unless header_length.between?(1, HEADER_CAP) && bytes.bytesize >= 4 + header_length
      header = JSON.parse(bytes.byteslice(4, header_length).force_encoding('UTF-8'))
      fail_io(operation, 'frame header is not an object') unless header.is_a?(Hash)
      if header['ok'] == false
        fail_io(operation, 'error frame has no typed diagnostic') unless %w[code operation message].all? { |key| header[key].is_a?(String) }
        fail_io(operation, 'error frame has trailing bytes') unless bytes.bytesize == 4 + header_length
        raise Error.new(header['code'], header['operation'], header['message'])
      end
      fail_io(operation, 'frame result kind mismatch') unless header['ok'] == true && header['kind'] == expected_kind
      length = header['payloadLength']
      fail_io(operation, 'invalid frame payload length') unless length.is_a?(Integer) && length.between?(0, Limits::MAX_PDF_BYTES) && bytes.bytesize == 4 + header_length + length
      payload = bytes.byteslice(4 + header_length, length)
      if expected_kind == 'pdf'
        fail_io(operation, 'worker returned invalid PDF bytes') unless payload.start_with?('%PDF-')
        payload
      else
        result = JSON.parse(payload.force_encoding('UTF-8'))
        fail_io(operation, 'JSON result must be an object') unless result.is_a?(Hash)
        result
      end
    rescue JSON::ParserError, EncodingError => error
      fail_io(operation, "invalid JSON frame: #{error.message}")
    end
  end
end
