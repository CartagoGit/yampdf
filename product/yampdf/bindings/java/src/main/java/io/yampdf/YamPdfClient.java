package io.yampdf;

import java.net.URISyntaxException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

import tools.jackson.core.JsonGenerator;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.core.ObjectReadContext;

/** Local Java client for YamPdf's installed native worker. */
public final class YamPdfClient {
    private static final Duration DEFAULT_TIMEOUT = Duration.ofMinutes(2);
    private static final String WORKER_FILENAME = System.getProperty("os.name", "").startsWith("Windows")
        ? "yampdf-worker.exe"
        : "yampdf-worker";
    private final WorkerTransportService transport;
    private final Duration timeout;
    private final Duration fileMergeTimeoutOverride;

    /** Resolves the worker from YAMPDF_WORKER, YAMPDF_HOME, or beside this SDK artifact. */
    public YamPdfClient() {
        this(null, DEFAULT_TIMEOUT, false);
    }

    /**
     * Uses the default operation timeout.
     * @param workerPath executable path, or null to use automatic discovery
     */
    public YamPdfClient(Path workerPath) {
        this(workerPath, DEFAULT_TIMEOUT, false);
    }

    /**
     * Uses one total deadline per call.
     * @param workerPath executable path, or null to use automatic discovery
     * @param timeout positive deadline for a worker call
     */
    public YamPdfClient(Path workerPath, Duration timeout) {
        this(workerPath, timeout, true);
    }

    private YamPdfClient(Path workerPath, Duration timeout, boolean explicitTimeout) {
        this.timeout = requireTimeout(timeout);
        this.fileMergeTimeoutOverride = explicitTimeout ? this.timeout : null;
        Path resolvedWorker = resolveWorker(workerPath);
        this.transport = new WorkerTransportService(resolvedWorker == null ? null : resolvedWorker.toString());
    }

    /**
     * Renders one HTML document from the neutral render fields JSON object.
     * @param fieldsJson neutral render fields encoded as a JSON object
     * @return the rendered PDF bytes
     */
    public byte[] render(String fieldsJson) {
        return renderOperation("render", fieldsJson);
    }

    /**
     * Renders and merges an ordered documents array from the neutral batch fields JSON object.
     * @param fieldsJson neutral batch fields encoded as a JSON object
     * @return the merged PDF bytes in document order
     */
    public byte[] renderBatch(String fieldsJson) {
        return renderOperation("renderBatch", fieldsJson);
    }

    /**
     * Repeats one HTML source using the neutral repeat fields JSON object.
     * @param fieldsJson neutral repeat fields encoded as a JSON object
     * @return the repeated PDF bytes
     */
    public byte[] repeat(String fieldsJson) {
        return renderOperation("repeat", fieldsJson);
    }

    /**
     * Executes an exact neutral render, renderBatch or repeat job with its explicit contract version.
     * @param jobJson complete neutral job encoded as a JSON object
     * @return the resulting PDF bytes
     */
    public byte[] renderNeutral(String jobJson) {
        return renderOperation(null, jobJson);
    }

    private byte[] renderOperation(String expectedOperation, String fieldsJson) {
        String operation = validateRenderJson(expectedOperation, fieldsJson);
        return transport.execute(operation, "pdf", generator -> writeRenderJson(generator, operation, fieldsJson), timeout);
    }

