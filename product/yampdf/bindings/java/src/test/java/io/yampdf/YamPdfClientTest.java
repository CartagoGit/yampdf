package io.yampdf;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermission;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import tools.jackson.core.JsonGenerator;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.core.ObjectReadContext;
import tools.jackson.core.ObjectWriteContext;

/** Dependency-free executable contract tests, run by the offline toolbox smoke. */
public final class YamPdfClientTest {
    private YamPdfClientTest() { }

    private static void verifyManagedWorker(Path scratch) throws Exception {
        Files.createDirectories(scratch);
        try (var manifestStream = YamPdfClient.class.getResourceAsStream("/io/yampdf/worker-assets.json")) {
            var manifest = WorkerProvisionService.manifest(manifestStream.readAllBytes());
            if (manifest.assets().size() != 8) throw new AssertionError("Expected eight certified assets");
        }
        for (String architecture : List.of("amd64", "aarch64")) {
            String cpu = architecture.equals("amd64") ? "x64" : "arm64";
            for (String libc : List.of("glibc", "musl")) {
                if (!WorkerProvisionService.target("Linux", architecture, libc).equals("linux-" + cpu + "-" + libc))
                    throw new AssertionError("Linux ABI selection");
            }
            if (!WorkerProvisionService.target("Windows 11", architecture, null).equals("windows-" + cpu)
                || !WorkerProvisionService.target("Mac OS X", architecture, null).equals("macos-" + cpu))
                throw new AssertionError("Desktop target selection");
        }
        try { new YamPdfClient(scratch.resolve("missing-worker")); throw new AssertionError("Missing explicit worker accepted"); }
        catch (YamPdfException expected) { if (!expected.code().equals("ENGINE_UNAVAILABLE")) throw expected; }
        var invalid = new YamPdfClient();
        try { invalid.render("["); throw new AssertionError("Malformed render accepted"); }
        catch (YamPdfException expected) { if (!expected.code().equals("INVALID_INPUT")) throw expected; }
        if (Files.exists(Path.of(System.getenv("YAMPDF_WORKER_CACHE")))) throw new AssertionError("Invalid input activated worker");
        byte[] bytes = "#!/bin/sh\nexit 0\n".getBytes(StandardCharsets.UTF_8);
        String digest = java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes));
        var asset = new WorkerProvisionService.Asset("yampdf-worker-linux-x64-glibc", bytes.length, digest);
        Path cache = scratch.resolve("cache");
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        WorkerProvisionService.Downloader download = (url, entry, destination, deadline) -> {
            calls.incrementAndGet();
            Files.write(destination, bytes);
        };
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
        try {
            WorkerProvisionService.provisionAsset(cache, "v0.1.0", asset, false, true, deadline, download);
            throw new AssertionError("Offline cold cache accepted");
        } catch (YamPdfException expected) { if (!expected.code().equals("ENGINE_UNAVAILABLE")) throw expected; }
        if (Files.exists(cache) || calls.get() != 0) throw new AssertionError("Offline cold miss created cache or downloaded");
        var pool = Executors.newFixedThreadPool(2);
        Path worker;
        try {
            var first = pool.submit(() -> WorkerProvisionService.provisionAsset(cache, "v0.1.0", asset, false, false, deadline, download));
            var second = pool.submit(() -> WorkerProvisionService.provisionAsset(cache, "v0.1.0", asset, false, false, deadline, download));
            worker = first.get();
            if (!second.get().equals(worker) || calls.get() != 1) throw new AssertionError("Activation was not serialized");
        } finally { pool.shutdownNow(); }
        if (!WorkerProvisionService.provisionAsset(cache, "v0.1.0", asset, false, true, deadline, download).equals(worker)
            || calls.get() != 1) throw new AssertionError("Offline warm cache failed");
        Files.writeString(worker, "corrupt");
        try {
            WorkerProvisionService.provisionAsset(cache, "v0.1.0", asset, false, true, deadline, download);
            throw new AssertionError("Offline corrupted worker accepted");
        } catch (YamPdfException expected) { if (!expected.code().equals("ENGINE_UNAVAILABLE")) throw expected; }
        WorkerProvisionService.provisionAsset(cache, "v0.1.0", asset, false, false, deadline, download);
        if (calls.get() != 2 || !Arrays.equals(Files.readAllBytes(worker), bytes)) throw new AssertionError("Online repair failed");
        Path unsafe = Files.createDirectory(scratch.resolve("foreign-writable"));
        Files.setPosixFilePermissions(unsafe, java.nio.file.attribute.PosixFilePermissions.fromString("rwxrwxrwx"));
        try {
            WorkerProvisionService.provisionAsset(unsafe.resolve("cache"), "v0.1.0", asset, false, false, deadline, download);
            throw new AssertionError("Foreign-writable cache ancestor accepted");
        } catch (IOException expected) { }
        try {
            WorkerProvisionService.redirect(java.net.URI.create("https://github.com/CartagoGit/yampdf/releases/download/v0.1.0/worker"),
                java.net.URI.create("https://github.com/CartagoGit/yampdf/releases/download/v0.1.0/worker"), "https://example.com/worker");
            throw new AssertionError("Foreign redirect accepted");
        } catch (IOException expected) { }
    }

    public static void main(String[] args) throws Exception {
        if (args.length == 2 && "--managed-worker".equals(args[0])) {
            verifyManagedWorker(Path.of(args[1]));
            System.out.println("Java managed worker selection, activation and offline safety: PASS");
            return;
        }
        if (args.length == 2 && "--catalog-legacy".equals(args[0])) {
            YamPdfClient legacyClient = new YamPdfClient(Path.of(args[1]));
            Path source = Path.of("legacy.pdf");
            try {
                legacyClient.inspect(source, true);
                throw new AssertionError("legacy catalog opt-in unexpectedly succeeded");
            } catch (YamPdfException error) {
                if (!"UNSUPPORTED_CAPABILITY".equals(error.code())) throw error;
            }

            String ordinary = legacyClient.inspect(source);
            if (!ordinary.contains("\"pages\":1") || ordinary.contains("\"catalog\"")) {
                throw new AssertionError("legacy ordinary inspect changed shape");
            }
            System.out.println("Java legacy catalog capability guard: PASS");
            return;
        }
        if (args.length == 2 && "--render".equals(args[0])) {
            Path temp = Path.of(args[1]);
            Files.createDirectories(temp);
            verifyNeutralRendering(temp);
            System.out.println("Java neutral render, ordered batch, repeat, malformed request and timeout/reap: PASS");
            return;
        }
        boolean installed = args.length == 2 && "--installed".equals(args[0]);
        boolean environmentOnly = args.length >= 2 && args.length <= 3 && "--environment".equals(args[0]);
        if (!installed && !environmentOnly && args.length != 1) throw new IllegalArgumentException("expected [--installed|--environment] and one temporary directory");
        Path temp = Path.of(installed || environmentOnly ? args[1] : args[0]);
        Files.createDirectories(temp);
        if (environmentOnly) {
            Path worker = args.length == 3 ? Path.of(args[2]) : null;
            if (worker == null && java.io.File.separatorChar == '\\') {
                throw new IllegalArgumentException("Windows environment smoke requires the shared synthetic worker executable");
            }
            verifyWorkerEnvironmentLaunch(temp, worker);
            System.out.println("Java worker environment fixture: projection, filtering and explicit synthetic worker launch: PASS");
            return;
        }
        Path first = temp.resolve("first-a5.pdf");
        Path second = temp.resolve("second-a4.pdf");
        byte[] firstBytes = onePagePdf(420, 595);
        byte[] secondBytes = onePagePdf(595, 842);
        Files.write(first, firstBytes);
        Files.write(second, secondBytes);

        YamPdfClient client = installed
            ? new YamPdfClient()
            : new YamPdfClient(Path.of(requireEnv("YAMPDF_WORKER")), Duration.ofSeconds(10));
        List<Box> expected = concat(boxes(client.inspect(first)), boxes(client.inspect(second)));
        if (expected.get(0).equals(expected.get(1))) throw new AssertionError("order fixtures must have distinct page boxes");

        byte[] byPath = client.merge(List.of(first, second));
        Path pathOutput = temp.resolve("merged-paths.pdf");
        Files.write(pathOutput, byPath);
        assertBoxes(expected, boxes(client.inspect(pathOutput)), "ordered path merge");

        byte[] byBytes = client.mergeBytes(List.of(firstBytes, secondBytes));
        Path byteOutput = temp.resolve("merged-bytes.pdf");
        Files.write(byteOutput, byBytes);
        assertBoxes(expected, boxes(client.inspect(byteOutput)), "ordered byte merge");

        verifyWindowsReceiptPaths();
        verifyDestinationMerge(client, temp, first, second, expected);
        if (installed) {
            System.out.println("Java installed worker smoke: default lookup, ordered merge, destination publication and inspection: PASS");
            return;
        }

        verifyCatalogOptIn(client, temp);
        System.out.println("Java catalog inspection: legacy keys, explicit opt-in, Unicode metadata and local bookmark: PASS");
        verifyConcurrentCalls(client, firstBytes, secondBytes, expected);
        verifyInputLimits(client, firstBytes);
        verifyDiagnosticFrame(temp, firstBytes);
        verifyExplicitFrameStatus(temp, firstBytes);
        verifyStderrIsNotExposed(temp, firstBytes);
        verifyTimeoutAndReap(temp, firstBytes);
        verifyFileMergeReceiptAndTimeout(temp, first, second);
        verifyMissingWorker(temp);
        if (java.io.File.separatorChar == '/') verifyWorkerEnvironmentLaunch(temp, null);
        System.out.println("Java worker smoke: ordered merge bytes/paths/destination, overwrite, geometry, receipts, inspection, concurrency, limits, diagnostic, explicit frame status, timeout/reap, missing worker: PASS");
    }

    private static void verifyNeutralRendering(Path temp) throws Exception {
        YamPdfClient client = new YamPdfClient();
        String a5 = "{\"html\":\"<p>JAVA_RENDER_A5</p>\",\"size\":\"A5\",\"network\":false}";
        String a4 = "{\"html\":\"<p>JAVA_BATCH_A4</p>\",\"size\":\"A4\",\"network\":false}";
        Path single = temp.resolve("render.pdf");
        Files.write(single, client.render(a5));
        List<Box> a5Boxes = boxes(client.inspect(single));
        assertPaper(a5Boxes, 148, 210, "A5 render");

        Path neutral = temp.resolve("neutral.pdf");
        Files.write(neutral, client.renderNeutral("{\"contractVersion\":0,\"operation\":\"render\"," + a5.substring(1)));
        assertBoxes(a5Boxes, boxes(client.inspect(neutral)), "exact neutral render");

        Path batch = temp.resolve("batch.pdf");
        Files.write(batch, client.renderBatch("{\"documents\":[" + a5 + "," + a4 + "],\"repeatOrder\":\"sequential\"}"));
        List<Box> batchBoxes = boxes(client.inspect(batch));
        if (batchBoxes.size() != 2) throw new AssertionError("batch must render two ordered pages");
        assertBoxes(a5Boxes, List.of(batchBoxes.get(0)), "first batch page");
        assertPaper(List.of(batchBoxes.get(1)), 210, 297, "second batch page");

        Path repeat = temp.resolve("repeat.pdf");
        Files.write(repeat, client.repeat("{\"html\":\"<p>JAVA_REPEAT_PAGE</p>\",\"size\":\"A5\",\"network\":false,\"repeat\":{\"count\":3}}"));
        assertBoxes(List.of(a5Boxes.get(0), a5Boxes.get(0), a5Boxes.get(0)), boxes(client.inspect(repeat)), "three repeated pages");
        expectCode("INVALID_INPUT", () -> client.render("{\"html\":42}"));
        expectCode("INVALID_INPUT", () -> client.renderBatch("{\"documents\":[42]}"));
        expectCode("INVALID_INPUT", () -> client.repeat("{\"html\":\"<p>bad count</p>\",\"repeat\":{\"count\":0}}"));
        verifyRenderPreflightAndTransport(temp);
    }

    private static void assertPaper(List<Box> boxes, double width, double height, String label) {
        if (boxes.size() != 1 || Math.abs(boxes.get(0).width - width) > 1 || Math.abs(boxes.get(0).height - height) > 1) {
            throw new AssertionError(label + " has incorrect page geometry: " + boxes);
        }
    }

    private static void verifyRenderPreflightAndTransport(Path temp) throws Exception {
        Path request = temp.resolve("captured-render.json");
        Path frame = temp.resolve("render-diagnostic.bin");
        Files.write(frame, errorFrame("INVALID_INPUT", "render", "captured render"));
        Path worker = script(temp.resolve("render-capture-worker"),
            "cat > " + shellQuote(request.toString()) + "\ncat " + shellQuote(frame.toString()) + "\n");
        YamPdfClient capture = new YamPdfClient(worker);
        for (String invalid : List.of("[]", "{", "{}{}", "{\"operation\":\"merge\"}", "{\"contractVersion\":1}",
                "{\"contractVersion\":0,\"contractVersion\":0}", "{\"data\":{\"a\":1,\"a\":2}}")) {
            expectCode("INVALID_INPUT", () -> capture.render(invalid));
        }
        expectCode("INVALID_INPUT", () -> capture.renderNeutral("{\"operation\":\"render\"}"));
        expectCode("INVALID_INPUT", () -> capture.renderNeutral("{\"contractVersion\":0,\"operation\":\"merge\"}"));
        YamPdfException large = expectCode("INVALID_INPUT", () -> capture.repeat("{\"repeat\":{\"count\":100000,\"allowLargeOutput\":true}}"));
        if (!"repeat".equals(large.operation()) || !large.getMessage().contains("file receipt")) throw new AssertionError("missing large repeat diagnostic");
        if (Files.exists(request)) throw new AssertionError("malformed render input launched the worker");

        String decimal = "0.123456789012345678901234567890";
        YamPdfException captured = expectCode("INVALID_INPUT", () -> capture.render("{\"operation\":\"render\",\"contractVersion\":0,\"html\":\"<p>capture</p>\",\"data\":{\"decimal\":" + decimal + "}}"));
        if (!"render".equals(captured.operation()) || !captured.getMessage().contains("captured render")) throw new AssertionError("render diagnostic was lost");
        try (JsonParser parser = WorkerTransportService.requestJsonFactory().createParser(ObjectReadContext.empty(), Files.readString(request))) {
            if (parser.nextToken() != JsonToken.START_OBJECT) throw new AssertionError("captured request root is not an object");
            Map<String, Object> fields = new LinkedHashMap<>();
            boolean decimalSeen = false;
            while (parser.nextToken() == JsonToken.PROPERTY_NAME) {
                String name = parser.currentName();
                JsonToken value = parser.nextToken();
                if ("data".equals(name)) {
                    if (value != JsonToken.START_OBJECT || parser.nextToken() != JsonToken.PROPERTY_NAME || !"decimal".equals(parser.currentName())) throw new AssertionError("missing nested decimal");
                    if (parser.nextToken() != JsonToken.VALUE_NUMBER_FLOAT || parser.getDecimalValue().compareTo(new java.math.BigDecimal(decimal)) != 0) throw new AssertionError("neutral number lost precision");
                    if (parser.nextToken() != JsonToken.END_OBJECT) throw new AssertionError("invalid nested object");
                    decimalSeen = true;
                } else if (value == JsonToken.VALUE_STRING) fields.put(name, parser.getString());
                else if (value == JsonToken.VALUE_NUMBER_INT) fields.put(name, parser.getIntValue());
                else throw new AssertionError("unexpected request field: " + name);
            }
            if (!decimalSeen || !fields.equals(Map.of("contractVersion", 0, "operation", "render", "html", "<p>capture</p>")) || parser.nextToken() != null) {
                throw new AssertionError("neutral render fields changed: " + fields);
            }
        }
        Path pidFile = temp.resolve("render-timeout.pid");
        Path sleeper = script(temp.resolve("render-timeout-worker"), "echo $$ > " + shellQuote(pidFile.toString()) + "\nexec sleep 30\n");
        YamPdfException timeout = expectCode("RENDER_TIMEOUT", () -> new YamPdfClient(sleeper, Duration.ofMillis(200)).render("{\"html\":\"<p>timeout</p>\"}"));
        if (!"render".equals(timeout.operation())) throw new AssertionError("render timeout lost operation");
        long pid = Long.parseLong(Files.readString(pidFile).trim());
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
        while (ProcessHandle.of(pid).map(ProcessHandle::isAlive).orElse(false) && System.nanoTime() < deadline) Thread.sleep(10);
        if (ProcessHandle.of(pid).map(ProcessHandle::isAlive).orElse(false)) throw new AssertionError("render worker was not reaped");
    }

    private static void verifyWindowsReceiptPaths() {
        String drive = "C:\\work\\merged.pdf";
        String unc = "\\\\server\\share\\merged.pdf";
        String longPath = "C:\\" + ("directory-" + "x".repeat(95) + "\\").repeat(3) + "merged.pdf";
        Map<String, String> paths = Map.of(
            "\\\\?\\" + drive, drive,
            "\\\\?\\UNC\\server\\share\\merged.pdf", unc,
            "\\\\?\\unc\\server\\share\\merged.pdf", unc,
            "\\\\?\\" + longPath, longPath,
            drive, drive, unc, unc,
            "/tmp/pdf/merged.pdf", "/tmp/pdf/merged.pdf",
            "relative.pdf", "relative.pdf"
        );
        for (Map.Entry<String, String> entry : paths.entrySet()) {
            if (!entry.getValue().equals(YamPdfClient.windowsReceiptPath(entry.getKey()))) {
                throw new AssertionError("Windows receipt path changed identity or contents");
            }
        }
        for (String invalid : List.of("\\\\?\\Volume{123}\\merged.pdf", "\\\\?\\GLOBALROOT\\Device\\merged.pdf",
            "\\\\.\\C:\\merged.pdf", "\\\\?\\UNC\\server\\share", "\\\\?\\UNC\\\\share\\merged.pdf",
            "\\\\?\\C:merged.pdf", "\\\\?\\1:\\merged.pdf", "\\\\?\\C:\\folder.\\merged.pdf",
            "\\\\?\\C:\\folder \\merged.pdf", "\\\\?\\C:\\..\\merged.pdf", "\\\\?\\C:\\folder\\\\merged.pdf",
            "\\\\?\\C:\\merged.pdf ", "\\\\?\\C:\\folder/merged.pdf")) {
            try {
                YamPdfClient.windowsReceiptPath(invalid);
                throw new AssertionError("accepted an ambiguous Windows receipt path: " + invalid);
            } catch (IllegalArgumentException expected) { /* Refused before NIO can reinterpret it. */ }
        }
    }

    private static void verifyDestinationMerge(YamPdfClient client, Path temp, Path first, Path second, List<Box> expected) throws IOException {
        Path output = temp.resolve("merged-destination.pdf");
        List<Path> paths = List.of(first, second);
        List<Path> reversed = List.of(second, first);
        Path published = client.mergeFiles(new java.util.LinkedList<>(paths), output);
        if (!Files.isSameFile(published, output)) throw new AssertionError("file merge did not return the published destination");
        assertBoxes(expected, boxes(client.inspect(published)), "ordered destination merge");
        if (java.io.File.separatorChar == '\\') {
            Path longDirectory = temp;
            for (int index = 0; index < 3; index++) longDirectory = longDirectory.resolve("directory-" + "x".repeat(95));
            Files.createDirectories(longDirectory);
            Path longOutput = longDirectory.resolve("merged-destination.pdf");
            if (longOutput.toAbsolutePath().toString().length() <= 260) throw new AssertionError("long-path fixture is too short");
            Path longPublished = client.mergeFiles(paths, longOutput);
            if (!Files.isSameFile(longPublished, longOutput)) throw new AssertionError("long destination path identity changed");
            assertBoxes(expected, boxes(client.inspect(longPublished)), "long destination merge");
        }
        byte[] original = Files.readAllBytes(output);
        expectFileMergeCode("IO_ERROR", () -> client.mergeFiles(reversed, output));
        if (!Arrays.equals(original, Files.readAllBytes(output))) throw new AssertionError("refused overwrite changed the destination");
        if (!Files.isSameFile(client.mergeFiles(reversed, output, true, 60000), published)) {
            throw new AssertionError("explicit overwrite did not return the published destination");
        }
        assertBoxes(List.of(expected.get(1), expected.get(0)), boxes(client.inspect(output)), "explicit overwrite order");
        byte[] replacement = Files.readAllBytes(output);
        expectFileMergeCode("IO_ERROR", () -> client.mergeFiles(List.of(first, temp.resolve("missing.pdf")), output, true, 60000));
        if (!Arrays.equals(replacement, Files.readAllBytes(output))) throw new AssertionError("failed merge replaced the previous destination");
        expectFileMergeCode("INVALID_INPUT", () -> client.mergeFiles(List.of(), output));
        expectFileMergeCode("INVALID_INPUT", () -> client.mergeFiles(null, output));
        expectFileMergeCode("INVALID_INPUT", () -> client.mergeFiles(
            java.util.Collections.nCopies(InlinePdfLimitsConstant.MAX_FILE_MERGE_INPUTS + 1, first), output));
        expectFileMergeCode("INVALID_INPUT", () -> client.mergeFiles(Arrays.asList(first, null), output));
        expectFileMergeCode("INVALID_INPUT", () -> client.mergeFiles(List.of(Path.of("")), output));
        expectFileMergeCode("INVALID_INPUT", () -> client.mergeFiles(paths, Path.of("")));
        expectFileMergeCode("INVALID_INPUT", () -> client.mergeFiles(paths, null));
        expectFileMergeCode("INVALID_INPUT", () -> client.mergeFiles(paths, output, true, 0));
        expectFileMergeCode("INVALID_INPUT", () -> client.mergeFiles(paths, output, true, InlinePdfLimitsConstant.FILE_MERGE_DEADLINE_MS + 1));
        if (!Arrays.equals(replacement, Files.readAllBytes(output))) throw new AssertionError("invalid request changed the destination");
    }

    private static void verifyFileMergeReceiptAndTimeout(Path temp, Path first, Path second) throws Exception {
        Path output = temp.resolve("synthetic-file-merge.pdf");
        Path request = temp.resolve("file-merge-request.json");
        Path frame = temp.resolve("file-merge-receipt.bin");
        Path worker = script(temp.resolve("file-merge-receipt-worker"),
            "cat > " + shellQuote(request.toString()) + "\ncat " + shellQuote(frame.toString()) + "\n");
        YamPdfClient synthetic = new YamPdfClient(worker);
        List<Path> inputs = List.of(first, second);
        for (String invalid : List.of("{}", "{\"path\":null}", "{\"path\":3}", "{\"path\":\"\"}",
                "{\"path\":\"one\",\"path\":\"two\"}", "{\"path\":\"one\"}{}", "[]", "{")) {
            Files.write(frame, jsonFrame(invalid));
            expectFileMergeCode("IO_ERROR", () -> synthetic.mergeFiles(inputs, output));
        }
        Files.write(frame, jsonFrame("{\"path\":\"published.pdf\"}"));
        if (!synthetic.mergeFiles(inputs, output, true, 1).equals(Path.of("published.pdf"))) {
            throw new AssertionError("file merge receipt did not return the worker path");
        }
        try (JsonParser parser = WorkerTransportService.jsonFactory().createParser(ObjectReadContext.empty(), Files.readString(request))) {
            if (parser.nextToken() != JsonToken.START_OBJECT) throw new AssertionError("invalid file merge request");
            Map<String, Object> fields = new LinkedHashMap<>();
            while (parser.nextToken() == JsonToken.PROPERTY_NAME) {
                String field = parser.currentName();
                JsonToken value = parser.nextToken();
                if (value == JsonToken.START_ARRAY) {
                    List<String> paths = new ArrayList<>();
                    while (parser.nextToken() == JsonToken.VALUE_STRING) paths.add(parser.getString());
                    fields.put(field, paths);
                } else if (value == JsonToken.VALUE_STRING) fields.put(field, parser.getString());
                else if (value == JsonToken.VALUE_NUMBER_INT) fields.put(field, parser.getIntValue());
                else if (value == JsonToken.VALUE_TRUE || value == JsonToken.VALUE_FALSE) fields.put(field, value == JsonToken.VALUE_TRUE);
                else throw new AssertionError("unexpected file merge request field " + field);
            }
            if (!fields.equals(Map.of("contractVersion", InlinePdfLimitsConstant.CONTRACT_VERSION, "operation", "mergeFiles",
                    "filePaths", List.of(first.toString(), second.toString()), "outputPath", output.toString(), "overwrite", true, "deadlineMs", 1))) {
                throw new AssertionError("file merge request did not preserve the neutral contract: " + fields);
            }
        }
        Path sleeper = script(temp.resolve("file-merge-timeout-worker"), "cat >/dev/null\nexec sleep 30\n");
        YamPdfException timeout = expectFileMergeCode("RENDER_TIMEOUT", () ->
            new YamPdfClient(sleeper, Duration.ofMillis(200)).mergeFiles(inputs, output));
        if (!timeout.getMessage().contains("cleanup reserve")) throw new AssertionError("file merge timeout lost reap status");
        // A short native deadline still has the schema-derived transport grace when using the default client.
        long started = System.nanoTime();
        expectFileMergeCode("RENDER_TIMEOUT", () -> new YamPdfClient(sleeper).mergeFiles(inputs, output, false, 1));
        long elapsedMs = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
        if (elapsedMs < InlinePdfLimitsConstant.FILE_MERGE_TRANSPORT_GRACE_MS / 2 || elapsedMs > 15000) {
            throw new AssertionError("default file merge transport did not apply native deadline plus grace: " + elapsedMs + "ms");
        }
    }

    private static byte[] jsonFrame(String json) {
        byte[] payload = json.getBytes(StandardCharsets.UTF_8);
        byte[] header = headerFrame(("{\"ok\":true,\"kind\":\"json\",\"payloadLength\":" + payload.length + "}").getBytes(StandardCharsets.UTF_8));
        return ByteBuffer.allocate(header.length + payload.length).put(header).put(payload).array();
    }

    private static YamPdfException expectFileMergeCode(String code, Runnable action) {
        YamPdfException error = expectCode(code, action);
        if (!"mergeFiles".equals(error.operation())) throw new AssertionError("file merge diagnostic lost operation", error);
        return error;
    }

    private static void verifyConcurrentCalls(YamPdfClient client, byte[] first, byte[] second, List<Box> expected) throws Exception {
        ExecutorService callers = Executors.newFixedThreadPool(2);
        try {
            Future<byte[]> a = callers.submit(() -> client.mergeBytes(List.of(first, second)));
            Future<byte[]> b = callers.submit(() -> client.mergeBytes(List.of(first, second)));
            Path folder = Files.createTempDirectory("yampdf-java-concurrent-");
            Path aPdf = folder.resolve("a.pdf");
            Path bPdf = folder.resolve("b.pdf");
            Files.write(aPdf, a.get(15, TimeUnit.SECONDS));
            Files.write(bPdf, b.get(15, TimeUnit.SECONDS));
            assertBoxes(expected, boxes(client.inspect(aPdf)), "concurrent call A");
            assertBoxes(expected, boxes(client.inspect(bPdf)), "concurrent call B");
            deleteTree(folder);
        } finally {
            callers.shutdownNow();
        }
    }

    private static void verifyInputLimits(YamPdfClient client, byte[] sample) {
        expectCode("INVALID_INPUT", () -> client.mergeBytes(List.of()));
        List<byte[]> tooMany = new ArrayList<>();
        for (int i = 0; i <= InlinePdfLimitsConstant.MAX_INPUTS; i++) tooMany.add(sample);
        expectCode("INVALID_INPUT", () -> client.mergeBytes(tooMany));
        expectCode("INVALID_INPUT", () -> client.mergeBytes(Arrays.asList(sample, null)));
    }

    private static void verifyDiagnosticFrame(Path temp, byte[] requestPdf) throws Exception {
        Path frame = temp.resolve("diagnostic-frame.bin");
        Files.write(frame, errorFrame("INVALID_INPUT", "merge", "synthetic diagnostic"));
        Path worker = script(temp.resolve("diagnostic-worker"), "cat >/dev/null\ncat " + shellQuote(frame.toString()) + "\n");
        YamPdfException error = expectCode("INVALID_INPUT", () -> new YamPdfClient(worker).mergeBytes(List.of(requestPdf)));
        if (!"merge".equals(error.operation()) || !error.getMessage().contains("synthetic diagnostic")) {
            throw new AssertionError("worker diagnostic fields were not preserved");
        }
    }

    private static void verifyExplicitFrameStatus(Path temp, byte[] requestPdf) throws Exception {
        String diagnostic = "\"code\":\"INVALID_INPUT\",\"operation\":\"merge\",\"message\":\"synthetic diagnostic\"";
        String success = "\"kind\":\"pdf\",\"payloadLength\":0";
        List<String> malformed = List.of(
            "{" + diagnostic + "}",
            "{" + success + "}",
            "{\"ok\":false,\"ok\":false," + diagnostic + "}",
            "{\"ok\":true,\"ok\":false," + diagnostic + "}",
            "{\"ok\":false,\"ok\":true," + success + "}",
            "{\"ok\":true,\"ok\":true," + success + "}",
            "{\"ok\":\"false\"," + diagnostic + "}"
        );
        Path frame = temp.resolve("invalid-status-frame.bin");
        Path worker = script(temp.resolve("invalid-status-worker"), "cat >/dev/null\ncat " + shellQuote(frame.toString()) + "\n");
        for (String header : malformed) {
            Files.write(frame, headerFrame(header.getBytes(StandardCharsets.UTF_8)));
            YamPdfException error = expectCode("IO_ERROR", () -> new YamPdfClient(worker).mergeBytes(List.of(requestPdf)));
            if (!"merge".equals(error.operation()) || !error.getMessage().contains("ok flag")) {
                throw new AssertionError("malformed status was not rejected by the frame parser: " + header, error);
            }
        }
        Files.write(frame, headerFrame(("{\"ok\":true," + success + "}").getBytes(StandardCharsets.UTF_8)));
        if (new YamPdfClient(worker).mergeBytes(List.of(requestPdf)).length != 0) {
            throw new AssertionError("valid explicit success status changed payload handling");
        }
    }

    private static void verifyTimeoutAndReap(Path temp, byte[] requestPdf) throws Exception {
        Path pidFile = temp.resolve("timeout-worker.pid");
        Path worker = script(temp.resolve("timeout-worker"), "echo $$ > " + shellQuote(pidFile.toString()) + "\nexec sleep 30\n");
        YamPdfException error = expectCode("RENDER_TIMEOUT", () ->
            new YamPdfClient(worker, Duration.ofMillis(200)).mergeBytes(List.of(requestPdf)));
        if (!"merge".equals(error.operation()) || !error.getMessage().contains("cleanup reserve")) {
            throw new AssertionError("timeout lost operation name or bounded reap status");
        }
        long pid = Long.parseLong(Files.readString(pidFile).trim());
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
        while (ProcessHandle.of(pid).map(ProcessHandle::isAlive).orElse(false) && System.nanoTime() < deadline) Thread.sleep(10);
        if (ProcessHandle.of(pid).map(ProcessHandle::isAlive).orElse(false)) throw new AssertionError("timed-out worker was not reaped");
    }

    private static void verifyStderrIsNotExposed(Path temp, byte[] requestPdf) throws Exception {
        String marker = "synthetic-private-path-marker";
        Path worker = script(temp.resolve("stderr-worker"), "cat >/dev/null\nprintf '%s\\n' " + shellQuote(marker) + " >&2\nexit 7\n");
        YamPdfException error = expectCode("IO_ERROR", () -> new YamPdfClient(worker).mergeBytes(List.of(requestPdf)));
        if (error.getMessage().contains(marker)) throw new AssertionError("raw worker stderr leaked into the public exception");
    }

    private static void verifyMissingWorker(Path temp) {
        expectCode("ENGINE_UNAVAILABLE", () -> new YamPdfClient(temp.resolve("missing-worker")));
    }

    private static void verifyWorkerEnvironmentLaunch(Path temp, Path worker) throws Exception {
        if (worker == null) {
            worker = script(temp.resolve("environment-worker"),
                "cat >/dev/null\n"
                    + "[ \"$YAMPDF_OFFLINE\" = 1 ] || exit 20\n"
                    + "[ -n \"$TMPDIR\" ] || exit 21\n"
                    + "[ -z \"$YAMPDF_SIGNER_CONFIG\" ] || exit 22\n"
                    + "[ -z \"$YAMPDF_UNRELATED_TEST_MARKER\" ] || exit 23\n"
                    + "printf '\\000\\000\\000\\052%s' '{\"ok\":true,\"kind\":\"pdf\",\"payloadLength\":0}'\n");
        }
        new YamPdfClient(worker).mergeBytes(List.of(onePagePdf(420, 595)));
    }

    private static YamPdfException expectCode(String code, Runnable action) {
        try {
            action.run();
        } catch (YamPdfException error) {
            if (!code.equals(error.code())) throw new AssertionError("expected " + code + ", got " + error.code(), error);
            return error;
        }
        throw new AssertionError("expected worker exception " + code);
    }

    private static void verifyCatalogOptIn(YamPdfClient client, Path temp) throws IOException {
        Path path = temp.resolve("catalog.pdf");
        Files.write(path, onePagePdf(420, 595, true));
        String legacy = client.inspect(path);
        if (!legacy.equals(client.inspect(path, false))) {
            throw new AssertionError("explicit false changed the legacy inspect response");
        }
        try (JsonParser parser = WorkerTransportService.jsonFactory().createParser(ObjectReadContext.empty(), legacy)) {
            if (parser.nextToken() != JsonToken.START_OBJECT) throw new AssertionError("invalid legacy inspection");
            List<String> fields = new ArrayList<>();
            while (parser.nextToken() == JsonToken.PROPERTY_NAME) {
                fields.add(parser.currentName());
                parser.nextToken();
                parser.skipChildren();
            }
            if (fields.size() != 3 || !Set.copyOf(fields).equals(Set.of("pages", "boxesMm", "encrypted"))) {
                throw new AssertionError("unexpected legacy inspection keys: " + fields);
            }
        }
        try (JsonParser parser = WorkerTransportService.jsonFactory().createParser(ObjectReadContext.empty(), client.inspect(path, true))) {
            if (parser.nextToken() != JsonToken.START_OBJECT) throw new AssertionError("invalid detailed inspection");
            while (parser.nextToken() == JsonToken.PROPERTY_NAME) {
                String field = parser.currentName();
                JsonToken value = parser.nextToken();
                if ("catalog".equals(field) && value == JsonToken.START_OBJECT) {
                    verifyCatalogFields(parser);
                    return;
                }
                parser.skipChildren();
            }
        }
        throw new AssertionError("detailed inspection has no catalog");
    }

    private static void verifyCatalogFields(JsonParser parser) throws IOException {
        boolean unicodeTitle = false;
        boolean resolvedBookmark = false;
        while (parser.nextToken() == JsonToken.PROPERTY_NAME) {
            String field = parser.currentName();
            JsonToken value = parser.nextToken();
            if ("metadata".equals(field) && value == JsonToken.START_OBJECT) {
                while (parser.nextToken() == JsonToken.PROPERTY_NAME) {
                    String name = parser.currentName();
                    JsonToken metadata = parser.nextToken();
                    if ("Title".equals(name) && metadata == JsonToken.VALUE_STRING) {
                        unicodeTitle = "Catalog Ω".equals(parser.getString());
                    }
                    parser.skipChildren();
                }
            } else if ("bookmarks".equals(field) && value == JsonToken.START_ARRAY) {
                if (parser.nextToken() != JsonToken.START_OBJECT) throw new AssertionError("bookmark is missing");
                boolean title = false;
                boolean page = false;
                while (parser.nextToken() == JsonToken.PROPERTY_NAME) {
                    String name = parser.currentName();
                    JsonToken bookmark = parser.nextToken();
                    if ("title".equals(name) && bookmark == JsonToken.VALUE_STRING) title = "Open".equals(parser.getString());
                    if ("page".equals(name) && bookmark == JsonToken.VALUE_NUMBER_INT) page = parser.getIntValue() == 1;
                    parser.skipChildren();
                }
                resolvedBookmark = title && page && parser.nextToken() == JsonToken.END_ARRAY;
            } else {
                parser.skipChildren();
            }
        }
        if (!unicodeTitle || !resolvedBookmark) throw new AssertionError("catalog omitted Unicode title or the resolved page-one bookmark");
    }

    private static List<Box> boxes(String json) throws IOException {
        try (JsonParser parser = WorkerTransportService.jsonFactory().createParser(ObjectReadContext.empty(), json)) {
            if (parser.nextToken() != JsonToken.START_OBJECT) throw new AssertionError("inspection root is not an object");
            JsonToken token;
            while ((token = parser.nextToken()) != null) {
                if (token != JsonToken.PROPERTY_NAME) continue;
                String field = parser.currentName();
                token = parser.nextToken();
                if (!"boxesMm".equals(field)) { parser.skipChildren(); continue; }
                if (token != JsonToken.START_ARRAY) throw new AssertionError("boxesMm is not an array");
                List<Box> boxes = new ArrayList<>();
                while ((token = parser.nextToken()) != JsonToken.END_ARRAY) {
                    if (token != JsonToken.START_OBJECT) throw new AssertionError("page box is not an object");
                    Double width = null;
                    Double height = null;
                    while ((token = parser.nextToken()) != JsonToken.END_OBJECT) {
                        if (token != JsonToken.PROPERTY_NAME) throw new AssertionError("bad page box");
                        String name = parser.currentName();
                        token = parser.nextToken();
                        if ("w".equals(name)) width = parser.getDoubleValue();
                        else if ("h".equals(name)) height = parser.getDoubleValue();
                        else parser.skipChildren();
                    }
                    if (width == null || height == null) throw new AssertionError("page box lacks dimensions");
                    boxes.add(new Box(width, height));
                }
                return boxes;
            }
        }
        throw new AssertionError("inspection has no boxesMm field");
    }

    private static byte[] onePagePdf(int widthPt, int heightPt) throws IOException {
        return onePagePdf(widthPt, heightPt, false);
    }

    private static byte[] onePagePdf(int widthPt, int heightPt, boolean includeCatalog) throws IOException {
        List<String> objects = new ArrayList<>(List.of(
            "<< /Type /Catalog /Pages 2 0 R" + (includeCatalog ? " /Outlines 6 0 R" : "") + " >>",
            "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + widthPt + " " + heightPt + "] /CropBox [0 0 " + widthPt + " " + heightPt + "] /Resources << >> /Contents 4 0 R >>",
            "<< /Length 0 >>\nstream\n\nendstream"
        ));
        if (includeCatalog) {
            objects.add("<< /Title <FEFF0043006100740061006C006F0067002003A9> >>");
            objects.add("<< /Type /Outlines /First 7 0 R /Last 7 0 R /Count 1 >>");
            objects.add("<< /Title (Open) /Parent 6 0 R /Dest [3 0 R /Fit] >>");
        }
        ByteArrayOutputStream pdf = new ByteArrayOutputStream();
        writeAscii(pdf, "%PDF-1.4\n");
        List<Integer> offsets = new ArrayList<>();
        for (int index = 0; index < objects.size(); index++) {
            offsets.add(pdf.size());
            writeAscii(pdf, (index + 1) + " 0 obj\n" + objects.get(index) + "\nendobj\n");
        }
        int xref = pdf.size();
        int size = objects.size() + 1;
        writeAscii(pdf, "xref\n0 " + size + "\n0000000000 65535 f \n");
        for (int offset : offsets) writeAscii(pdf, String.format("%010d 00000 n \n", offset));
        String info = includeCatalog ? " /Info 5 0 R" : "";
        writeAscii(pdf, "trailer\n<< /Size " + size + " /Root 1 0 R" + info + " >>\nstartxref\n" + xref + "\n%%EOF\n");
        return pdf.toByteArray();
    }

    private static byte[] errorFrame(String code, String operation, String message) throws IOException {
        ByteArrayOutputStream header = new ByteArrayOutputStream();
        try (JsonGenerator generator = WorkerTransportService.jsonFactory().createGenerator(ObjectWriteContext.empty(), header)) {
            generator.writeStartObject();
            generator.writeBooleanProperty("ok", false);
            generator.writeStringProperty("code", code);
            generator.writeStringProperty("operation", operation);
            generator.writeStringProperty("message", message);
            generator.writeEndObject();
        }
        return headerFrame(header.toByteArray());
    }

    private static byte[] headerFrame(byte[] header) {
        ByteBuffer frame = ByteBuffer.allocate(4 + header.length).order(ByteOrder.BIG_ENDIAN);
        frame.putInt(header.length).put(header);
        return frame.array();
    }

    private static Path script(Path path, String body) throws IOException {
        Files.writeString(path, "#!/bin/sh\n" + body, StandardCharsets.UTF_8);
        Files.setPosixFilePermissions(path, EnumSet.of(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE, PosixFilePermission.OWNER_EXECUTE));
        return path;
    }

    private static String shellQuote(String value) { return "'" + value.replace("'", "'\\''") + "'"; }
    private static String requireEnv(String name) {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) throw new IllegalStateException("missing " + name);
        return value;
    }
    private static List<Box> concat(List<Box> left, List<Box> right) {
        List<Box> result = new ArrayList<>(left);
        result.addAll(right);
        return result;
    }
    private static void assertBoxes(List<Box> expected, List<Box> actual, String label) {
        if (expected.size() != actual.size()) throw new AssertionError(label + " page count: expected " + expected + ", got " + actual);
        for (int index = 0; index < expected.size(); index++) {
            Box a = expected.get(index);
            Box b = actual.get(index);
            if (Math.abs(a.width - b.width) > 0.001 || Math.abs(a.height - b.height) > 0.001) {
                throw new AssertionError(label + " page order/box differs at " + index + ": expected " + a + ", got " + b);
            }
        }
    }
    private static void writeAscii(ByteArrayOutputStream stream, String text) throws IOException { stream.write(text.getBytes(StandardCharsets.US_ASCII)); }
    private static void deleteTree(Path path) throws IOException {
        if (!Files.exists(path)) return;
        try (var paths = Files.walk(path)) {
            for (Path child : paths.sorted(java.util.Comparator.reverseOrder()).toList()) Files.deleteIfExists(child);
        }
    }
    private record Box(double width, double height) { }
}
