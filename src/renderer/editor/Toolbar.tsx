import { useEffect, useState, type ReactNode } from 'react';
import type { DisplayInfo } from '../../ipc/contract';
import { dispatch, type Action } from '../actions';
import { setTargetMinutes, setTitle, useDeckStore } from '../deck';
import { MidiStatusBadge, useMidiStore } from '../midi';
import { setShowDisplay, usePresenterStore } from '../presenter';
import { api } from '../shared/api';
import { useSettings } from '../shared/settings';
import { AnimationBrowser } from './AnimationBrowser';
import { Popover } from './Popover';
import { useEditorUi } from './uiStore';

/** Small line icons, drawn on a 16-unit grid with the current text colour. */
const ICONS: Record<string, ReactNode> = {
  undo: <path d="M6 4 2.5 7.5 6 11M3 7.5h6.5a3.5 3.5 0 0 1 0 7H8" />,
  redo: <path d="m10 4 3.5 3.5L10 11m3-3.5H6.5a3.5 3.5 0 0 0 0 7H8" />,
  text: <path d="M3 3.5h10M8 3.5v10M6 13.5h4" />,
  rect: <rect x="2.5" y="4" width="11" height="8.5" rx="1" />,
  ellipse: <ellipse cx="8" cy="8.25" rx="5.5" ry="4.5" />,
  line: <path d="M3 13 13 3" />,
  image: (
    <>
      <rect x="2" y="3" width="12" height="10" rx="1" />
      <path d="m2.5 11 3.5-3.5 3 3 2-2 2.5 2.5" />
      <circle cx="10.5" cy="6" r="1" />
    </>
  ),
  piano: (
    <>
      <rect x="2" y="3" width="12" height="10" rx="1" />
      <path d="M5.5 3v10M8 3v10M10.5 3v10" />
    </>
  ),
  sound: (
    <>
      <rect x="6" y="2" width="4" height="7.5" rx="2" />
      <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2M5.5 14h5" />
    </>
  ),
  keys: (
    <>
      <rect x="1.5" y="4" width="13" height="8" rx="1.5" />
      <path d="M4 9.5h2M7 9.5h2M10 9.5h2M4 6.5h1.5M9.5 6.5h2.5" />
    </>
  ),
  animation: (
    <>
      <path d="M8 2v3M8 11v3M2 8h3M11 8h3" />
      <path d="m4 4 1.5 1.5M10.5 10.5 12 12M12 4l-1.5 1.5M5.5 10.5 4 12" />
    </>
  ),
  screen: (
    <>
      <rect x="1.5" y="2.5" width="13" height="8.5" rx="1" />
      <path d="M5.5 14h5M8 11v3" />
    </>
  ),
  chevron: <path d="m4.5 6.5 3.5 3.5 3.5-3.5" />,
  design: <path d="M3 13l1-3.5L11 2.5l2.5 2.5L6.5 12 3 13zM9.5 4l2.5 2.5" />,
  controls: (
    <>
      <path d="M4 2.5v11M8 2.5v11M12 2.5v11" />
      <rect x="2.5" y="8.5" width="3" height="2" rx="0.5" />
      <rect x="6.5" y="4.5" width="3" height="2" rx="0.5" />
      <rect x="10.5" y="10" width="3" height="2" rx="0.5" />
    </>
  ),
  music: (
    <>
      <path d="M6 12V3.5l7-1.5V10.5" />
      <circle cx="4.5" cy="12" r="1.8" />
      <circle cx="11.5" cy="10.5" r="1.8" />
    </>
  ),
  'align-left': <path d="M2.5 2v12M5 5h8M5 11h5" />,
  'align-centre': <path d="M8 2v12M3.5 5h9M5 11h6" />,
  'align-right': <path d="M13.5 2v12M3 5h8M6 11h5" />,
  'align-top': <path d="M2 2.5h12M5 5v8M11 5v5" />,
  'align-middle': <path d="M2 8h12M5 3.5v9M11 5v6" />,
  'align-bottom': <path d="M2 13.5h12M5 3v8M11 6v5" />,
  front: (
    <>
      <rect x="2.5" y="6.5" width="7" height="7" rx="1" />
      <rect x="6.5" y="2.5" width="7" height="7" rx="1" fill="currentColor" />
    </>
  ),
  forward: <path d="M8 13V4M4.5 7.5 8 4l3.5 3.5" />,
  backward: <path d="M8 3v9M4.5 8.5 8 12l3.5-3.5" />,
  back: (
    <>
      <rect x="2.5" y="6.5" width="7" height="7" rx="1" fill="currentColor" />
      <rect x="6.5" y="2.5" width="7" height="7" rx="1" />
    </>
  ),
  duplicate: (
    <>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1" />
      <path d="M3.5 10.5h-1v-8h8v1" />
    </>
  ),
  trash: <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9" />,
  lock: (
    <>
      <rect x="3.5" y="7.5" width="9" height="6" rx="1" />
      <path d="M5.5 7.5V5.5a2.5 2.5 0 0 1 5 0v2" />
    </>
  ),
  eye: (
    <>
      <path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
    </>
  ),
  layout: (
    <>
      <rect x="2" y="2.5" width="12" height="11" rx="1" />
      <path d="M2 9.5h12M7 9.5v4" />
    </>
  ),
};

