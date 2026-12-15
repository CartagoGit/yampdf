<?php
declare(strict_types=1);

namespace YamPdf;

/** Necessity: standalone PHP SDK limits. Generated from the neutral job schema by inline-pdf-limits.script.ts. */
final class InlinePdfLimitsConstant
{
    public const MAX_INPUTS = 64;
    public const MAX_DECODED_PDF_BYTES = 33554432;
    public const MAX_AGGREGATE_DECODED_BYTES = 134217728;
    public const FILE_MERGE_DEADLINE_MS = 600000;
    public const FILE_MERGE_TRANSPORT_GRACE_MS = 5000;
    public const MAX_SIGNATURE_TRUST_ANCHORS = 16;
    public const MAX_SIGNATURE_TRUST_ANCHOR_PEM_BYTES = 65536;
    public const MAX_SIGNATURE_AGGREGATE_TRUST_ANCHOR_PEM_BYTES = 262144;
    public const MAX_SIGNATURE_PATH_BYTES = 4096;
    public const RENDER_OPERATIONS = ['render', 'renderBatch', 'repeat'];
}
