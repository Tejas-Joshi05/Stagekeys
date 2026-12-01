# 0011: One editor layout

Date: 2026-12-01

## Context

The 0.8.0 development builds added the studio layout beside the classic one (`0010-studio-layout.md`), keeping classic until the studio had proven itself. Tejas has used the studio and asked for the old layout to go.

## Decision

- **The studio is the editor.** `Editor.tsx` (was `StudioEditor.tsx`) is the only layout. The classic shell, its right-hand panel, the dock under the canvas, the Look / Keys & sound / Layout tabs and the layout button are removed.
- **Nothing it could do is lost.** Every classic feature already lived in a shared component the studio uses: notes are on the desk with nothing selected, the music lane is in Sound, position, align and order are in the selection bar. "Follows …" on an animation now scrolls the desk to its bindings card instead of switching tabs.
- **The setting and action go.** `editor.layout` is dropped from `settings.json`; an old file that still has it loads fine (unknown keys are ignored). `view.toggleLayout` and its View menu item are removed. It was never mappable, so no deck refers to it.
- **Shared components lose their layout switches.** `MappingPanel wide`, `KeyboardPanel desk`, `SoundPanel desk`, `MusicLane large` and `StudioContext` were only there to tell the layouts apart. Choices are always drawn by `choiceStyle`.

## Consequences

The e2e specs that pinned the classic layout now run on the only one; `studio.spec.ts` became `editor.spec.ts`. One layout to check at 1100 px and 1512 px instead of two.
