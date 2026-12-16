using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using YamPdf;

if (args.Length != 1)
    throw new ArgumentException("Expected the approved SDK request path.");

using var input = File.OpenRead(args[0]);
if (JsonNode.Parse(input) is not JsonObject request ||
    request["entrypoint"]?.GetValue<string>() != nameof(YamPdfClient.RenderAsync) ||
    request["job"] is not JsonObject job ||
    job["operation"]?.GetValue<string>() != "render")
    throw new InvalidDataException("The installed .NET SDK launcher only accepts approved render requests.");

var sdkVersion = typeof(YamPdfClient).Assembly
    .GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion.Split('+', 2)[0]
    ?? throw new InvalidOperationException("The installed YamPdf SDK does not identify its version.");
var pdf = await new YamPdfClient().RenderAsync(job);

using var writer = new Utf8JsonWriter(Console.OpenStandardOutput());
writer.WriteStartObject();
writer.WriteStartObject("version");
writer.WriteString("binding", "dotnet");
writer.WriteString("bindingVersion", sdkVersion);
writer.WriteEndObject();
writer.WriteString("system", OperatingSystem.IsLinux() ? "linux" : RuntimeInformation.OSDescription);
writer.WriteString("architecture", RuntimeInformation.ProcessArchitecture.ToString().ToLowerInvariant());
writer.WriteString("runtimeVersion", Environment.Version.ToString());
writer.WriteBase64String("pdfBase64", pdf.Span);
writer.WriteEndObject();
writer.Flush();
