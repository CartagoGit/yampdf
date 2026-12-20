package io.yampdf;

import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.time.Duration;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import tools.jackson.core.json.JsonFactory;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonGenerator;
import tools.jackson.core.JsonToken;
import tools.jackson.core.ObjectReadContext;
import tools.jackson.core.ObjectWriteContext;
import tools.jackson.core.StreamReadConstraints;
import tools.jackson.core.StreamReadFeature;

/** One bounded, one-shot call to the installed worker. */
final class WorkerTransportService {
    static final int MAX_HEADER_BYTES = 64 * 1024;
    static final int MAX_PDF_OUTPUT_BYTES = 512 * 1024 * 1024;
    static final int MAX_INSPECTION_JSON_BYTES = 16 * 1024 * 1024;
    static final long PROCESS_REAP_RESERVE_MILLIS = 100;

    private static final JsonFactory HEADER_JSON = JsonFactory.builder()
        .streamReadConstraints(StreamReadConstraints.builder()
            .maxNestingDepth(8)
            .maxStringLength(MAX_HEADER_BYTES)
            .maxDocumentLength(MAX_HEADER_BYTES)
            .build())
        .build();
    private static final JsonFactory PAYLOAD_JSON = JsonFactory.builder()
        .streamReadConstraints(StreamReadConstraints.builder()
            .maxNestingDepth(32)
            .maxStringLength(MAX_INSPECTION_JSON_BYTES)
            .maxDocumentLength(MAX_INSPECTION_JSON_BYTES)
            .build())
        .build();

    private static final JsonFactory REQUEST_JSON = JsonFactory.builder()
        .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
        .streamReadConstraints(StreamReadConstraints.builder()
            .maxNestingDepth(128)
            .maxStringLength(InlinePdfLimitsConstant.MAX_REQUEST_BYTES)
            .maxDocumentLength(InlinePdfLimitsConstant.MAX_REQUEST_BYTES)
            .build())
        .build();

    private final String worker;

    WorkerTransportService(String worker) {
        this.worker = worker;
    }

    static JsonFactory jsonFactory() { return PAYLOAD_JSON; }
    static JsonFactory requestJsonFactory() { return REQUEST_JSON; }

    byte[] execute(String operation, String expectedKind, RequestWriter writer, Duration timeout) {
        long timeoutNanos = timeout.toNanos();
        long startedAt = System.nanoTime();
        long deadline = startedAt + timeoutNanos;
        Process process;
        try {
            String executable = worker == null ? WorkerProvisionService.provision(deadline).toString() : worker;
            if (deadline - System.nanoTime() <= 0) throw new YamPdfException("RENDER_TIMEOUT", operation, "worker provisioning exceeded the deadline");
            ProcessBuilder builder = new ProcessBuilder(executable);
            builder.environment().clear();
            builder.environment().putAll(WorkerEnvironmentConstant.filteredEnvironment());
            process = builder.start();
        } catch (IOException error) {
            throw new YamPdfException("ENGINE_UNAVAILABLE", operation, "native worker could not be started", error);
        }

        ExecutorService pipes = Executors.newFixedThreadPool(3);
        Future<byte[]> stdout = pipes.submit(() -> readFrame(process.getInputStream(), operation, expectedKind));
        Future<?> stderr = pipes.submit(() -> { drain(process.getErrorStream()); return null; });
        Future<?> stdin = pipes.submit(() -> { writeRequest(process.getOutputStream(), writer); return null; });
        try {
            if (!process.waitFor(remainingNanos(deadline), TimeUnit.NANOSECONDS)) {
                throw timeout(operation, process);
            }
            awaitTask(stdin, deadline);
            awaitTask(stderr, deadline);
            if (process.exitValue() != 0) {
                throw new YamPdfException("IO_ERROR", operation,
                    "native worker exited with status " + process.exitValue());
            }
            return awaitBytes(stdout, deadline);
        } catch (YamPdfException error) {
            throw error;
        } catch (TimeoutException error) {
            throw timeout(operation, process);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new YamPdfException("CANCELLED", operation, "native worker call was interrupted", error);
        } catch (ExecutionException error) {
            Throwable cause = rootCause(error);
            if (cause instanceof RequestLimitException) {
                throw invalid(operation, "worker request exceeds the contract request byte limit");
            }
            if (cause instanceof YamPdfException workerError) throw workerError;
            throw new YamPdfException("IO_ERROR", operation, "native worker pipe failed", cause);
        } finally {
            if (process.isAlive()) process.destroyForcibly();
            closeQuietly(process.getOutputStream());
            closeQuietly(process.getInputStream());
            closeQuietly(process.getErrorStream());
            stdin.cancel(true);
            stdout.cancel(true);
            stderr.cancel(true);
            pipes.shutdownNow();
            try {
                long remaining = deadline - System.nanoTime();
                if (remaining > 0) pipes.awaitTermination(Math.min(remaining, TimeUnit.MILLISECONDS.toNanos(100)), TimeUnit.NANOSECONDS);
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
            }
        }
    }

