import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { dispatch } from '../actions';
import { getAnimation } from '../animations';
import {
  getCurrentSlide,
  getSelectedElements,
  updateElements,
  useDeckStore,
  type SlideElement,
} from '../deck';
import { PanelBoundary } from '../shared/PanelBoundary';
import { CanvasEditor } from './CanvasEditor';
import { MusicLane } from './Dock';
import { NumField, Section } from './fields';
import { alignOffsets, type AlignMode } from './geometry';
import { KeyboardPanel } from './KeyboardPanel';
import { StudioContext } from './layoutMode';
import { MappingPanel } from './MappingPanel';
import { NotesPanel } from './NotesPanel';
import {
  AnimationProps,
  ShapeLook,
  SlideProps,
  TextLook,
  TYPE_LABEL,
  type EditElements,
} from './PropertiesPanel';
import { SlideList } from './SlideList';
import { SoundPanel } from './SoundPanel';
import {
  DeckTools,
  Icon,
  InsertTools,
  RigTools,
  ShowTools,
  UndoRedo,
  type IconName,
} from './Toolbar';
import { useEditorUi, type ControlsView, type RightTab } from './uiStore';

/*
 * The studio layout. Three workspaces, each with the whole width: Design (the
 * slide, with a desk of settings cards under it), Controls (the controller,
 * large, with its editor beside it) and Sound (the music lane across the
 * slides, with music, piano and sound input under it). Same deck, same
 * actions, same components as the classic layout, arranged for less scrolling
 * and fewer menus.
 */

const WORKSPACES: { id: RightTab; label: string; icon: IconName; hint: string }[] = [
  { id: 'design', label: 'Design', icon: 'design', hint: 'Build the slides' },
  { id: 'controls', label: 'Controls', icon: 'controls', hint: 'Decide what each control does' },
  { id: 'sound', label: 'Sound', icon: 'music', hint: 'Music, the piano and sound input' },
];

function WorkspaceSwitch() {
  const ws = useEditorUi((s) => s.rightTab);
  return (
    <div className="ws-switch" role="tablist" aria-label="Workspace">
      {WORKSPACES.map((w) => (
        <button
          key={w.id}
          role="tab"
          aria-selected={ws === w.id}
          className={ws === w.id ? 'on' : ''}
          title={w.hint}
          onClick={() => useEditorUi.setState({ rightTab: w.id })}
          data-testid={`tab-${w.id}`}
        >
          <Icon name={w.icon} />
          {w.label}
        </button>
      ))}
    </div>
  );
}

function StudioBar() {
  return (
    <div className="toolbar studio-bar" data-testid="toolbar">
      <div className="bar-side">
        <DeckTools />
      </div>
      <WorkspaceSwitch />
      <div className="bar-side end">
        <RigTools
          onMidi={() => useEditorUi.setState({ rightTab: 'controls', controlsView: 'keyboard' })}
        />
        <ShowTools />
      </div>
    </div>
  );
}

// ── Design: the slide, a bar for what is selected, and the desk ────────────

const ALIGN_TOOLS: { mode: AlignMode; icon: IconName; label: string }[] = [
  { mode: 'left', icon: 'align-left', label: 'Align left' },
  { mode: 'centre', icon: 'align-centre', label: 'Align centre' },
  { mode: 'right', icon: 'align-right', label: 'Align right' },
  { mode: 'top', icon: 'align-top', label: 'Align top' },
  { mode: 'middle', icon: 'align-middle', label: 'Align middle' },
  { mode: 'bottom', icon: 'align-bottom', label: 'Align bottom' },
];

const ORDER_TOOLS: {
  to: 'front' | 'forward' | 'backward' | 'back';
  icon: IconName;
  label: string;
}[] = [
  { to: 'front', icon: 'front', label: 'Bring to front' },
  { to: 'forward', icon: 'forward', label: 'Bring forward' },
  { to: 'backward', icon: 'backward', label: 'Send backward' },
  { to: 'back', icon: 'back', label: 'Send to back' },
];

function useEdit(elements: SlideElement[]): EditElements {
  const idKey = elements.map((e) => e.id).join(',');
  return (change, field) =>
    updateElements(
      elements.map((e) => e.id),
      change,
      { label: 'Edit', coalesceKey: `prop:${field}:${idKey}` },
    );
}

