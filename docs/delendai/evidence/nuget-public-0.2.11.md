# NuGet 0.2.11 public consumer qualification

[NuGet.org serves `YamPdf` 0.2.11](https://www.nuget.org/packages/YamPdf/0.2.11) from the
[certified YamPdf 0.47.0 promotion](https://github.com/CartagoGit/yampdf/pull/90).
The [protected publication run](https://github.com/CartagoGit/yampdf/actions/runs/52202713818)
completed qualification and credential exchange, then expired while waiting for the registry index.
Read-only recovery verified the original candidate artifact, the NuGet repository signatures, and
identical package member content. Recovery issued no registry writes.

A clean Linux x64 glibc container installed from the ordinary NuGet feed with .NET SDK 10.0.405.
It rendered and inspected a real PDF and verified a two-page merge with the certified worker
and browser pins. First use took 10,566 ms. The physically disconnected warm consumer took
2,525 ms. The test removed the scratch directory. Exact archive, runtime, and proof digests
are recorded in the release ledger.
