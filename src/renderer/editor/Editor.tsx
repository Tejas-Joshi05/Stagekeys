import { PanelBoundary } from '../shared/PanelBoundary';
import { CanvasEditor } from './CanvasEditor';
import { Dock } from './Dock';
import { KeyboardPanel } from './KeyboardPanel';
import { MappingPanel } from './MappingPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { SlideList } from './SlideList';
import { SoundPanel } from './SoundPanel';
import { Toolbar } from './Toolbar';
import { useEditorUi, type ControlsView, type RightTab } from './uiStore';

/** One question per tab: what is on the slide, what your hands do, what people hear. */
const TABS: { id: RightTab; label: string; hint: string }[] = [
  { id: 'design', label: 'Design', hint: 'The slide, and whatever is selected on it' },
  { id: 'controls', label: 'Controls', hint: 'What each pad, key, knob and chord does' },
  { id: 'sound', label: 'Sound', hint: 'Music, the piano and the sound input' },
];

const CONTROLS_VIEWS: { id: ControlsView; label: string }[] = [
  { id: 'mappings', label: 'What controls do' },
  { id: 'keyboard', label: 'Keyboard setup' },
];

function ControlsTab({ virtualKeyboard }: { virtualKeyboard: boolean }) {
  const view = useEditorUi((s) => s.controlsView);
  return (
    <>
      <div className="subtabs" role="tablist" aria-label="Controls">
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
          <MappingPanel />
        </PanelBoundary>
      ) : (
        <PanelBoundary name="Keyboard">
          <KeyboardPanel virtualKeyboard={virtualKeyboard} />
        </PanelBoundary>
      )}
    </>
  );
}

/** The editing workspace. Every panel sits in its own error boundary. */
export function Editor({ virtualKeyboard }: { virtualKeyboard: boolean }) {
  const tab = useEditorUi((s) => s.rightTab);
  return (
    <div className="editor" data-testid="editor" data-layout="classic">
      <PanelBoundary name="Toolbar">
        <Toolbar />
      </PanelBoundary>
      <div className="editor-body">
        <aside className="left">
          <PanelBoundary name="Slides">
            <SlideList />
          </PanelBoundary>
        </aside>
        <main className="centre">
          <PanelBoundary name="Canvas">
            <CanvasEditor />
          </PanelBoundary>
          <PanelBoundary name="Dock">
            <Dock />
          </PanelBoundary>
        </main>
        <aside className="right">
          <div className="tabs" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                className={`tab-${t.id}${tab === t.id ? ' on' : ''}`}
                onClick={() => useEditorUi.setState({ rightTab: t.id })}
                title={t.hint}
                data-testid={`tab-${t.id}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {tab === 'design' && (
            <PanelBoundary name="Design">
              <PropertiesPanel />
            </PanelBoundary>
          )}
          {tab === 'controls' && <ControlsTab virtualKeyboard={virtualKeyboard} />}
          {tab === 'sound' && (
            <PanelBoundary name="Sound">
              <SoundPanel />
            </PanelBoundary>
          )}
        </aside>
      </div>
    </div>
  );
}
