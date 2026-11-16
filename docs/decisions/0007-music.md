# 0007: Slide music plays in the renderer and feeds the sound levels

Date: 2026-11-16. Status: accepted.

## Context

The talk promises to turn music into visuals live: a song plays, the slide reacts to it, and Tejas plays along on the keyboard. Sound input could already move animations, but only through a microphone, which in a hall would pick up the PA, the room and the speaker's voice, and would depend on the venue's levels.

## Decision

- A slide may carry `music` (deck schema 5): an audio asset, volume, start point, fade in, fade out and whether it keeps playing on the following slides. Audio files are ordinary assets in the bundle, so a deck still travels as one folder.
- Playback is an `<audio>` element per file, routed through Web Audio (gain per track, one shared analyser). It runs in the window that runs the show, like everything else on stage. Main does nothing new beyond the file dialog.
- The analyser feeds `AudioInput` as a second source. Animations and bindings read the same `AudioLevels` as before, so nothing that reacts to sound needed changing, and a deck works with music, a microphone, or both.
- The levels gained a 32-band spectrum for animations that want more than three bands. It is computed for both sources and shaped by the same sensitivity.
- Control is two actions, `music.toggle` and `music.stop`, so pads, keys and the presenter view all go through `dispatch`, and both are guarded as once-per-press.

## Consequences

- A deck saved by 0.6.0 does not open in 0.5.x.
- Music decodes from memory (a blob URL), so a long track costs its file size in RAM in each window that plays it. Fine for songs; not meant for hour-long mixes.
- Windows allow autoplay without a user gesture, because a song starts from a MIDI key. Only audio from the deck is played.
- Music goes to the system's default output. Choosing an output device is not built.
- Not verified on Windows.
