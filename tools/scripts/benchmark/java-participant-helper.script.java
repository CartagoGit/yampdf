// Necessity: measure the published Java SDK and Apache PDFBox through their actual Java APIs inside the pinned toolbox.
import io.yampdf.YamPdfClient;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Properties;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.apache.pdfbox.io.IOUtils;
import org.apache.pdfbox.io.RandomAccessReadBuffer;
import org.apache.pdfbox.multipdf.PDFMergerUtility;

public final class JavaParticipantHelper {
    private JavaParticipantHelper() {}

    public static void main(String[] args) throws Exception {
        if (args.length == 2 && args[0].equals("--probe")) {
            System.out.println("{\"schemaVersion\":1,\"participant\":" + quote(args[1])
                + ",\"version\":" + quote(version(args[1]))
                + ",\"runtime\":" + quote(System.getProperty("java.runtime.version")) + "}");
            return;
        }
        if (args.length != 4) throw new IllegalArgumentException("usage: JavaParticipantHelper <yampdf|pdfbox> <manifest.json> <output.pdf> <source-count>");
        String participant = args[0];
        String version = version(participant);
        Path manifestPath = Path.of(args[1]);
        Path outputPath = Path.of(args[2]);
        int sourceCount = Integer.parseInt(args[3]);
        List<byte[]> sources = readSources(manifestPath, sourceCount);
        long cpuBefore = cgroupCpuUsec();
        long operationStarted = System.nanoTime();
        String operation;
        if (participant.equals("yampdf")) {
            byte[] outputBytes = new YamPdfClient(Path.of("/worker/yampdf-worker")).mergeBytes(sources);
            Files.write(outputPath, outputBytes, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
            operation = "YamPdfClient.mergeBytes";
        } else if (participant.equals("pdfbox")) {
            List<RandomAccessReadBuffer> readers = new ArrayList<>();
            try {
                PDFMergerUtility merger = new PDFMergerUtility();
                for (byte[] source : sources) {
                    RandomAccessReadBuffer reader = new RandomAccessReadBuffer(source);
                    readers.add(reader);
                    merger.addSource(reader);
                }
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                merger.setDestinationStream(output);
                merger.mergeDocuments(IOUtils.createMemoryOnlyStreamCache());
                Files.write(outputPath, output.toByteArray(), StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
            } finally {
                for (RandomAccessReadBuffer reader : readers) reader.close();
            }
            operation = "PDFMergerUtility.mergeDocuments(memory-only)";
        } else {
            throw new IllegalArgumentException("unsupported Java benchmark participant: " + participant);
        }
        long operationWallMs = (System.nanoTime() - operationStarted) / 1_000_000L;
        long cpuAfter = cgroupCpuUsec();
        long outputSize = Files.size(outputPath);
        String cpuMs = cpuBefore >= 0 && cpuAfter >= cpuBefore ? Double.toString((cpuAfter - cpuBefore) / 1000.0) : "null";
        System.out.println("{\"schemaVersion\":1,\"participant\":" + quote(participant)
            + ",\"version\":" + quote(version)
            + ",\"runtime\":" + quote(System.getProperty("java.runtime.version"))
            + ",\"operationWallMs\":" + operationWallMs
            + ",\"processTreeCpuMs\":" + cpuMs
            + ",\"peakProcessTreeBytes\":" + memoryPeakBytes()
            + ",\"outputBytes\":" + outputSize
            + ",\"operation\":" + quote(operation) + "}");
    }

    private static String version(String participant) throws Exception {
        String resource;
        if (participant.equals("yampdf")) resource = "/META-INF/maven/io.github.cartagogit/yampdf-java/pom.properties";
        else if (participant.equals("pdfbox")) resource = "/META-INF/maven/org.apache.pdfbox/pdfbox/pom.properties";
        else throw new IllegalArgumentException("unsupported Java benchmark participant: " + participant);
        Properties properties = new Properties();
        try (InputStream input = JavaParticipantHelper.class.getResourceAsStream(resource)) {
            if (input == null) throw new IllegalStateException("missing Maven package identity resource: " + resource);
            properties.load(input);
        }
        String version = properties.getProperty("version");
        if (version == null || version.isBlank()) throw new IllegalStateException("missing Maven package version: " + resource);
        return version;
    }

    private static List<byte[]> readSources(Path manifestPath, int expectedCount) throws Exception {
        String json = Files.readString(manifestPath);
        String workload = "merge-" + expectedCount + "-ordered-memory";
        if (!Pattern.compile("\"workloadId\"\\s*:\\s*\"" + workload + "\"").matcher(json).find()
            || !Pattern.compile("\"inputMode\"\\s*:\\s*\"memory\"").matcher(json).find()) {
            throw new IllegalArgumentException("Java input manifest does not match " + workload);
        }
        Matcher block = Pattern.compile("\"sourcesBase64\"\\s*:\\s*\\[([\\s\\S]*?)\\]").matcher(json);
        if (!block.find()) throw new IllegalArgumentException("Java input manifest has no memory source array.");
        Matcher encoded = Pattern.compile("\"([A-Za-z0-9+/=]+)\"").matcher(block.group(1));
        List<byte[]> sources = new ArrayList<>();
        while (encoded.find()) sources.add(Base64.getDecoder().decode(encoded.group(1)));
        if (sources.size() != expectedCount) throw new IllegalArgumentException("Java input manifest source count differs from the declared workload.");
        Matcher digestBlock = Pattern.compile("\"sourceDigests\"\\s*:\\s*\\[([\\s\\S]*?)\\]").matcher(json);
        if (!digestBlock.find()) throw new IllegalArgumentException("Java input manifest has no source digest array.");
        Matcher expectedDigest = Pattern.compile("\"([a-f0-9]{64})\"").matcher(digestBlock.group(1));
        List<String> digests = new ArrayList<>();
        while (expectedDigest.find()) digests.add(expectedDigest.group(1));
        if (digests.size() != sources.size()) throw new IllegalArgumentException("Java input manifest digest count differs from the source count.");
        MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
        for (int index = 0; index < sources.size(); index++) {
            String actual = java.util.HexFormat.of().formatHex(sha256.digest(sources.get(index)));
            if (!actual.equals(digests.get(index))) throw new IllegalArgumentException("Java memory source bytes differ from their digest receipt.");
        }
        return sources;
    }

    private static long cgroupCpuUsec() {
        try {
            for (String line : Files.readAllLines(Path.of("/sys/fs/cgroup/cpu.stat"))) {
                String[] parts = line.trim().split("\\s+");
                if (parts.length == 2 && parts[0].equals("usage_usec")) return Long.parseLong(parts[1]);
            }
        } catch (Exception ignored) { }
        return -1;
    }

    private static String memoryPeakBytes() {
        for (String path : List.of("/sys/fs/cgroup/memory.peak", "/sys/fs/cgroup/memory/memory.max_usage_in_bytes")) {
            try {
                String value = Files.readString(Path.of(path)).trim();
                if (value.matches("\\d+")) return value;
            } catch (Exception ignored) { }
        }
        return "null";
    }

    private static String quote(String value) {
        return "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n").replace("\r", "\\r") + "\"";
    }
}
