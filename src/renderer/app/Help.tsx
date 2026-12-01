import { useEffect } from 'react';
import { dispatch } from '../actions';
import { useAppStore } from './appStore';

const STEPS: readonly { title: string; text: string }[] = [
  {
    title: '1. Build slides',
    text: 'Add text, shapes, images and animations from the bar at the top; Animation lists them all, by kind, with a search. Click something to change it. In the studio layout its settings appear as cards on the desk under the slide, with position and arranging in the bar above them; in the classic layout, in Design on the right. The button beside ? switches between the two layouts. The chips between the slides on the left are the transitions: click one to change it. Notes for yourself go under the slide.',
  },
  {
    title: '2. Add music and sound',
    text: 'Sound gives the slide a song that plays when it arrives, and holds the piano and the sound input. Music, under the slide, shows which songs play over which slides.',
  },
  {
    title: '3. Plug in the keyboard',
    text: 'Animations react to any key straight away. Press Test in an animation’s settings, or just play, to see it in the editor. No keyboard to hand? Click the keys picture: it plays exactly like the real keys, here and in the presenter view.',
  },
  {
    title: '4. Decide what the controls do',
    text: 'Open Controls, press a pad, key or knob, and choose what it does: next slide, play an animation, turn a setting. “Map a chord” makes several keys held together act as one. Keyboard setup, under Controls, picks the device and shows the monitor.',
  },
  {
    title: '5. Rehearse, then present',
    text: 'Rehearse runs the show with a timer and tells you how long each slide took. Present does the same on the audience screen, chosen with the screen button beside Rehearse.',
  },
];

const SHOW_KEYS: readonly [string, string][] = [
  ['→  ↓  Space  Enter', 'Next slide'],
  ['←  ↑  Backspace', 'Previous slide (its transition plays in reverse)'],
  ['Home', 'First slide'],
  ['B  or  .', 'Black screen on or off'],
  ['H', 'Calm everything down: clears black, resets animations, stays on the slide'],
  ['K', 'Show or hide the keys picture'],
  ['P', 'Piano sound on or off'],
  ['L', 'Sound input (microphone) on or off'],
  ['M', 'Music: pause or resume (or start this slide’s song)'],
  ['X', 'Music: fade out and stop'],
  ['Esc', 'End the show'],
];

const EDITOR_KEYS: readonly [string, string][] = [
  ['⌘Z  ⇧⌘Z', 'Undo, redo'],
  ['⌘S  ⇧⌘S', 'Save, save as'],
  ['⌘D', 'Duplicate the selection'],
  ['⌘A  Esc', 'Select everything, select nothing'],
  ['Arrows  ⇧Arrows', 'Nudge by 1, by 10'],
  ['⌘]  ⌘[', 'Bring forward, send backward (add ⇧ for all the way)'],
  ['Delete', 'Remove the selection'],
  ['Page Down  Page Up', 'Next slide, previous slide'],
  ['⌘M', 'New slide'],
  ['⌘↩  ⇧⌘↩', 'Present, rehearse'],
  ['⇧⌘K  ⇧⌘P  ⇧⌘L', 'Keys picture, piano sound, sound input'],
  ['?  or  F1', 'This help'],
];

function Keys({ rows }: { rows: readonly [string, string][] }) {
  return (
    <dl className="help-keys">
      {rows.map(([keys, what]) => (
        <div key={keys}>
          <dt>{keys}</dt>
          <dd>{what}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The built-in help: how the app fits together, and every keyboard shortcut. */
export function Help() {
  const open = useAppStore((s) => s.help);
  const close = (): void => useAppStore.setState({ help: false });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={close}>
      <div
        className="modal help"
        role="dialog"
        aria-label="Stagekeys help"
        data-testid="help"
        onClick={(e) => e.stopPropagation()}
      >
        <h2>How Stagekeys works</h2>
        <div className="help-steps">
          {STEPS.map((step) => (
            <div key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </div>
          ))}
        </div>
        <h3>During a show</h3>
        <Keys rows={SHOW_KEYS} />
        <p className="hint">
          These always work, even if the MIDI keyboard is unplugged. On Windows use Ctrl where this
          says ⌘.
        </p>
        <h3>While editing</h3>
        <Keys rows={EDITOR_KEYS} />
        <p className="hint">
          The full guide, with every animation and setting, is docs/GUIDE.md in the Stagekeys
          repository.
        </p>
        <div className="modal-actions">
          <button className="primary" onClick={close} data-testid="help-close">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

/** A small "?" for places outside the toolbar. */
export function HelpButton() {
  return (
    <button className="link" onClick={() => dispatch({ type: 'view.toggleHelp' }, 'ui')}>
      How does this work?
    </button>
  );
}