export type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon-svg" viewBox="0 0 16 16" aria-hidden>
      {ICONS[name]}
    </svg>
  );
}

export function SaveStatus() {
  const dirty = useDeckStore((s) => s.revision !== s.savedRevision);
  const error = useDeckStore((s) => s.saveError);
  const isDraft = useDeckStore((s) => s.isDraft);
  if (error) {
    return (
      <span className="save-status error" title={error} data-testid="save-status">
        Not saved: {error}
      </span>
    );
  }
  return (
    <span
      className={dirty ? 'save-status pending' : 'save-status'}
      data-testid="save-status"
      title={isDraft ? 'Kept safe as a draft. Use Save to choose where the deck lives.' : undefined}
    >
      {dirty ? 'Saving…' : isDraft ? 'Draft' : 'Saved'}
    </span>
  );
}

/** Which screen the audience sees and how long the talk should take. */
export function ShowSetup() {
  const displayId = usePresenterStore((s) => s.displayId);
  const targetMinutes = useDeckStore((s) => s.deck?.meta.targetMinutes ?? 0);
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  useEffect(() => {
    const refresh = () => void api().listDisplays().then(setDisplays);
    refresh();
    // Displays come and go (projector plugged in); re-read when the window regains focus.
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);
  const fallback = (displays.find((d) => !d.primary) ?? displays[0])?.id;
  const value = displays.some((d) => d.id === displayId) ? displayId : fallback;
  const shown = displays.find((d) => d.id === value);
  const screenName = shown ? (shown.primary ? 'This screen' : shown.label) : 'Screen';

  return (
    <Popover
      className="tool show-setup"
      align="right"
      testId="show-setup"
      title="Where the audience sees the show, and how long the talk should take"
      label={
        <>
          <Icon name="screen" />
          <span className="tool-label">{screenName}</span>
          {targetMinutes > 0 && <span className="show-minutes">{targetMinutes} min</span>}
          <Icon name="chevron" />
        </>
      }
      panelClassName="show-setup-panel"
    >
      {() => (
        <>
          <label className="field wide">
            <span>Audience screen</span>
            <select
              aria-label="Screen the audience sees"
              value={value ?? ''}
              onChange={(e) => setShowDisplay(Number(e.target.value))}
            >
              {displays.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.primary ? 'This screen' : d.label} ({d.width}×{d.height})
                </option>
              ))}
            </select>
          </label>
          <label className="field wide">
            <span>Talk length in minutes</span>
            <input
              type="number"
              min={0}
              max={600}
              step={1}
              placeholder="No countdown"
              value={targetMinutes > 0 ? targetMinutes : ''}
              onChange={(e) =>
                setTargetMinutes(e.target.value.trim() === '' ? 0 : Number(e.target.value))
              }
              aria-label="Talk length in minutes"
              data-testid="talk-length"
            />
          </label>
          <p className="hint">The presenter view counts down to the talk length.</p>
        </>
      )}
    </Popover>
  );
}