    /** Validate the caller's immutable JSON before starting a worker or writing any bytes. */
    private static String validateRenderJson(String expectedOperation, String fieldsJson) {
        String label = expectedOperation == null ? "renderNeutral" : expectedOperation;
        if (fieldsJson == null || fieldsJson.isEmpty() || fieldsJson.length() > InlinePdfLimitsConstant.MAX_REQUEST_BYTES) {
            throw invalid(label, "render fields must be a non-empty JSON object within the request limit");
        }
        try (JsonParser parser = WorkerTransportService.requestJsonFactory().createParser(ObjectReadContext.empty(), fieldsJson)) {
            if (parser.nextToken() != JsonToken.START_OBJECT) throw invalid(label, "render fields must be a JSON object");
            String declaredOperation = null;
            boolean versionSeen = false;
            boolean largeRepeat = false;
            JsonToken token;
            while ((token = parser.nextToken()) == JsonToken.PROPERTY_NAME) {
                String name = parser.currentName();
                JsonToken value = parser.nextToken();
                if ("contractVersion".equals(name)) {
                    if (value != JsonToken.VALUE_NUMBER_INT || parser.getIntValue() != InlinePdfLimitsConstant.CONTRACT_VERSION) {
                        throw invalid(label, "contractVersion must match the installed worker contract");
                    }
                    versionSeen = true;
                } else if ("operation".equals(name)) {
                    if (value != JsonToken.VALUE_STRING) throw invalid(label, "operation must be a string");
                    declaredOperation = parser.getString();
                } else if ("repeat".equals(name) && value == JsonToken.START_OBJECT) {
                    largeRepeat = readLargeRepeatFlag(parser, label);
                } else {
                    parser.skipChildren();
                }
            }
            if (token != JsonToken.END_OBJECT || parser.nextToken() != null) throw invalid(label, "render fields must contain exactly one JSON object");
            if (expectedOperation == null && (!versionSeen || declaredOperation == null)) {
                throw invalid(label, "neutral rendering requires an explicit contractVersion and operation");
            }
            if (expectedOperation != null && declaredOperation != null && !expectedOperation.equals(declaredOperation)) {
                throw invalid(label, "operation does not match the requested render method");
            }
            String operation = expectedOperation == null ? declaredOperation : expectedOperation;
            if (!"render".equals(operation) && !"renderBatch".equals(operation) && !"repeat".equals(operation)) {
                throw invalid(label, "unsupported neutral render operation");
            }
            if ("repeat".equals(operation) && largeRepeat) {
                throw invalid(operation, "PDF-returning repeat does not support repeat.allowLargeOutput; that mode returns a file receipt");
            }
            return operation;
        } catch (YamPdfException error) {
            throw error;
        } catch (Exception error) {
            throw invalid(label, "render fields contain invalid JSON or exceed parser limits");
        }
    }

    private static boolean readLargeRepeatFlag(JsonParser parser, String operation) {
        boolean large = false;
        JsonToken token;
        while ((token = parser.nextToken()) == JsonToken.PROPERTY_NAME) {
            String name = parser.currentName();
            JsonToken value = parser.nextToken();
            if ("allowLargeOutput".equals(name)) large = value == JsonToken.VALUE_TRUE;
            parser.skipChildren();
        }
        if (token != JsonToken.END_OBJECT) throw invalid(operation, "repeat fields must be a JSON object");
        return large;
    }

    /** Use the existing bounded request generator and preserve neutral numbers without rounding. */
    private static void writeRenderJson(JsonGenerator generator, String operation, String fieldsJson) throws IOException {
        try (JsonParser parser = WorkerTransportService.requestJsonFactory().createParser(ObjectReadContext.empty(), fieldsJson)) {
            parser.nextToken();
            generator.writeStartObject();
            generator.writeNumberProperty("contractVersion", InlinePdfLimitsConstant.CONTRACT_VERSION);
            generator.writeStringProperty("operation", operation);
            while (parser.nextToken() == JsonToken.PROPERTY_NAME) {
                String name = parser.currentName();
                if ("contractVersion".equals(name) || "operation".equals(name)) {
                    parser.nextToken();
                    parser.skipChildren();
                } else {
                    generator.copyCurrentStructureExact(parser);
                }
            }
            generator.writeEndObject();
        }
    }

