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