    private static void writeRequest(OutputStream stream, RequestWriter writer) throws IOException {
        try (stream) {
            BoundedRequestOutput bounded = new BoundedRequestOutput(stream, InlinePdfLimitsConstant.MAX_REQUEST_BYTES);
            try (JsonGenerator generator = PAYLOAD_JSON.createGenerator(ObjectWriteContext.empty(), bounded)) {
                writer.write(generator);
                generator.flush();
            }
            stream.write('\n');
            stream.flush();
        }
    }

    @FunctionalInterface
    interface RequestWriter { void write(JsonGenerator generator) throws IOException; }

    private static final class BoundedRequestOutput extends OutputStream {
        private final OutputStream target;
        private final int limit;
        private int count;

        BoundedRequestOutput(OutputStream target, int limit) {
            this.target = target;
            this.limit = limit;
        }

        @Override public void write(int value) throws IOException {
            if (count >= limit) throw new RequestLimitException();
            target.write(value);
            count++;
        }

        @Override public void write(byte[] buffer, int offset, int length) throws IOException {
            if (length > limit - count) throw new RequestLimitException();
            target.write(buffer, offset, length);
            count += length;
        }

        @Override public void flush() throws IOException { target.flush(); }
        @Override public void close() throws IOException { flush(); }
    }

    private static final class RequestLimitException extends IOException { }

    private static void drain(InputStream stream) throws IOException {
        byte[] chunk = new byte[8192];
        while (stream.read(chunk) != -1) { /* discard bounded chunks while preventing pipe backpressure */ }
    }

    private static byte[] awaitBytes(Future<byte[]> future, long deadline) throws InterruptedException, ExecutionException, TimeoutException {
        return future.get(remainingNanos(deadline), TimeUnit.NANOSECONDS);
    }

    private static void awaitTask(Future<?> future, long deadline) throws InterruptedException, ExecutionException, TimeoutException {
        future.get(remainingNanos(deadline), TimeUnit.NANOSECONDS);
    }

    private static long remainingNanos(long deadline) throws TimeoutException {
        long remaining = deadline - System.nanoTime();
        if (remaining <= 0) throw new TimeoutException("native worker deadline elapsed");
        return remaining;
    }

    private static YamPdfException timeout(String operation, Process process) {
        process.destroyForcibly();
        closeQuietly(process.getOutputStream());
        closeQuietly(process.getInputStream());
        closeQuietly(process.getErrorStream());
        boolean reaped = false;
        try {
            reaped = process.waitFor(PROCESS_REAP_RESERVE_MILLIS, TimeUnit.MILLISECONDS);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
        }
        String cleanup = reaped
            ? "process reaped within " + PROCESS_REAP_RESERVE_MILLIS + "ms cleanup reserve"
            : "forced termination requested; process still running after " + PROCESS_REAP_RESERVE_MILLIS + "ms cleanup reserve";
        return new YamPdfException("RENDER_TIMEOUT", operation,
            "native worker exceeded the configured operation deadline; " + cleanup);
    }

    private static byte[] readFrame(InputStream stdout, String operation, String expectedKind) throws IOException {
        DataInputStream input = new DataInputStream(stdout);
        int headerLength;
        try {
            headerLength = input.readInt();
        } catch (IOException error) {
            throw io(operation, "truncated frame header length");
        }
        if (headerLength < 2 || headerLength > MAX_HEADER_BYTES) {
            throw rejectFrame(input, operation, "invalid frame header size");
        }
        byte[] headerBytes = input.readNBytes(headerLength);
        if (headerBytes.length != headerLength) throw io(operation, "truncated frame header");
        FrameHeader header;
        try {
            header = parseHeader(headerBytes, operation);
        } catch (YamPdfException error) {
            closeQuietly(input);
            throw error;
        }
        if (!header.ok) {
            if (input.read() != -1 || header.code.isEmpty() || header.operation.isEmpty() || header.message.isEmpty()) {
                throw rejectFrame(input, operation, "invalid worker diagnostic frame");
            }
            throw new YamPdfException(header.code, header.operation, header.message);
        }
        int outputLimit = switch (expectedKind) {
            case "pdf" -> MAX_PDF_OUTPUT_BYTES;
            case "json" -> MAX_INSPECTION_JSON_BYTES;
            default -> throw io(operation, "unsupported worker frame kind");
        };
        if (!expectedKind.equals(header.kind) || header.payloadLength < 0 || header.payloadLength > outputLimit) {
            throw rejectFrame(input, operation, "unexpected frame kind or payload size");
        }
        byte[] payload = new byte[(int) header.payloadLength];
        try {
            input.readFully(payload);
        } catch (EOFException error) {
            throw io(operation, "truncated worker payload or trailing frame data");
        }
        if (input.read() != -1) throw rejectFrame(input, operation, "trailing worker frame data");
        if ("json".equals(expectedKind)) validateJsonPayload(payload, operation);
        return payload;
    }

