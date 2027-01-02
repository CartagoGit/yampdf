# frozen_string_literal: true

require 'json'
require 'rbconfig'
require_relative 'worker_environment_constant'

module YamPdf
  module WorkerService
    Frame = Struct.new(:kind, :value)
    HEADER_LIMIT = 64 * 1024
    OUTPUT_LIMIT = 256 * 1024 * 1024
    STDERR_LIMIT = 4096
    IO_CHUNK = 64 * 1024
    WINDOWS = /mswin|mingw/.match?(RbConfig::CONFIG.fetch('host_os', ''))

    module_function

    def call(job, worker:, engine:, timeout:)
      unless timeout.is_a?(Numeric) && timeout.finite? && timeout.positive?
        raise Error.new('INVALID_INPUT', 'worker', 'Timeout must be a positive finite number of seconds')
      end
      raise Error.new('INVALID_INPUT', 'worker', 'Expected a job hash') unless job.is_a?(Hash)

      job = job.transform_keys(&:to_s)
      payload = JSON.generate(job)
      raise Error.new('INVALID_INPUT', 'worker', 'Worker request exceeds the byte limit') if payload.bytesize > OUTPUT_LIMIT

      keys = WORKER_KEYS
      keys = keys + [SIGNING_KEY] if job['operation'] == SIGNING_OPERATION
      environment = keys.each_with_object({}) { |key, result| result[key] = ENV[key] if ENV.key?(key) }
      environment['YAMPDF_ENGINE'] = File.expand_path(engine) if engine
      path = worker_path(worker)
      run(path, environment, payload, Float(timeout), response_kinds(job))
    rescue JSON::GeneratorError => error
      raise Error.new('INVALID_INPUT', 'worker', 'Worker request cannot be serialized as JSON'), cause: error
    end

    def response_kinds(job)
      case job['operation']
      when 'split'
        ranges = job['ranges']
        return Array.new(ranges.is_a?(Array) && !ranges.empty? ? ranges.length : 1, 'pdf')
      when 'render', 'renderBatch', 'repeat'
        return %w[pdf json] if job['includeImageEvidence'] == true
      when 'merge'
        return %w[pdf json] if job.key?('inputsBase64') && job['includeInspection'] == true
      end
      [nil]
    end

    def worker_path(override)
      path = override || ENV['YAMPDF_WORKER']
      if path && !path.empty?
        absolute = File.expand_path(path)
        unless File.file?(absolute)
          raise Error.new('ENGINE_UNAVAILABLE', 'worker', 'Configured YAMPDF_WORKER is not a regular file')
        end
        return absolute
      end

      require_relative 'worker_assets_service'
      WorkerAssetsService.provision
    end

    def run(path, environment, payload, timeout, expected_kinds = [nil])
      pipes = []
      input, writer = IO.pipe
      pipes.push(input, writer)
      output, child_output = IO.pipe
      pipes.push(output, child_output)
      errors, child_errors = IO.pipe
      pipes.push(errors, child_errors)
      pipes.each(&:binmode)
      options = { in: input, out: child_output, err: child_errors, unsetenv_others: true, close_others: true }
      options[:pgroup] = true unless WINDOWS
      deadline = monotonic + timeout
      begin
        pid = Process.spawn(environment, [path, path], **options)
      rescue SystemCallError => error
        raise Error.new('ENGINE_UNAVAILABLE', 'worker', 'Could not start the native worker'), cause: error
      end
      [input, child_output, child_errors].each(&:close)
      stdout, stderr = pump(writer, output, errors, payload, deadline)
      until (status = Process.waitpid2(pid, Process::WNOHANG)&.last)
        sleep([0.01, remaining(deadline)].min)
      end
      pid = nil
      unless status.success?
        diagnostic = stderr.force_encoding(Encoding::UTF_8).scrub
        raise Error.new('IO_ERROR', 'worker', "Native worker exited with failure: #{diagnostic}")
      end

      frames = parse_frames(stdout, expected_kinds)
      frames.length == 1 ? frames.first : Frame.new('sequence', frames.map(&:value))
    rescue Errno::ECHILD => error
      pid = nil
      raise Error.new('IO_ERROR', 'worker', 'Native worker exit status is unavailable'), cause: error
    rescue SystemCallError, IOError => error
      raise Error.new('IO_ERROR', 'worker', 'Native worker transport failed'), cause: error
    ensure
      pipes&.each { |pipe| pipe.close unless pipe.closed? }
      terminate(pid) if pid
    end

    def pump(writer, output, errors, payload, deadline)
      stdout = ''.b
      stderr = ''.b
      readers = [output, errors]
      offset = 0
      until readers.empty? && writer.closed?
        ready = IO.select(readers, writer.closed? ? [] : [writer], [], remaining(deadline))
        next unless ready

        ready[0].each do |pipe|
          chunk = pipe.read_nonblock(IO_CHUNK, exception: false)
          if chunk.nil?
            readers.delete(pipe)
          elsif chunk.is_a?(String)
            if pipe == output
              if stdout.bytesize + chunk.bytesize > OUTPUT_LIMIT
                raise Error.new('IO_ERROR', 'worker', 'Worker response exceeds the byte limit')
              end
              stdout << chunk
            elsif stderr.bytesize < STDERR_LIMIT
              stderr << chunk.byteslice(0, STDERR_LIMIT - stderr.bytesize)
            end
          end
        end
        next if ready[1].empty?

        begin
          written = writer.write_nonblock(payload.byteslice(offset, IO_CHUNK), exception: false)
          offset += written if written.is_a?(Integer)
          writer.close if offset == payload.bytesize
        rescue Errno::EPIPE
          writer.close
        end
      end
      [stdout, stderr]
    end

    def terminate(pid)
      begin
        # The worker has not been reaped. The private process group still has its original identity.
        Process.kill('KILL', WINDOWS ? pid : -pid)
      rescue Errno::ESRCH
        # The worker stopped before cleanup reached it.
      ensure
        begin
          Process.wait(pid)
        rescue Errno::ECHILD
          # A host process handler already reaped the worker.
        end
      end
    end

    def monotonic
      Process.clock_gettime(Process::CLOCK_MONOTONIC)
    end

    def remaining(deadline)
      seconds = deadline - monotonic
      raise Error.new('RENDER_TIMEOUT', 'worker', 'Native worker exceeded its deadline') unless seconds.positive?

      seconds
    end

    def parse_frame(bytes)
      parse_frames(bytes, [nil]).first
    end

    def parse_frames(bytes, expected_kinds)
      invalid_frame if expected_kinds.empty?
      offset = 0
      frames = expected_kinds.map do |expected_kind|
        invalid_frame if bytes.bytesize - offset < 4
        size = bytes.byteslice(offset, 4).unpack1('N')
        offset += 4
        invalid_frame unless size.between?(1, HEADER_LIMIT) && bytes.bytesize - offset >= size
        header = JSON.parse(bytes.byteslice(offset, size))
        offset += size
        invalid_frame unless header.is_a?(Hash)
        if header['ok'] == false
          diagnostic = header.values_at('code', 'operation', 'message')
          invalid_frame unless offset == size + 4 && offset == bytes.bytesize && diagnostic.all? { |part| part.is_a?(String) }
          raise Error.new(*diagnostic)
        end
        kind, length = header.values_at('kind', 'payloadLength')
        invalid_frame unless header['ok'] == true && %w[pdf json].include?(kind) && (!expected_kind || kind == expected_kind)
        invalid_frame unless length.is_a?(Integer) && length.between?(0, bytes.bytesize - offset)
        payload = bytes.byteslice(offset, length)
        offset += length
        value = kind == 'json' ? JSON.parse(payload) : payload
        invalid_frame if expected_kind == 'json' && !value.is_a?(Hash)
        invalid_frame if expected_kind == 'pdf' && !value.start_with?('%PDF-')
        Frame.new(kind, value)
      end
      invalid_frame unless offset == bytes.bytesize
      frames
    rescue JSON::ParserError
      invalid_frame
    end

    def invalid_frame
      raise Error.new('IO_ERROR', 'worker', 'Invalid native worker response frame')
    end
  end
end
