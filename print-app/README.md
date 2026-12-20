# Brother Print

Small Android app that prints a PDF on the Brother DCP-L2550DW (or any BR-Script / AirPrint printer)
at a page size you type, because Android's print screen only offers stock sizes.

- **PostScript way (default):** raw TCP to port 9100. PJL sets media type and tray, then BR-Script3
  `setpagedevice` sets `/PageSize` exactly. Each page is a 1-bit image at 600 dpi (RunLength + ASCII85).
- **AirPrint way:** IPP Print-Job to `ipp://<ip>:631/ipp/print` with `image/pwg-raster` (sgray 8-bit) and
  a custom `media-col` (size, source, type). "Check printer" reads what the printer supports.
- PDF pages are drawn with Android's PdfRenderer in bands, so big pages do not run out of memory.
- Test page: solid box 3 mm in from the edge, dashed box 6 mm in, TOP arrow.

Code: `app/src/main/java/art/joshfry/brotherprint/core/` (plain Java, testable on a PC) and the Kotlin app beside it.
Built by `.github/workflows/print-app.yml`, signed with the Mould Maker key, published to the release tagged
`brother-print` (never "latest").
