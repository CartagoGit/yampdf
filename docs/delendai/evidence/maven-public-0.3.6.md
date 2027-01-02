# Maven Central 0.3.6 public consumer qualification

[Maven Central serves `io.github.cartagogit:yampdf-java:0.3.6`](https://repo.maven.apache.org/maven2/io/github/cartagogit/yampdf-java/0.3.6/)
from the [certified YamPdf 0.47.0 promotion](https://github.com/CartagoGit/yampdf/pull/90).
The ordinary jar, POM, sources jar, and Javadoc jar match the protected candidate file for file.
The four detached signatures from Central validated against the approved key
retrieved from the Ubuntu keyserver and checked against the certified fingerprint.
[The publisher](https://github.com/CartagoGit/yampdf/actions/runs/52202729799)
retained the accepted Central Portal deployment journal on attempt 2 when the
public index had not yet caught up. The later observation found all four artifacts.

An isolated Maven consumer on Java `21.0.13.1+2-LTS` resolved the jar and POM from
Central with strict checksum verification. It checked the installed worker and
browser digests, rendered a real A5 PDF and checked a two-page merge. Its warm
invocation ran in a separate container without network access. The proof checked
that the process and scratch directory were removed.