/** What is selected, where it sits and how it is ordered, in one row above the desk. */
function SelectionBar({ elements }: { elements: SlideElement[] }) {
  const canvas = useDeckStore((s) => s.deck?.meta.canvas);
  const slideIndex = useDeckStore((s) =>
    s.deck ? s.deck.slides.findIndex((sl) => sl.id === s.currentSlideId) : -1,
  );
  const edit = useEdit(elements);
  const first = elements[0];

  if (!first || !canvas) {
    return (
      <div className="selection-bar empty" data-testid="selection-bar">
        <span className="sel-title">Slide {slideIndex + 1}</span>
        <span className="hint">
          Click something on the slide to change it. Its settings appear here, as cards.
        </span>
      </div>
    );
  }

  const single = elements.length === 1 ? first : null;
  const anim = single?.type === 'animation' ? single : null;
  const def = anim ? getAnimation(anim.animationId) : undefined;
  const align = (mode: AlignMode): void => {
    const offsets = alignOffsets(elements, mode, canvas);
    updateElements(
      elements.map((e) => e.id),
      (el) => {
        const o = offsets.get(el.id);
        if (!o) return;
        el.x = Math.round(el.x + o.x);
        el.y = Math.round(el.y + o.y);
      },
      { label: 'Align' },
    );
  };

  return (
    <div className="selection-bar" data-testid="selection-bar">
      <div className="sel-name">
        {single ? (
          <input
            type="text"
            className="sel-title"
            value={single.name}
            placeholder={def ? def.name : TYPE_LABEL[single.type]}
            aria-label="Name"
            title={
              def ? `${def.name}. ${def.description} Click to rename it.` : 'Click to rename it'
            }
            onChange={(e) => edit((el) => void (el.name = e.target.value), 'name')}
          />
        ) : (
          <span className="sel-title">{elements.length} things</span>
        )}
        {anim && (
          <button
            className="test-button"
            onClick={() => dispatch({ type: 'anim.trigger', elementId: anim.id, value: 1 }, 'ui')}
            title="Play it as if a key were pressed"
            data-testid="anim-test"
          >
            Test
          </button>
        )}
      </div>

      <div className="sel-group sel-numbers" aria-label="Position and size">
        <NumField
          label="X"
          testId="prop-x"
          value={first.x}
          onChange={(v) => edit((el) => void (el.x = v), 'x')}
        />
        <NumField
          label="Y"
          testId="prop-y"
          value={first.y}
          onChange={(v) => edit((el) => void (el.y = v), 'y')}
        />
        <NumField
          label="W"
          value={first.width}
          min={1}
          onChange={(v) => edit((el) => void (el.width = v), 'w')}
        />
        <NumField
          label="H"
          value={first.height}
          min={1}
          onChange={(v) => edit((el) => void (el.height = v), 'h')}
        />
        <NumField
          label="↻"
          value={first.rotation}
          min={-360}
          max={360}
          onChange={(v) => edit((el) => void (el.rotation = v), 'rot')}
        />
        <NumField
          label="Opacity"
          value={first.opacity}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => edit((el) => void (el.opacity = v), 'opacity')}
        />
      </div>

      <div className="sel-group" aria-label="Align">
        {ALIGN_TOOLS.map((a) => (
          <button
            key={a.mode}
            className="tool"
            onClick={() => align(a.mode)}
            title={single ? `${a.label} on the slide` : a.label}
            aria-label={a.label}
          >
            <Icon name={a.icon} />
          </button>
        ))}
      </div>

      <div className="sel-group" aria-label="Order">
        {ORDER_TOOLS.map((o) => (
          <button
            key={o.to}
            className="tool"
            onClick={() => dispatch({ type: 'edit.order', to: o.to }, 'ui')}
            title={o.label}
            aria-label={o.label}
          >
            <Icon name={o.icon} />
          </button>
        ))}
      </div>

      <div className="sel-group" aria-label="Lock, hide, duplicate, delete">
        <button
          className={first.locked ? 'tool toggle on' : 'tool toggle'}
          aria-pressed={first.locked}
          onClick={() => edit((el) => void (el.locked = !first.locked), 'locked')}
          title={first.locked ? 'Locked: click to unlock' : 'Lock it in place'}
          aria-label="Locked"
        >
          <Icon name="lock" />
        </button>
        <button
          className={first.hidden ? 'tool toggle on' : 'tool toggle'}
          aria-pressed={first.hidden}
          onClick={() => edit((el) => void (el.hidden = !first.hidden), 'hidden')}
          title={first.hidden ? 'Hidden: click to show' : 'Hide it'}
          aria-label="Hidden"
        >
          <Icon name="eye" />
        </button>
        <button
          className="tool"
          onClick={() => dispatch({ type: 'edit.duplicate' }, 'ui')}
          title="Duplicate (⌘D)"
          aria-label="Duplicate"
        >
          <Icon name="duplicate" />
        </button>
        <button
          className="tool danger"
          onClick={() => dispatch({ type: 'edit.delete' }, 'ui')}
          title="Delete (⌫)"
          aria-label="Delete"
        >
          <Icon name="trash" />
        </button>
      </div>
    </div>
  );
}

