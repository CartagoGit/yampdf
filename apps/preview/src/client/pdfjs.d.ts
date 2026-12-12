// The pdf.js ESM build carries no declarations of its own, but the library
// ships its OFFICIAL ones at `pdfjs-dist/types/src/pdf.d.ts`. This ambient
// declaration resolves the module the preview imports to those official
// types, so `getDocument` and `GlobalWorkerOptions` are typed by the library
// itself — no `any`, no hand-written stub.
//
// The runtime path stays the ESM build the browser bundle needs; only the
// types are re-pointed.
declare module 'pdfjs-dist/build/pdf.mjs' {
	export * from 'pdfjs-dist/types/src/pdf';
}