const FILE_ITEMS: { label: string; keys?: string; action: Action; testId?: string }[] = [
  { label: 'New deck', keys: '⌘N', action: { type: 'file.new' } },
  { label: 'Open…', keys: '⌘O', action: { type: 'file.open' } },
  { label: 'Save', keys: '⌘S', action: { type: 'file.save' }, testId: 'save' },
  { label: 'Save as…', keys: '⇧⌘S', action: { type: 'file.saveAs' } },
  { label: 'Export slides as PNG…', action: { type: 'file.exportPng' } },
  { label: 'Export slides as PDF…', action: { type: 'file.exportPdf' } },
];

export function FileMenu() {
  return (
    <Popover
      className="quiet file-menu"
      testId="file-menu"
      label={
        <>
          File <Icon name="chevron" />
        </>
      }
      panelClassName="menu"
    >
      {(close) =>
        FILE_ITEMS.map((item) => (
          <button
            key={item.label}
            className="menu-item"
            data-testid={item.testId}
            onClick={() => {
              close();
              dispatch(item.action, 'ui');
            }}
          >
            <span>{item.label}</span>
            {item.keys && <kbd>{item.keys}</kbd>}
          </button>
        ))
      }
    </Popover>
  );
}

export function UndoRedo() {
  const canUndo = useDeckStore((s) => s.canUndo);
  const canRedo = useDeckStore((s) => s.canRedo);
  const undoLabel = useDeckStore((s) => s.undoLabel);
  const redoLabel = useDeckStore((s) => s.redoLabel);
  return (
    <div className="tool-group">
      <button
        className="tool"
        onClick={() => dispatch({ type: 'edit.undo' }, 'ui')}
        disabled={!canUndo}
        title={undoLabel ? `Undo ${undoLabel} (⌘Z)` : 'Undo (⌘Z)'}
        aria-label="Undo"
        data-testid="undo"
      >
        <Icon name="undo" />
      </button>
      <button
        className="tool"
        onClick={() => dispatch({ type: 'edit.redo' }, 'ui')}
        disabled={!canRedo}
        title={redoLabel ? `Redo ${redoLabel} (⇧⌘Z)` : 'Redo (⇧⌘Z)'}
        aria-label="Redo"
        data-testid="redo"
      >
        <Icon name="redo" />
      </button>
    </div>
  );
}

/** Text, shapes, images and the animation browser. */
export function InsertTools() {
  const act = (action: Action) => () => dispatch(action, 'ui');
  return (
    <div className="tool-group insert" aria-label="Add to slide">
      <button
        className="tool labelled"
        onClick={act({ type: 'element.add', kind: 'text' })}
        data-testid="add-text"
        title="Add text"
      >
        <Icon name="text" />
        Text
      </button>
      <span className="shape-tools">
        <button
          className="tool"
          onClick={act({ type: 'element.add', kind: 'rect' })}
          data-testid="add-rect"
          title="Add rectangle"
          aria-label="Rectangle"
        >
          <Icon name="rect" />
        </button>
        <button
          className="tool"
          onClick={act({ type: 'element.add', kind: 'ellipse' })}
          title="Add ellipse"
          aria-label="Ellipse"
        >
          <Icon name="ellipse" />
        </button>
        <button
          className="tool"
          onClick={act({ type: 'element.add', kind: 'line' })}
          title="Add line"
          aria-label="Line"
        >
          <Icon name="line" />
        </button>
      </span>
      <button
        className="tool labelled"
        onClick={act({ type: 'element.add', kind: 'image' })}
        title="Add images"
      >
        <Icon name="image" />
        Image
      </button>
      <Popover
        className="tool labelled add-animation"
        testId="add-animation"
        title="Add an animation"
        panelClassName="anim-popover"
        label={
          <>
            <Icon name="animation" />
            Animation
            <Icon name="chevron" />
          </>
        }
      >
        {(close) => (
          <AnimationBrowser
            onChoose={(animationId) => {
              close();
              dispatch({ type: 'element.add', kind: 'animation', animationId }, 'ui');
              useEditorUi.setState({ rightTab: 'design', elementView: 'look' });
            }}
          />
        )}
      </Popover>
    </div>
  );
}

