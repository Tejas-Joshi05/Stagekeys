# 0009: One question per tab

Date: 2026-11-30

## Context

By 0.7.0 the editor had grown one feature at a time. The toolbar held about twenty controls in a row. The right panel mixed this slide's things (Properties) with app-wide setup (MIDI & sound), and slide music sat inside slide properties. An animation's settings were one long scroll, with what drives it (keys, bindings) below every look setting. The animation menu was a 13-item dropdown. Music looping and tracks are coming next and had nowhere to go.

## Decision

- **The right panel answers three questions**: Design (what is on the slide), Controls (what your hands do) and Sound (what the room hears). Every current feature has one home, and the coming ones do too: tracks and loops go in Sound and the music lane.
- **A selected element splits by intent**: Look, Keys & sound (animations), Layout. The switch stays at the top while a long list scrolls.
- **The top bar is grouped** as deck, edit, add, rig, show. New, Open, Save, Save As and the exports move into a File menu (they are also in the macOS menu and on ⌘ keys). Talk length and the audience screen move into a popover on the screen button.
- **Animations are browsed, not picked from a dropdown**: grouped by a `category` every definition must declare, with search. Adding an animation needs no editor change.
- **A dock under the canvas** holds Notes and a music lane: the deck's songs as bars across the slides, worked out the same way the stage plays them.
- The night-riso palette stays. Riso blue joins rose (chosen) and leaf (live) with one meaning: what the room hears.

Nothing was removed. Every setting, action and shortcut is still there.

## Rejected

- A mode switcher on the left (Design / Controls / Sound as workspaces). It would hide the slide list in two of three modes; tabs beside the inspector keep slides in view.
- Collapsing everything into folding sections. A long page of folded sections is still a long page, and it hides what is set.

## Consequences

The e2e tests address the new structure (`tab-design`, `tab-controls`, `tab-sound`, `view-look`/`view-play`/`view-layout`, `controls-keyboard`, the File menu, the animation browser) through `tests/e2e/helpers.ts`. The guide, the show-day checklist and the in-app help name the new places.
