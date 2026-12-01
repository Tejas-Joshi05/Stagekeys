# 0010: A studio layout beside the classic one

> Superseded in part by `0011-one-editor-layout.md`: the classic layout was removed on 2026-12-01.

Date: 2026-12-01

## Context

0009 tidied the editor into one question per tab, but the right panel is 352 px wide. Long animations still scroll a long way, most choices are drop-down menus, and the controller picture and the music lane are squeezed. Meanwhile a 16:9 slide on a wide window leaves height unused above and below it. Tejas asked for a complete revamp that reduces menus and scrolling, with the current layout kept as an option.

## Decision

- **Two layouts, one editor.** The studio layout is new and the default; the classic layout stays exactly as it was. The choice is an app setting (`editor.layout` in `settings.json`), switched by an action (`view.toggleLayout`) from a button in both top bars and the View menu. Both use the same components, stores and actions, so a feature added once appears in both.
- **Workspaces, not side tabs.** Design, Controls and Sound each get the whole window, which is what the controller picture and the music lane need.
- **A desk under the slide** in Design, using the height a 16:9 slide leaves free: settings cards in columns (CSS multi-column), each card at most as tall as the desk and scrolling inside itself rather than splitting, two settings per row when a card is wide. Position and arranging move to a one-row selection bar.
- **Fewer menus, decided by the options, not per field.** `choiceStyle` turns a `SelectField` into chips (up to 12 short options), a list (up to 5 long ones) or leaves it a menu. Every animation's choices get this for free.

## Rejected

- Replacing the classic layout. It is what the show has been built and rehearsed with; it stays until the studio has proven itself.
- A different look for the studio. Both layouts keep the night-riso palette so switching is not jarring; the change is in arrangement.
- A floating inspector over the slide. It would cover the slide being edited.

## Consequences

The e2e specs that test editing flows choose the classic layout explicitly; `studio.spec.ts` covers the studio. Studio-only UI state (desk height) is per-computer `localStorage`, not deck data. The window's minimum width (1100 px) is checked for both top bars.