/**
 * Cards in columns that run off to the right when there are many. macOS hides
 * scrollbars, so arrows show when there is more to either side.
 */
function DeskFlow({ children, testId }: { children: ReactNode; testId?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const check = (): void => {
      const left = el.scrollLeft > 4;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setMore((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    el.addEventListener('scroll', check, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', check);
    };
  }, []);
  const page = (dir: 1 | -1): void => {
    const el = box.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };
  return (
    <div className="desk-wrap">
      <div className="desk-flow" ref={box} data-testid={testId}>
        {children}
      </div>
      {more.left && (
        <button className="desk-more left" onClick={() => page(-1)} aria-label="Earlier cards">
          ‹
        </button>
      )}
      {more.right && (
        <button
          className="desk-more right"
          onClick={() => page(1)}
          aria-label="More cards"
          data-testid="desk-more"
        >
          ›
        </button>
      )}
    </div>
  );
}

/** The settings of what is selected, as cards side by side. */
function ElementDesk({ elements }: { elements: SlideElement[] }) {
  const edit = useEdit(elements);
  const single = elements.length === 1 ? elements[0] : undefined;
  if (!single) {
    return (
      <DeskFlow>
        <Section title={`${elements.length} things selected`}>
          <p className="hint">
            Move, size, align and order them together in the bar above. Select one to change how it
            looks.
          </p>
        </Section>
      </DeskFlow>
    );
  }
  if (single.type === 'text') {
    return (
      <DeskFlow>
        <TextLook el={single} edit={edit} />
      </DeskFlow>
    );
  }
  if (single.type === 'shape') {
    return (
      <DeskFlow>
        <ShapeLook el={single} edit={edit} />
      </DeskFlow>
    );
  }
  if (single.type === 'image') {
    return (
      <DeskFlow>
        <Section title="Image">
          <p className="hint">Move, size, align and order it in the bar above.</p>
        </Section>
      </DeskFlow>
    );
  }
  const def = getAnimation(single.animationId);
  return (
    <DeskFlow testId="animation-desk">
      {def && (
        <Section title="What it does">
          <p className="hint">{def.description}</p>
        </Section>
      )}
      <AnimationProps el={single} view="look" />
      <AnimationProps el={single} view="play" />
    </DeskFlow>
  );
}

/** With nothing selected: the slide's notes, name, background, song and layers. */
function SlideDesk() {
  const slide = useDeckStore((s) => getCurrentSlide(s));
  if (!slide) return null;
  return (
    <div className="desk-grid slide-desk">
      <Section title="Speaker notes">
        <NotesPanel />
      </Section>
      <SlideProps />
    </div>
  );
}

const DESK_KEY = 'stagekeys.studio.deskHeight';

function readDeskHeight(): number {
  try {
    const saved = Number(globalThis.localStorage?.getItem(DESK_KEY));
    return Number.isFinite(saved) && saved >= 160 ? saved : 360;
  } catch {
    return 360;
  }
}

/** The desk's height, dragged from its top edge and remembered on this computer. */
function useDeskHeight(): [number, (e: PointerEvent<HTMLDivElement>) => void] {
  const [height, setHeight] = useState(readDeskHeight);
  const drag = useRef<{ startY: number; startH: number } | null>(null);
  const latest = useRef(height);
  latest.current = height;

  const onPointerDown = useCallback((e: PointerEvent<HTMLDivElement>) => {
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY, startH: latest.current };
    const move = (ev: globalThis.PointerEvent): void => {
      const d = drag.current;
      if (!d) return;
      const max = Math.max(200, window.innerHeight - 320);
      setHeight(Math.round(Math.min(max, Math.max(160, d.startH - (ev.clientY - d.startY)))));
    };
    const up = (): void => {
      drag.current = null;
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      try {
        globalThis.localStorage?.setItem(DESK_KEY, String(latest.current));
      } catch {
        // Not remembered; harmless.
      }
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  }, []);
  return [height, onPointerDown];
}

function DesignWorkspace() {
  const selected = useDeckStore(useShallow((s) => getSelectedElements(s)));
  const [deskHeight, startResize] = useDeskHeight();
  return (
    <div className="design-ws">
      <div className="stage-bar">
        <InsertTools />
        <UndoRedo />
      </div>
      <div className="stage">
        <PanelBoundary name="Canvas">
          <CanvasEditor />
        </PanelBoundary>
      </div>
      <div
        className="desk-handle"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Drag to make the desk taller or shorter"
        title="Drag to make the desk taller or shorter"
        onPointerDown={startResize}
      />
      <SelectionBar elements={selected} />
      <div className="desk" style={{ height: deskHeight }} data-testid="desk">
        <PanelBoundary name="Desk">
          {selected.length > 0 ? <ElementDesk elements={selected} /> : <SlideDesk />}
        </PanelBoundary>
      </div>
    </div>
  );
}

// ── Controls and Sound ─────────────────────────────────────────────────────

const CONTROLS_VIEWS: { id: ControlsView; label: string }[] = [
  { id: 'mappings', label: 'What controls do' },
  { id: 'keyboard', label: 'Keyboard setup' },
];

function ControlsWorkspace({ virtualKeyboard }: { virtualKeyboard: boolean }) {
  const view = useEditorUi((s) => s.controlsView);
  return (
    <div className="controls-ws">
      <div className="subtabs ws-subtabs" role="tablist" aria-label="Controls">
        {CONTROLS_VIEWS.map((v) => (
          <button
            key={v.id}
            role="tab"
            aria-selected={view === v.id}
            className={view === v.id ? 'on' : ''}
            onClick={() => useEditorUi.setState({ controlsView: v.id })}
            data-testid={`controls-${v.id}`}
          >
            {v.label}
          </button>
        ))}
      </div>
      {view === 'mappings' ? (
        <PanelBoundary name="Mappings">
          <MappingPanel wide />
        </PanelBoundary>
      ) : (
        <PanelBoundary name="Keyboard">
          <KeyboardPanel virtualKeyboard={virtualKeyboard} desk />
        </PanelBoundary>
      )}
    </div>
  );
}

function SoundWorkspace() {
  return (
    <div className="sound-ws">
      <section className="lane-stage">
        <h2>Music across the slides</h2>
        <PanelBoundary name="Music lane">
          <MusicLane large />
        </PanelBoundary>
      </section>
      <PanelBoundary name="Sound">
        <SoundPanel desk />
      </PanelBoundary>
    </div>
  );
}

/** The studio layout of the editor. Every panel sits in its own error boundary. */
export function StudioEditor({ virtualKeyboard }: { virtualKeyboard: boolean }) {
  const ws = useEditorUi((s) => s.rightTab);
  return (
    <StudioContext.Provider value={true}>
      <div className="studio" data-testid="editor" data-layout="studio">
        <PanelBoundary name="Top bar">
          <StudioBar />
        </PanelBoundary>
        <div className="studio-body">
          <aside className="left">
            <PanelBoundary name="Slides">
              <SlideList />
            </PanelBoundary>
          </aside>
          <main className="studio-main">
            {ws === 'design' && <DesignWorkspace />}
            {ws === 'controls' && <ControlsWorkspace virtualKeyboard={virtualKeyboard} />}
            {ws === 'sound' && <SoundWorkspace />}
          </main>
        </div>
      </div>
    </StudioContext.Provider>
  );
}