    /**
     * Merges in-memory PDFs in the supplied order.
     * @param inputs PDF bytes read synchronously before return
     * @return merged PDF bytes
     */
    public byte[] mergeBytes(List<byte[]> inputs) {
        if (inputs == null || inputs.isEmpty() || inputs.size() > InlinePdfLimitsConstant.MAX_INPUTS) {
            throw invalid("merge", "inputsBase64 must hold 1 to " + InlinePdfLimitsConstant.MAX_INPUTS + " PDFs");
        }
        List<byte[]> snapshot = new ArrayList<>(inputs);
        long total = 0;
        for (int index = 0; index < snapshot.size(); index++) {
            byte[] pdf = snapshot.get(index);
            if (pdf == null || pdf.length == 0 || pdf.length > InlinePdfLimitsConstant.MAX_PDF_BYTES) {
                throw invalid("merge", "inputsBase64[" + index + "] must hold 1 to " + InlinePdfLimitsConstant.MAX_PDF_BYTES + " decoded bytes");
            }
            total += pdf.length;
            if (total > InlinePdfLimitsConstant.MAX_AGGREGATE_BYTES) {
                throw invalid("merge", "inputsBase64[" + index + "] exceeds aggregateDecodedBytes ("
                    + InlinePdfLimitsConstant.MAX_AGGREGATE_BYTES + ")");
            }
        }
        return transport.execute("merge", "pdf", generator -> {
            generator.writeStartObject();
            generator.writeNumberProperty("contractVersion", InlinePdfLimitsConstant.CONTRACT_VERSION);
            generator.writeStringProperty("operation", "merge");
            generator.writeArrayPropertyStart("inputsBase64");
            for (byte[] pdf : snapshot) generator.writeBinary(pdf);
            generator.writeEndArray();
            generator.writeEndObject();
        }, timeout);
    }

    /**
     * Merges local PDF files in the supplied order.
     * @param inputs local paths read by the worker
     * @return merged PDF bytes
     */
    public byte[] merge(List<Path> inputs) {
        if (inputs == null || inputs.isEmpty()) throw invalid("merge", "inputs must be a non-empty list of PDF paths");
        List<String> paths = new ArrayList<>(inputs.size());
        for (int index = 0; index < inputs.size(); index++) {
            Path input = inputs.get(index);
            if (input == null || input.toString().isEmpty()) throw invalid("merge", "inputs[" + index + "] must be a non-empty path");
            paths.add(input.toString());
        }
        return transport.execute("merge", "pdf", generator -> {
            generator.writeStartObject();
            generator.writeNumberProperty("contractVersion", InlinePdfLimitsConstant.CONTRACT_VERSION);
            generator.writeStringProperty("operation", "merge");
            generator.writeArrayPropertyStart("inputs");
            for (String path : paths) generator.writeString(path);
            generator.writeEndArray();
            generator.writeEndObject();
        }, timeout);
    }

    /**
     * Merges local PDFs into a new destination without overwriting an existing file.
     * @param inputs local paths in output order
     * @param outputPath destination path published atomically by the worker
     * @return the worker's published path
     */
    public Path mergeFiles(List<Path> inputs, Path outputPath) {
        return mergeFiles(inputs, outputPath, false, InlinePdfLimitsConstant.FILE_MERGE_DEADLINE_MS);
    }

    /**
     * Merges ordered local PDFs into an atomic destination.
     * @param inputs local paths read by the worker in output order
     * @param outputPath local destination path
     * @param overwrite explicitly permit replacement of the destination
     * @param deadlineMs positive cooperative native deadline in milliseconds
     * @return the worker's published path
     */
    public Path mergeFiles(List<Path> inputs, Path outputPath, boolean overwrite, int deadlineMs) {
        final String operation = "mergeFiles";
        if (deadlineMs < 1 || deadlineMs > InlinePdfLimitsConstant.FILE_MERGE_DEADLINE_MS) {
            throw invalid(operation, "deadlineMs is outside the native file merge bounds");
        }
        if (outputPath == null || outputPath.toString().isEmpty()) {
            throw invalid(operation, "outputPath must be a non-empty local path");
        }
        if (inputs == null || inputs.isEmpty() || inputs.size() > InlinePdfLimitsConstant.MAX_FILE_MERGE_INPUTS) {
            throw invalid(operation, "filePaths must hold 1 to " + InlinePdfLimitsConstant.MAX_FILE_MERGE_INPUTS + " PDF paths");
        }
        List<String> paths = new ArrayList<>(inputs.size());
        int index = 0;
        for (Path input : inputs) {
            if (input == null || input.toString().isEmpty()) {
                throw invalid(operation, "filePaths[" + index + "] must be a non-empty local path");
            }
            paths.add(input.toString());
            index++;
        }
        Duration transportTimeout = fileMergeTimeoutOverride != null ? fileMergeTimeoutOverride
            : Duration.ofMillis((long) deadlineMs + InlinePdfLimitsConstant.FILE_MERGE_TRANSPORT_GRACE_MS);
        byte[] receipt = transport.execute(operation, "json", generator -> {
            generator.writeStartObject();
            generator.writeNumberProperty("contractVersion", InlinePdfLimitsConstant.CONTRACT_VERSION);
            generator.writeStringProperty("operation", operation);
            generator.writeArrayPropertyStart("filePaths");
            for (String path : paths) generator.writeString(path);
            generator.writeEndArray();
            generator.writeStringProperty("outputPath", outputPath.toString());
            generator.writeBooleanProperty("overwrite", overwrite);
            generator.writeNumberProperty("deadlineMs", deadlineMs);
            generator.writeEndObject();
        }, transportTimeout);
        return publishedPath(receipt, outputPath, operation);
    }

