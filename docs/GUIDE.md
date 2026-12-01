# Stagekeys guide

Stagekeys is a slide editor and presenter that you play from a MIDI keyboard. Keys, pads, knobs and chords change slides and drive animations; a song or a microphone can drive them too. This guide covers everything the app does and how to use it.

It describes version 0.7.0. It is updated whenever a feature is added or changed. The same essentials are inside the app: press **?** (or F1, or the **?** button in the top bar).

The app is built and tested on macOS with an Akai MPK mini. It should run on Windows (use Ctrl where this guide says ⌘), but that has not been tested.

## Contents

1. [The five-minute version](#the-five-minute-version)
2. [The editor](#the-editor)
3. [Slides and transitions](#slides-and-transitions)
4. [Animations](#animations)
5. [Mapping: what the controls do](#mapping-what-the-controls-do)
6. [Chords](#chords)
7. [Music](#music)
8. [Sound input](#sound-input)
9. [Piano sound and the keys picture](#piano-sound-and-the-keys-picture)
10. [Presenting](#presenting)
11. [Files, saving and backups](#files-saving-and-backups)
12. [Keyboard shortcuts](#keyboard-shortcuts)
13. [When something is not working](#when-something-is-not-working)

## The five-minute version

1. Open Stagekeys and choose **New deck**.
2. Add things to the slide from the top bar: **Text**, a rectangle, an ellipse, a line, an **Image**, or an animation from **Animation**.
3. Click anything on the slide to change it in the **Design** tab on the right.
4. Plug in the MIDI keyboard. The top bar shows **MIDI connected**. Play a key: animations on the slide react at once.
5. Open the **Controls** tab, press a pad, and choose **Next slide**. Press another and choose **Previous slide**.
6. Press **Rehearse** to run the show with a timer, or **Present** to run it on the audience screen. **Esc** ends it.

## The editor

The editor comes in two layouts. Both edit the same deck in the same way, and nothing is only in one of them. Switch with the layout button at the right of the top bar (beside **?**), or **View › Switch Editor Layout**. The choice is remembered on this computer.

- **Studio** (the default): three workspaces across the top, each using the whole window, and the settings of whatever is selected laid out as cards under the slide. Fewer menus, less scrolling.
- **Classic**: one panel on the right with three tabs, as in earlier versions.

### The studio layout

- **Top bar**: the deck (title, save status, **File**) on the left; the three workspaces in the middle; your rig, help, the layout button and the show (screen button, **Rehearse**, **Present**) on the right.
- **Slide list** on the left in every workspace, with the transitions between slides.
- **Design** workspace:
  - A bar over the slide to add Text, shapes, Image or an **Animation** (the browser opens as a grid of cards), and to undo or redo.
  - The slide, as large as the window allows.
  - **The selection bar** under it: the selected thing's name (click it to rename it; hover for what an animation does), **Test** for animations, X, Y, width, height, rotation and opacity, then align, order, lock, hide, duplicate and delete as small buttons with tooltips.
  - **The desk** under that: the selected thing's settings as cards side by side, such as an animation's own headings (Plant, Ink, Movement…), **Reacts to keys** and **Settings that follow playing or sound**. When there are more cards than fit, an arrow at the edge shows the rest. With nothing selected, the desk shows the slide: speaker notes, name and background, its song, and layers. Drag the top edge of the desk to make it taller or shorter.
- **Controls** workspace: **What controls do** puts the controller picture large on the left and the chosen control, the list of mappings, zones and import/export beside it. **Keyboard setup** lays out the device, keys picture, your MPK mini and the monitor as cards.
- **Sound** workspace: **Music across the slides** (the music lane, with a picture of each slide) on top; this slide's music, piano sound and sound input as cards below.
- **Choices you can see**: settings with a few short options are chips (Plant: tulip, maple, lily…); a few long options are a list; only long lists (fonts, devices) stay as menus.

### The classic layout

- **Top bar**, left to right:
  - **The deck**: its title, the save status, and **File** (new, open, save, save as, export PNG or PDF).
  - **Undo** and **redo**.
  - **What you can add**: Text, rectangle, ellipse, line, Image, and **Animation**, which opens the animation browser.
  - **Your rig**: MIDI status (click it for Keyboard setup), and switches for piano sound, sound input and the keys picture. Then **?** for help.
  - **The show**: the screen button (which screen the audience sees, and the talk length), **Rehearse** and **Present**.

  On a narrow window, Text and Image show only their icons, and MIDI status only its dot.

- **Slide list** (left): click a slide to edit it, drag to reorder, double-click a name to rename. Between the slides are the transitions. **+ Slide**, **Duplicate** and **Delete** are at the bottom.
- **Canvas** (middle): the slide. Click to select, drag to move, drag a handle to resize, drag the round handle to rotate. Double-click text to edit it. Guides appear when things line up. An empty slide says what to add.
- **Under the canvas**, two tabs:
  - **Notes**: speaker notes for the slide. Only you see them, in the presenter view.
  - **Music**: the music lane (see [Music](#music)).
- **Right panel**, one question per tab:
  - **Design**: what is on the slide. The selected thing, or the slide itself when nothing is selected.
  - **Controls**: what your hands do. **What controls do** maps pads, keys, knobs and chords; **Keyboard setup** has the MIDI device, the keys picture, teaching Stagekeys your MPK mini, and a live monitor of incoming MIDI.
  - **Sound**: what the room hears. This slide's music, piano sound and sound input.

### Design (classic): a selected element

The element's name is at the top (an animation also has **Test**, and a line about what it does). Under it, its settings are split three ways:

- **Look**: text and font, shape colours, or the animation's own settings under their headings.
- **Keys & sound** (animations only): which keys it reacts to, mapping one key to it, and settings that follow playing or sound. The tab shows how many such settings there are.
- **Layout**: position, size, rotation, opacity, lock and hide; align, order, duplicate and delete.

The tab you chose stays chosen as you select other things. Any setting with a range has a slider next to its number box. A setting that follows playing or sound shows "Follows …" in Look; click it to go to Keys & sound.

With nothing selected, Design shows the slide: its name, background colour, its song (edited in Sound) and **Layers**, where each element can be hidden or locked. Lock a full-slide element (such as an ASCII vignette) if it gets in the way of clicking what is under it.

## Slides and transitions

Between every two slides in the slide list on the left there is a small chip with a symbol, the transition's name and its length, such as `◐ Fade · 0.4 s`. A dashed `│ Cut` chip means the next slide simply appears. Click a chip to change that transition right there; click it again, press Esc, click **Done** or click elsewhere to close it.

A transition belongs to the slide below its chip: when you drag a slide to a new place, the way it arrives goes with it. The first slide has no chip, since nothing comes before it.

| Transition         | What it does                                                                  |
| ------------------ | ----------------------------------------------------------------------------- |
| │ Cut              | The new slide simply appears.                                                 |
| ◐ Fade             | The new slide fades in over the old one.                                      |
| ● Dip to black     | The old slide fades to black, then the new one fades in.                      |
| ⇢ Slide sideways   | The new slide pushes the old one out sideways.                                |
| ⇡ Slide up         | The new slide pushes the old one up and out.                                  |
| ⇥ Cover            | The new slide slides in over the old one, which stays put.                    |
| ⤢ Zoom             | The old slide grows and fades while the new one settles into place.           |
| ░ ASCII dissolve   | The old slide breaks into scattered characters and the new one shows through. |
| ▚ ASCII wipe       | A ragged edge of characters sweeps across.                                    |
| ▤ ASCII typewriter | The slide is retyped row by row.                                              |
| ⁞ ASCII rain       | Columns of characters fall, each starting at its own moment.                  |
| ◎ ASCII iris       | A ring of characters opens from the centre outwards.                          |

- **Duration** is in milliseconds. The ASCII transitions read best at 600 to 900.
- The ASCII transitions have two more settings: **Character size** and **Characters** (riso, code, dots, binary, slashes, blocks). They suit slides with ASCII animations on them: the artwork appears to retype itself.
- **Going back plays the transition in reverse.** If slide 4 arrives with ASCII rain, going back from slide 4 to slide 3 plays that rain backwards, so the slide leaves the way it came.
- **Use everywhere** puts the same transition between every pair of slides, as one step you can undo.
- There is no preview in the editor. Use **Rehearse** to see transitions.

## Animations

Click **Animation** in the top bar. The browser lists every animation under four headings: **Artwork**, **Answers your playing**, **Explain and reveal** and **Follows sound**, each with a few words on what it does. Ones that can follow sound say so. Type to search; Enter adds the first match. Select an animation to change its settings, and press **Test** to play it without a keyboard.

| Animation       | What it does                                                                                                                                                                                                                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ASCII garden    | Plants drawn in characters. Keys send ripples through them, held keys thicken the ink, pitch bend leans them, the mod wheel blows them about. A mapped trigger grows the next plant. Give it a link and it can ripple into a QR code (see below).                                                                         |
| ASCII vignette  | A frame of characters around the slide, in a shape you choose (oval, circle, box, diamond, hexagon, triangle, star, heart, letterbox, curtains, corners). Sound moves the frame; keys leave their own marks.                                                                                                              |
| Pressed flowers | Riso pressed flowers bloom where you play. Harder hits bloom bigger.                                                                                                                                                                                                                                                      |
| Bloom           | A shape blooms outward on each note.                                                                                                                                                                                                                                                                                      |
| Pulse           | A shape pulses on each note and settles back.                                                                                                                                                                                                                                                                             |
| Ripple          | Rings spread from a point on each note.                                                                                                                                                                                                                                                                                   |
| Text reveal     | Text appears word by word or letter by letter as you press keys.                                                                                                                                                                                                                                                          |
| Step sequence   | A diagram revealed one step per key press. Type notes into **Notes that reveal the steps** (for example `F#4 G#4 A#4 B4 C#5`) and each step waits for its own note, in any octave.                                                                                                                                        |
| MIDI readout    | Shows the two numbers a key sends: which key, and how hard.                                                                                                                                                                                                                                                               |
| Note trails     | A piano roll that draws itself as you play.                                                                                                                                                                                                                                                                               |
| Glyph burst     | Each key throws a handful of characters into the air. A clap or beat can too.                                                                                                                                                                                                                                             |
| Sound spectrum  | The sound as columns of characters, low notes on the left and high on the right, each as tall as that part of the sound is loud. Follows the slide's music and the sound input. Keys you play lift their own column.                                                                                                      |
| Sheet music     | Sheet music that writes itself. In **what you play**, every key lands on the stave as a note and drifts left, and a held key draws a line. In **a set of notes**, a phrase you type (a scale, a tune) waits on the stave and each note fills in as you play it. Choose the key, and a treble stave, a bass stave or both. |

### Which keys an animation listens to

Under **Keys & sound › Reacts to keys** (in the studio, the **Reacts to keys** card on the desk), **Which keys** decides which keys it reacts to:

- **Any key that is not mapped to something else** (the default). A key mapped to "Next slide" does not also set off animations.
- **Keys in a zone**: a named stretch of the keyboard, made in **Controls** under **Keyboard zones**.
- **Keys in a note range**.
- **Only keys mapped to it**: it ignores playing and reacts only to a mapping that triggers it.

### Bindings: let a control or sound drive a setting

Under **Keys & sound › Settings that follow playing or sound** (in the studio, that card on the desk), **+ Bind** ties one of the animation's settings to a source, continuously:

- Velocity (how hard), a knob or CC, pitch bend, the note played.
- Sound: loudness, bass, middle, treble, or beats.

Each binding has a range and a response curve. Example: bind **Sound: loudness** to Bloom's size and the shape swells as you speak.

### The ASCII garden's QR code

The garden can turn into a QR code, so the audience can scan your website on the last slide.

1. Under **QR code › Link**, type the address (`https://...`). Empty means no QR code.
2. Choose when it appears:
   - **When you press a key › A key press: QR code and back**. A press ripples the plant into the code, the next press ripples it back. A mapped trigger and the **Test** button do the same.
   - **Turn into the QR code after** a number of seconds, counted from when the plant has grown. It happens once per visit to the slide.

The code is drawn in solid squares and held still (no wind, lean or birds), so phones read it. It always reads dark on light, which every phone scans: with light ink on a dark slide, the light squares and the border around the code are inked instead. A long link needs more squares, so the garden may use smaller characters to fit it. Thumbnails and the PDF export show the code when it is how the slide ends. Try it with your phone from the back of the room before the show.

### The ASCII vignette in detail

It reacts to sound and to keys in different ways, on purpose:

- **Sound makes it**: breathe, close in, open up, shiver, work as an equaliser, or do nothing. **Beat kick** adds a jolt on claps and beats.
- **A key press makes it**: bite where the key sits, ripple, flash, iris, or do nothing.

If a deck has a vignette that reacts to sound and sound input is off, the show says so quietly when it starts. Set "Sound makes it" to "do nothing" if you do not want sound.

## Mapping: what the controls do

Open the **Controls** tab (**What controls do**). It shows your controller.

1. Press a pad, key or knob, or click one on the picture. (While "Press a control to choose it" is ticked, pressing a control selects it instead of doing its job. Untick it to try your mappings in the editor.)
2. Choose what it does.

What a control can do:

| Action                                 | Notes                                                       |
| -------------------------------------- | ----------------------------------------------------------- |
| Next slide, Previous slide             |                                                             |
| Go to slide number, Go to named slide  | Name slides in Design.                                      |
| Black screen toggle                    |                                                             |
| Panic / home                           | Clears black, resets animations, stays on the slide.        |
| Trigger animation                      | Plays one animation; how hard you hit can set its strength. |
| Set animation parameter                | Best on a knob: turns one setting of one animation.         |
| Piano sound on/off, Sound input on/off |                                                             |
| Set sound sensitivity                  | Best on a knob.                                             |
| Show or hide the keys picture          |                                                             |

- **Every slide** or **This slide only**: the two buttons at the top. A mapping for this slide only wins over one for every slide.
- A knob that sets a value moves smoothly; a knob given a one-off action fires once as it passes halfway.
- **More options** on a mapping: what exactly fires it (note on, note off, a knob rising above or falling below a point, the sustain pedal, a chord), which keys, how hard, which channel and device, and the response curve.
- **Map a run of keys** makes one mapping for a stretch of the keyboard.
- **Keyboard zones** name parts of the keyboard, for animations to listen to.
- **Export mappings** and **Import mappings** move the every-slide mappings and zones between decks.

In an animation's settings, **Map a specific key to trigger this…** makes a mapping that triggers that animation and waits for you to press the key.

## Chords

Several keys or pads held together can act as one control.

1. In **Controls** choose **Map a chord**.
2. Hold the keys together, then let go. The chord is shown as you play it.
3. Choose what the chord does.

You can type the keys instead: `C4 E4 G4`, `c4, eb4, g4` or `60 64 67`.

A chord fires on the key that completes it, at once. Per chord:

- **In any octave**: C + E + G wherever they are played.
- **Only when no other key is held** (on to begin with), so a chord inside something bigger does not fire.
- **Keys land within**: how close together the keys must go down, in milliseconds (300 to begin with). 0 means any time: hold some keys and add the last when you like.

Good to know:

- When a chord completes, the chord fires and the single-key mapping of its last key does not. If two chords complete on the same key, the bigger one wins.
- The keys pressed on the way to a chord have already done whatever they do alone. Do not give a chord's keys their own slide-changing mappings.
- A chord on the pads is separate from the same notes on the keys.

## Music

A slide can carry a song. It plays on the audience screen when that slide arrives, and every animation that follows sound reacts to it, with or without a microphone. Playing along on the keyboard (with piano sound on, or with animations that follow keys) goes on top.

- **Add it**: choose the slide, open the **Sound** tab and press **Add music…** under **This slide's music**. MP3, WAV, M4A, AAC, OGG and FLAC work. The file is copied into the deck, so it travels with it. A **♪** on the slide's thumbnail shows which slides have music.
- **The music lane**: the **Music** tab under the canvas lays the deck's songs out across the slides, in order, one bar per song from the slide that starts it to the last slide it plays on. Click a slide number to go to it, or a bar to edit that song in Sound. It is where loops and more tracks will go.
- **Listen** plays it in the editor, so you can tune animations to the real song. **M** does the same. Sound input does not need to be on.
- **Volume**, **Start at** (seconds into the song), **Fade in** and **Fade out**.
- **Keep playing on the next slides**: normally the song fades out when you leave its slide. With this on it carries on until a slide with other music, or until you stop it. Going back to a slide whose song is already playing does not restart it.
- **During a show**: **M** pauses and resumes (or starts the slide's song if nothing is playing), **X** fades it out. Map them to pads with **Music play/pause** and **Music stop (fade out)** in Controls. Panic (H) fades the music out too.
- The presenter view shows the song, whether it is playing and how far in it is, with a **Music** button.

How loud the music moves the animations follows the same **Sensitivity** setting as sound input.

## Sound input

Animations can react to a microphone or line input. The sound is only measured; it is never recorded, played or sent anywhere.

- Switch it on in **Sound › Sound input**, with the microphone button in the top bar, or with ⇧⌘L. macOS asks for permission the first time. Do this before a show: Stagekeys never raises that question during one.
- The meter shows overall loudness, low, middle and high, and a lamp for beats.
- **Sensitivity** runs from stiffest (only loud sound moves anything, slowly) to most sensitive (a whisper fills the meter, instantly). A loud room needs a stiffer setting than your desk.
- **Input** chooses the device.
- Map a knob to **Set sound sensitivity** to change it mid-talk.

Only the window running the show listens: the editor while editing, the audience screen during a show.

## Piano sound and the keys picture

- **Piano sound** (Sound tab, top bar, ⇧⌘P): the keyboard plays a piano through the computer. Three sounds: Felt, Grand, Electric. **Volume** goes up to 200%: above 100% it gets louder without distorting, which helps on a laptop's speakers or a quiet input on the venue desk. Keys that do something (such as next slide) can stay silent, and pads can play notes too.
- **Keys picture** (Controls › Keyboard setup, top bar, ⇧⌘K): a small picture of the controller that lights up as you play. It can be shown in the editor and presenter view, on the audience screen, or both, in any corner.
- **Play the keys picture with the mouse.** In the editor and the presenter view, clicking the picture does exactly what the real controller does: a key or pad you map to **Next slide** moves on, animations react, the piano plays, and in Controls a click chooses that control. Keys and pads sound while you hold the button; slide across them for a glissando. Lower on a key plays harder. Drag a knob up or down to turn it; drag along the mod wheel, or the pitch wheel (which springs back when you let go); click the pedal to hold it down and again to let go. In the presenter view the clicks go to the show on the audience screen, so if the controller fails mid-talk you can carry on from the picture. Keys are sent on channel 1 and pads on your pad channel, as on an MPK mini. Untick **Click it to play, like the real keys** under Controls › Keyboard setup › Keys picture to make it a picture only.
- **Your MPK mini** (Controls › Keyboard setup): if the picture lights the wrong pad or knob, use **Teach the pads** and **Teach the knobs**, and set the pad channel and where the keys start.

## Presenting

- **The screen button** (beside Rehearse) holds the **audience screen** and the **talk length** in minutes. Connect the projector before pressing Present. Leave the talk length empty for no countdown; when set, the button shows it.
- **Rehearse** runs the show with a timer and afterwards reports how long each slide took. **Present** is the real thing.

When a show starts, the audience screen prepares every slide for a moment, then shows the first. Your screen becomes the **presenter view**:

- The current and next slide, a timer, and a countdown that turns rose near the end and shows how far over you are.
- Your notes, with **A−** and **A+** to change their size.
- **Reveal counter** on slides with a Text reveal or Step sequence: "revealed 2 of 5".
- **On this slide**: what each pad, key, knob and chord does on the slide being shown.
- MIDI status, the sound input meter, the music playing on stage, and switches for music, the keys picture, piano and sound input.
- The keys picture plays the show when clicked, exactly like the controller (see [Piano sound and the keys picture](#piano-sound-and-the-keys-picture)).
- Quiet notices if something needs attention: no keyboard connected, sound-reactive slides with sound input off, mappings that point at things that no longer exist. They never stop the show.

During a show nothing opens a dialog or steals focus. If an animation fails, it is skipped and the show carries on. If the audience window is lost, it reloads on the same slide.

`docs/SHOW_DAY.md` is a checklist for the day before and the venue.

## Files, saving and backups

- A deck is a `.stagekeys` bundle: the deck, its images and music, and its backups together.
- **Save** (⌘S) and **Save As** (⇧⌘S). The top bar shows the save status. Save, Save As and the PNG and PDF exports are also under **File** in the top bar. A failed save is shown clearly.
- **Autosave** writes about every 5 seconds when something has changed.
- **Backups**: a timestamped copy is kept inside the deck on open and every couple of minutes; the newest 20 are kept. If a deck cannot be opened, Stagekeys offers its backups.
- **Drafts**: a new deck you have edited but never saved is kept and listed on the welcome screen until you delete it. Deleting a draft asks first; it cannot be undone.
- **Quitting**: if the deck has never been saved to a file, Stagekeys asks whether to save it, close anyway (it stays as a draft) or cancel. Decks that have a file are saved on the way out without asking.
- **Export**: File › Export Slides as PNG or as PDF, as a fallback if you ever have to present without Stagekeys.
- Decks from older versions open and are upgraded when saved. A deck saved by a newer version does not open in an older one; the app says so and leaves the file alone.
- Fonts that come with Stagekeys work everywhere. A font installed only on your Mac will be replaced on another machine.

## Keyboard shortcuts

### During a show

These always work, even with the MIDI keyboard unplugged.

| Key                       | Does                                                       |
| ------------------------- | ---------------------------------------------------------- |
| → ↓ Space Enter Page Down | Next slide                                                 |
| ← ↑ Backspace Page Up     | Previous slide (its transition plays in reverse)           |
| Home                      | First slide                                                |
| B or .                    | Black screen on or off                                     |
| H                         | Panic: clears black, resets animations, stays on the slide |
| K                         | Keys picture                                               |
| P                         | Piano sound                                                |
| L                         | Sound input                                                |
| M                         | Music: pause or resume, or start this slide's song         |
| X                         | Music: fade out and stop                                   |
| Esc                       | End the show                                               |

### While editing

| Key                | Does                                                 |
| ------------------ | ---------------------------------------------------- |
| ⌘N, ⌘O             | New deck, open                                       |
| ⌘S, ⇧⌘S            | Save, save as                                        |
| ⌘Z, ⇧⌘Z            | Undo, redo                                           |
| ⌘C, ⌘X, ⌘V         | Copy, cut, paste                                     |
| ⌘D                 | Duplicate the selection                              |
| ⌘A, Esc            | Select everything, select nothing                    |
| Arrows, ⇧Arrows    | Nudge by 1, by 10                                    |
| ⌘], ⌘[             | Bring forward, send backward (add ⇧ for all the way) |
| Delete             | Remove the selection                                 |
| ⌘M                 | New slide                                            |
| Page Down, Page Up | Next slide, previous slide                           |
| ⌘↩, ⇧⌘↩            | Present, rehearse                                    |
| ⇧⌘K, ⇧⌘P, ⇧⌘L      | Keys picture, piano sound, sound input               |
| ⇧⌘F                | Frames-per-second overlay                            |
| ? or F1            | Help                                                 |

## When something is not working

- **One press does something twice, or skips slides**: Stagekeys ignores the same press arriving on a second port and will not repeat a one-off action within about a seventh of a second. If it still happens, choose one port under Controls › Keyboard setup › Device (for the MPK mini IV, "MPK mini IV MIDI Port") instead of all devices.
- **Keys do nothing in a show**: use the computer keyboard (→, ←, B, H, Esc). Unplugging and replugging the controller reconnects it by itself.
- **A mapping does not fire in the editor**: in Controls, untick "Press a control to choose it".
- **A chord does not fire**: let go of every other key or pad (or untick "Only when no other key is held"), and press the keys closer together (or raise "Keys land within").
- **Sound-reactive slides do nothing**: check sound input is on and the meter moves. If it says blocked, allow the microphone for Stagekeys in System Settings › Privacy & Security. macOS may ask again after the app is reinstalled.
- **Sound-reactive slides are too twitchy or too dull**: change the sensitivity.
- **An animation looks stuck**: press H.
- **I cannot click something on the slide**: a full-slide element is on top. Lock or hide it under Layers.
- **The log**: Help › Open Log Folder.