/** What is plugged in and what is switched on, then help and the layout switch. */
export function RigTools({ onMidi }: { onMidi: () => void }) {
  const midiStatus = useMidiStore((s) => s.status);
  const midiDetail = useMidiStore((s) => s.detail);
  const piano = useSettings((s) => s.piano.enabled);
  const soundIn = useSettings((s) => s.audioInput.enabled);
  const keys = useSettings((s) => s.keysOverlay.control);
  const layout = useSettings((s) => s.editor.layout);
  const act = (action: Action) => () => dispatch(action, 'ui');
  return (
    <div className="tool-group rig" aria-label="Rig">
      <button
        className="tool midi-button"
        onClick={onMidi}
        title="MIDI device, controller setup and the monitor"
        data-testid="open-keyboard"
      >
        <MidiStatusBadge status={midiStatus} detail={midiDetail} />
      </button>
      <button
        className={piano ? 'tool toggle on' : 'tool toggle'}
        onClick={act({ type: 'audio.togglePiano' })}
        aria-pressed={piano}
        aria-label="Piano sound"
        title={piano ? 'Piano sound is on (⇧⌘P)' : 'Piano sound is off (⇧⌘P)'}
        data-testid="toggle-piano"
      >
        <Icon name="piano" />
      </button>
      <button
        className={soundIn ? 'tool toggle on' : 'tool toggle'}
        onClick={act({ type: 'audio.toggleInput' })}
        aria-pressed={soundIn}
        aria-label="Sound input"
        title={soundIn ? 'Sound input is on (⇧⌘L)' : 'Sound input is off (⇧⌘L)'}
        data-testid="toggle-sound-input"
      >
        <Icon name="sound" />
      </button>
      <button
        className={keys ? 'tool toggle on' : 'tool toggle'}
        onClick={act({ type: 'view.toggleKeys' })}
        aria-pressed={keys}
        aria-label="Keys picture"
        title={keys ? 'Hide the keys picture (⇧⌘K)' : 'Show the keys picture (⇧⌘K)'}
        data-testid="toggle-keys"
      >
        <Icon name="keys" />
      </button>
      <button
        className="tool"
        onClick={act({ type: 'view.toggleHelp' })}
        title="How to use Stagekeys, and every shortcut (?)"
        aria-label="Help"
        data-testid="open-help"
      >
        ?
      </button>
      <button
        className="tool layout-toggle"
        onClick={act({ type: 'view.toggleLayout' })}
        title={
          layout === 'studio'
            ? 'Switch to the classic layout: one panel on the right'
            : 'Switch to the studio layout: workspaces and a desk under the slide'
        }
        aria-label={
          layout === 'studio' ? 'Switch to the classic layout' : 'Switch to the studio layout'
        }
        data-testid="layout-toggle"
      >
        <Icon name="layout" />
        <span className="tool-label">{layout === 'studio' ? 'Classic' : 'Studio'}</span>
      </button>
    </div>
  );
}

/** Which screen, how long, Rehearse and Present. */
export function ShowTools() {
  const act = (action: Action) => () => dispatch(action, 'ui');
  return (
    <div className="tool-group show">
      <ShowSetup />
      <button
        onClick={act({ type: 'show.start', rehearsal: true })}
        data-testid="rehearse"
        title="Present with a timer (⇧⌘↩)"
      >
        Rehearse
      </button>
      <button
        className="primary"
        onClick={act({ type: 'show.start', rehearsal: false })}
        data-testid="present"
        title="Present (⌘↩)"
      >
        Present
      </button>
    </div>
  );
}

/** The deck: what it is called, its file, whether it is safe. */
export function DeckTools() {
  const title = useDeckStore((s) => s.deck?.meta.title ?? '');
  return (
    <div className="tool-group deck">
      <span className="wordmark" aria-hidden>
        sk
      </span>
      <input
        className="deck-title"
        value={title}
        placeholder="Deck title"
        aria-label="Deck title"
        onChange={(e) => setTitle(e.target.value)}
        data-testid="deck-title"
      />
      <SaveStatus />
      <FileMenu />
    </div>
  );
}

/** The classic layout's top bar. */
export function Toolbar() {
  return (
    <div className="toolbar" data-testid="toolbar">
      <DeckTools />
      <UndoRedo />
      <InsertTools />
      <span className="spacer" />
      <RigTools
        onMidi={() => useEditorUi.setState({ rightTab: 'controls', controlsView: 'keyboard' })}
      />
      <ShowTools />
    </div>
  );
}
