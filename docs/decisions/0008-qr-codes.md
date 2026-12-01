# 0008: The ASCII garden's QR code

Date: 2026-11-30

## Context

Tejas wants the last slide to turn the ASCII flower into a QR code of his website, so the audience can scan it. It has to scan from a seat in the room, off a projector, on light and dark slides.

## Decision

- **Encode with `uqr`** (MIT, zero dependencies, TypeScript, about 10 kB). Writing a QR encoder (Reed-Solomon, masking, version tables) is not worth owning.
- **The QR code is a hidden extra plant** in the garden, so it arrives and leaves through the same ripple as a plant change and reuses every existing path (ripples, presses, the export).
- **Dark modules are solid squares, not letters.** Glyphs look more ASCII but phones read them unreliably at a distance. A new `SOLID` glyph in the atlas is a filled square one cell wide.
- **Each module is a whole number of cells**, so module edges are sharp. If a link needs more modules than the glyph size allows, setup shrinks the cells for that instance so the code always fits.
- **It always reads dark on light.** With dark ink the dark modules are inked. With light ink (a dark slide) the light modules and the quiet zone are inked instead. Inverted codes do not scan on every phone.
- **Error correction Q** (25%), so a key ripple passing over it or the riso plate's offset does not stop it scanning. It is held still: no wind, lean, sway or birds.

## Checked

Screenshots from the app decode with jsQR on a dark slide (glow ink), on a light slide (riso ink), with a 57-character link, and mid-ripple. Not yet checked: a real phone in a real room.

## Update, 2026-12-01: characters, the size of the plant

Tejas asked for the code to be made of ASCII characters rather than solid squares, and to be the size of the plant it replaces.

- **Its own grid, one character per module**, sized from the still plant's ink bounds (its longer side) and centred on it. The plant's glyph size no longer shrinks to fit a long link.
- **Characters drawn as blocks**: `# 8 @ M W`, bold, thickened with a stroke (0.16 of the font size) and stretched so the ink fills the cell, drawn 8% oversize so neighbours meet. A new `blocks` argument to the glyph atlas draws them.
- **Not multiplied.** The QR ink uses normal blending on light slides: with the riso multiply, overlapping characters printed darker seams, and that unevenness inside dark modules alone stopped both decoders finding the code.
- **Dark eyes are solid.** On a light slide, holes in the three finder squares and the alignment square stop phones finding the code, at any size. They are solid squares; every other module is a character. On a dark slide the eyes are light, and characters there scan fine, so the whole code is characters.

Checked by screenshotting the stage at 1920 × 1080 and decoding with jsQR and ZXing, full size and scaled to 75%, 50%, 35%, 25% and 18% (a phone further back): light and dark slides, a 29- and a 57-character link, all decode at every scale with both. With character eyes on a light slide, it decoded only at 18–25%. Still not checked: a real phone, a real projector.
