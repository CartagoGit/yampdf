# frozen_string_literal: true

module YamPdf
  class Error < StandardError
    attr_reader :code, :operation

    def initialize(code, operation, message)
      @code = code
      @operation = operation
      super(message)
    end
  end

  class Client
    def initialize(worker: nil, engine: nil, timeout: 120)
      @worker = worker
      @engine = engine
      @timeout = timeout
    end

    # Execute a versioned neutral job using the shared Rust worker.
    # A split with multiple ranges returns PDFs in range order. For render,
    # repeat or renderBatch with includeImageEvidence, or an inputsBase64
    # merge with includeInspection, unpack the result as pdf, metadata.
    def execute(job)
      require_relative 'worker_service'
      WorkerService.call(job, worker: @worker, engine: @engine, timeout: @timeout).value
    end

    def render(document)
      pdf(neutral('render', document))
    end

    def render_batch(documents)
      raise Error.new('INVALID_INPUT', 'renderBatch', 'Expected a document array') unless documents.is_a?(Array)

      pdf(neutral('renderBatch', documents: documents.map { |document| neutral('render', document) }))
    end

    def repeat(source:, count:)
      pdf(neutral('repeat', source).merge('repeat' => { 'count' => count }))
    end

    def merge(inputs)
      pdf(neutral('merge', inputs: inputs))
    end

    def inspect_pdf(path, include_catalog: false)
      job = neutral('inspect', inputs: [path], includeCatalog: include_catalog)
      require_relative 'worker_service'
      response = WorkerService.call(job, worker: @worker, engine: @engine, timeout: @timeout)
      if response.kind != 'json' || !response.value.is_a?(Hash)
        raise Error.new('IO_ERROR', 'inspect', 'Worker returned an invalid inspection result')
      end
      response.value
    end

    private

    def neutral(operation, fields = {})
      raise Error.new('INVALID_INPUT', operation, 'Expected a job hash') unless fields.is_a?(Hash)

      fields.transform_keys(&:to_s).merge('contractVersion' => CONTRACT_VERSION, 'operation' => operation)
    end

    def pdf(job)
      sources = job['operation'] == 'renderBatch' ? job.fetch('documents') : [job]
      if sources.any? { |source| source['includeImageEvidence'] == true }
        raise Error.new('INVALID_INPUT', job['operation'], 'Use execute for image evidence')
      end
      if job.key?('outputPath')
        raise Error.new('INVALID_INPUT', job['operation'], 'Use execute for file-backed results')
      end
      require_relative 'worker_service'
      response = WorkerService.call(job, worker: @worker, engine: @engine, timeout: @timeout)
      if response.kind != 'pdf' || !response.value.start_with?('%PDF-')
        raise Error.new('IO_ERROR', job['operation'], 'Worker returned an invalid PDF')
      end
      response.value
    end
  end

  def self.render(document)
    Client.new.render(document)
  end
end
