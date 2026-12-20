# Necessity: Ruby stdlib SDK contracts. Generated from the neutral job schema by inline-pdf-limits.script.ts. DO NOT EDIT.
module YamPdf
  module Limits
    CONTRACT_VERSION = 0
    MAX_INPUTS = 64
    MAX_PDF_BYTES = 33554432
    MAX_AGGREGATE_BYTES = 134217728
    MAX_REQUEST_BYTES = 201326592
    MAX_FILE_MERGE_INPUTS = 200000
    FILE_MERGE_DEADLINE_MS = 600000
    FILE_MERGE_TRANSPORT_GRACE_MS = 5000
    MAX_INLINE_REPEAT_COUNT = 100000
    RENDER_OPERATIONS = ['render', 'renderBatch', 'repeat'].freeze
  end
end