    private static Path publishedPath(byte[] receipt, Path requestedOutput, String operation) {
        try (JsonParser parser = WorkerTransportService.jsonFactory().createParser(ObjectReadContext.empty(), receipt)) {
            if (parser.nextToken() != JsonToken.START_OBJECT) {
                throw new YamPdfException("IO_ERROR", operation, "worker returned invalid file merge receipt");
            }
            String path = null;
            JsonToken token;
            while ((token = parser.nextToken()) == JsonToken.PROPERTY_NAME) {
                String field = parser.currentName();
                JsonToken value = parser.nextToken();
                if ("path".equals(field)) {
                    if (path != null || value != JsonToken.VALUE_STRING || parser.getString().isEmpty()) {
                        throw new YamPdfException("IO_ERROR", operation, "worker returned invalid published path");
                    }
                    path = parser.getString();
                }
                parser.skipChildren();
            }
            if (token != JsonToken.END_OBJECT || parser.nextToken() != null || path == null) {
                throw new YamPdfException("IO_ERROR", operation, "worker returned no valid published path");
            }
            if (java.io.File.separatorChar != '\\') return Path.of(path);
            String conventional = windowsReceiptPath(path);
            Path published = Path.of(conventional);
            if (!conventional.equals(path)) {
                Path requested = requestedOutput.toRealPath();
                if (!Files.isSameFile(published, requested)) {
                    throw new YamPdfException("IO_ERROR", operation, "worker published path does not identify the requested destination");
                }
            }
            return published;
        } catch (YamPdfException error) {
            throw error;
        } catch (Exception error) {
            throw new YamPdfException("IO_ERROR", operation, "worker returned invalid file merge receipt", error);
        }
    }

    /** Convert the native verbatim Windows string only at the Java NIO boundary. */
    static String windowsReceiptPath(String path) {
        if (path.startsWith("\\\\.\\")) throw new IllegalArgumentException("Windows device receipt path");
        if (!path.startsWith("\\\\?\\")) return path;
        String suffix = path.substring(4);
        boolean unc = suffix.regionMatches(true, 0, "UNC\\", 0, 4);
        boolean drive = suffix.length() >= 4 && Character.isLetter(suffix.charAt(0))
            && suffix.charAt(0) <= 127 && suffix.charAt(1) == ':' && suffix.charAt(2) == '\\';
        if (!unc && !drive) throw new IllegalArgumentException("unsupported Windows receipt namespace");
        String components = suffix.substring(unc ? 4 : 3);
        String[] parts = components.split("\\\\", -1);
        // An extended UNC destination must include a server, share, and file.
        if (unc && parts.length < 3) throw new IllegalArgumentException("incomplete Windows UNC receipt path");
        for (String part : parts) {
            if (part.isEmpty() || part.endsWith(".") || part.endsWith(" ")
                || part.chars().anyMatch(character -> character < 32 || "<>:\"/|?*".indexOf(character) >= 0)) {
                throw new IllegalArgumentException("ambiguous Windows receipt path component");
            }
        }
        return unc ? "\\\\" + components : suffix;
    }

    /**
     * Inspects one local PDF.
     * @param input local PDF path read by the worker
     * @return the worker's neutral inspection JSON
     */
    public String inspect(Path input) {
        return inspect(input, false);
    }