    private static YamPdfException rejectFrame(InputStream input, String operation, String message) {
        closeQuietly(input); // Stop a malformed or oversized producer from blocking on a full pipe.
        return io(operation, message);
    }

    private static FrameHeader parseHeader(byte[] bytes, String operation) {
        boolean ok = false;
        boolean hasOk = false;
        String kind = "";
        String code = "";
        String workerOperation = "";
        String message = "";
        long payloadLength = -1;
        try (JsonParser parser = HEADER_JSON.createParser(ObjectReadContext.empty(), bytes)) {
            if (parser.nextToken() != JsonToken.START_OBJECT) throw io(operation, "frame header is not a JSON object");
            JsonToken token;
            while ((token = parser.nextToken()) != JsonToken.END_OBJECT) {
                if (token != JsonToken.PROPERTY_NAME) throw io(operation, "malformed frame header");
                String name = parser.currentName();
                token = parser.nextToken();
                if (token == null) throw io(operation, "malformed frame header");
                switch (name) {
                    case "ok" -> {
                        if (hasOk) throw io(operation, "frame header has duplicate ok flag");
                        if (token != JsonToken.VALUE_TRUE && token != JsonToken.VALUE_FALSE) throw io(operation, "frame header has invalid ok flag");
                        hasOk = true;
                        ok = token == JsonToken.VALUE_TRUE;
                    }
                    case "kind" -> { if (token == JsonToken.VALUE_STRING) kind = parser.getString(); }
                    case "code" -> { if (token == JsonToken.VALUE_STRING) code = parser.getString(); }
                    case "operation" -> { if (token == JsonToken.VALUE_STRING) workerOperation = parser.getString(); }
                    case "message" -> { if (token == JsonToken.VALUE_STRING) message = parser.getString(); }
                    case "payloadLength" -> {
                        if (token != JsonToken.VALUE_NUMBER_INT) throw io(operation, "frame header has invalid payload length");
                        payloadLength = parser.getLongValue();
                    }
                    default -> parser.skipChildren();
                }
            }
            if (!hasOk) throw io(operation, "frame header is missing ok flag");
            if (parser.nextToken() != null) throw io(operation, "frame header contains trailing JSON");
        } catch (YamPdfException error) {
            throw error;
        } catch (Exception error) {
            throw new YamPdfException("IO_ERROR", operation, "frame header is not valid JSON", error);
        }
        return new FrameHeader(ok, kind, payloadLength, code, workerOperation, message);
    }

    private static void validateJsonPayload(byte[] payload, String operation) {
        try (JsonParser parser = PAYLOAD_JSON.createParser(ObjectReadContext.empty(), payload)) {
            if (parser.nextToken() != JsonToken.START_OBJECT) throw io(operation, "worker JSON payload is not an object");
            JsonToken token;
            int depth = 1;
            while ((token = parser.nextToken()) != null) {
                if (token == JsonToken.START_OBJECT || token == JsonToken.START_ARRAY) depth++;
                if (token == JsonToken.END_OBJECT || token == JsonToken.END_ARRAY) depth--;
                if (depth == 0) break;
            }
            if (depth != 0 || parser.nextToken() != null) throw io(operation, "worker JSON payload is truncated or contains trailing data");
        } catch (YamPdfException error) {
            throw error;
        } catch (Exception error) {
            throw new YamPdfException("IO_ERROR", operation, "worker JSON payload is invalid", error);
        }
    }

    private static Throwable rootCause(Throwable error) {
        Throwable current = error;
        while (current.getCause() != null && current.getCause() != current) current = current.getCause();
        return current;
    }

    private static void closeQuietly(AutoCloseable closeable) {
        try { closeable.close(); } catch (Exception ignored) { }
    }

    private static YamPdfException invalid(String operation, String message) {
        return new YamPdfException("INVALID_INPUT", operation, message);
    }

    private static YamPdfException io(String operation, String message) {
        return new YamPdfException("IO_ERROR", operation, message);
    }

    private record FrameHeader(boolean ok, String kind, long payloadLength, String code, String operation, String message) { }
}
