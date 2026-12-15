# Detached PDF signature fixtures

These are synthetic one-page PDFs created for YamPdf tests with an independent
pyHanko 0.38.0 signer and OpenSSL 3. The two self-signed RSA certificates
identify synthetic test roles. Only their public certificates are stored here.

- `certification.pdf` contains the first certification signature and a
  pre-existing empty approval field. Its DocMDP permits form filling.
- `dual-signed.pdf` appends the approval signature in a later revision,
  preserving the entire first revision byte for byte.
- `attached-cms.der` contains attached CMS, which the detached verifier rejects.

The generation used pyHanko's incremental writer, invisible signature fields,
and the PAdES subfilter. pyHanko independently reported both signatures intact
and trusted with the supplied roots. It accepted the second signature as form
filling under the first revision's DocMDP. qpdf checked the resulting structure.