    /**
     * Inspects one local PDF with an optional bounded catalog inventory.
     * @param input local PDF path read by the worker
     * @param includeCatalog whether to include metadata, page labels, bookmarks, form names and attachment names
     * @return the worker's neutral inspection JSON
     */
    public String inspect(Path input, boolean includeCatalog) {
        if (input == null || input.toString().isEmpty()) throw invalid("inspect", "inputs[0] must be a non-empty path");
        String result = new String(transport.execute("inspect", "json", generator -> {
            generator.writeStartObject();
            generator.writeNumberProperty("contractVersion", InlinePdfLimitsConstant.CONTRACT_VERSION);
            generator.writeStringProperty("operation", "inspect");
            if (includeCatalog) generator.writeBooleanProperty("includeCatalog", true);
            generator.writeArrayPropertyStart("inputs");
            generator.writeString(input.toString());
            generator.writeEndArray();
            generator.writeEndObject();
        }, timeout), StandardCharsets.UTF_8);
        if (includeCatalog && !hasCatalog(result)) {
            throw new YamPdfException("UNSUPPORTED_CAPABILITY", "inspect", "the selected YamPdf worker does not return a catalog inventory; update the worker or use ordinary inspection");
        }
        return result;
    }

    private static boolean hasCatalog(String json) {
        try (JsonParser parser = WorkerTransportService.jsonFactory().createParser(ObjectReadContext.empty(), json)) {
            if (parser.nextToken() != JsonToken.START_OBJECT) return false;
            while (parser.nextToken() == JsonToken.PROPERTY_NAME) {
                String field = parser.currentName();
                JsonToken value = parser.nextToken();
                if ("catalog".equals(field)) return value == JsonToken.START_OBJECT;
                parser.skipChildren();
            }
            return false;
        } catch (Exception error) {
            throw new YamPdfException("IO_ERROR", "inspect", "worker returned invalid inspection JSON", error);
        }
    }

    private static Duration requireTimeout(Duration timeout) {
        Objects.requireNonNull(timeout, "timeout");
        if (timeout.isZero() || timeout.isNegative()) throw invalid("worker", "timeout must be positive");
        try {
            long nanos = timeout.toNanos();
            if (nanos > Long.MAX_VALUE / 2) throw invalid("worker", "timeout is outside the supported range");
        } catch (ArithmeticException error) {
            throw invalid("worker", "timeout is outside the supported range");
        }
        return timeout;
    }

    private static Path resolveWorker(Path configured) {
        Path candidate = configured;
        if (candidate == null) {
            String explicit = System.getenv("YAMPDF_WORKER");
            if (explicit != null && !explicit.isBlank()) candidate = Path.of(explicit);
        }
        if (candidate == null) {
            String home = System.getenv("YAMPDF_HOME");
            if (home != null && !home.isBlank()) candidate = Path.of(home).resolve(WORKER_FILENAME);
        }
        if (candidate == null) {
            candidate = adjacentWorker();
            if (!Files.exists(candidate, java.nio.file.LinkOption.NOFOLLOW_LINKS)) return null;
        }
        Path resolved = candidate.toAbsolutePath().normalize();
        if (!Files.isRegularFile(resolved) || !Files.isExecutable(resolved)) {
            throw new YamPdfException("ENGINE_UNAVAILABLE", "worker", "native worker missing or not an executable regular file; set YAMPDF_WORKER or pass its path");
        }
        return resolved;
    }

    private static Path adjacentWorker() {
        try {
            Path artifact = Path.of(YamPdfClient.class.getProtectionDomain().getCodeSource().getLocation().toURI());
            Path directory = Files.isRegularFile(artifact) ? artifact.getParent() : artifact;
            return directory.resolve(WORKER_FILENAME);
        } catch (URISyntaxException | NullPointerException error) {
            throw new YamPdfException("ENGINE_UNAVAILABLE", "worker", "could not locate the Java SDK installation; set YAMPDF_WORKER", error);
        }
    }

    private static YamPdfException invalid(String operation, String message) {
        return new YamPdfException("INVALID_INPUT", operation, message);
    }

}
