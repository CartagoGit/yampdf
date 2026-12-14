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

    public static void main(String[] args) throws Exception {
        boolean installed = args.length == 2 && "--installed".equals(args[0]);
        boolean environmentOnly = args.length >= 2 && args.length <= 3 && "--environment".equals(args[0]);
        if (!installed && !environmentOnly && args.length != 1) throw new IllegalArgumentException("expected [--installed|--environment] and one temporary directory");
        Path temp = Path.of(installed || environmentOnly ? args[1] : args[0]);
        Files.createDirectories(temp);
        if (environmentOnly) {
            verifyWorkerEnvironmentProjection();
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
        verifyWorkerEnvironmentProjection();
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

        if (installed) {
            System.out.println("Java installed worker smoke: default lookup, ordered merge and inspection: PASS");
            return;
        }

        verifyConcurrentCalls(client, firstBytes, secondBytes, expected);
        verifyInputLimits(client, firstBytes);
        verifyDiagnosticFrame(temp, firstBytes);
        verifyStderrIsNotExposed(temp, firstBytes);
        verifyTimeoutAndReap(temp, firstBytes);
        verifyMissingWorker(temp);
        if (java.io.File.separatorChar == '/') verifyWorkerEnvironmentLaunch(temp, null);
        System.out.println("Java worker smoke: ordered merge bytes/paths, inspection, concurrency, limits, diagnostic, timeout/reap, missing worker: PASS");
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

    private static void verifyWorkerEnvironmentProjection() {
        Map<String, String> source = new LinkedHashMap<>();
        source.put("yampdf_offline", "1");
        source.put("systemroot", "C:\\Windows");
        source.put("YAMPDF_SIGNER_CONFIG", "synthetic-secret");
        source.put("YAMPDF_UNRELATED_TEST_MARKER", "synthetic-secret");
        Map<String, String> windows = WorkerTransportService.projectWorkerEnvironment(source, true);
        if (!"1".equals(windows.get("YAMPDF_OFFLINE")) || !"C:\\Windows".equals(windows.get("SystemRoot"))
                || windows.containsKey("yampdf_offline") || windows.containsKey("YAMPDF_SIGNER_CONFIG")
                || windows.containsKey("YAMPDF_UNRELATED_TEST_MARKER")) {
            throw new AssertionError("Windows worker projection did not canonicalize and filter its environment: " + windows.keySet());
        }
        Map<String, String> unix = WorkerTransportService.projectWorkerEnvironment(source, false);
        if (unix.containsKey("YAMPDF_OFFLINE") || unix.containsKey("SystemRoot") || unix.containsKey("YAMPDF_SIGNER_CONFIG")) {
            throw new AssertionError("Unix worker projection accepted noncanonical or forbidden environment values: " + unix.keySet());
        }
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
        String[] objects = {
            "<< /Type /Catalog /Pages 2 0 R >>",
            "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + widthPt + " " + heightPt + "] /CropBox [0 0 " + widthPt + " " + heightPt + "] /Resources << >> /Contents 4 0 R >>",
            "<< /Length 0 >>\nstream\n\nendstream",
        };
        ByteArrayOutputStream pdf = new ByteArrayOutputStream();
        writeAscii(pdf, "%PDF-1.4\n");
        List<Integer> offsets = new ArrayList<>();
        for (int index = 0; index < objects.length; index++) {
            offsets.add(pdf.size());
            writeAscii(pdf, (index + 1) + " 0 obj\n" + objects[index] + "\nendobj\n");
        }
        int xref = pdf.size();
        writeAscii(pdf, "xref\n0 5\n0000000000 65535 f \n");
        for (int offset : offsets) writeAscii(pdf, String.format("%010d 00000 n \n", offset));
        writeAscii(pdf, "trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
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
        ByteBuffer frame = ByteBuffer.allocate(4 + header.size()).order(ByteOrder.BIG_ENDIAN);
        frame.putInt(header.size()).put(header.toByteArray());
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
