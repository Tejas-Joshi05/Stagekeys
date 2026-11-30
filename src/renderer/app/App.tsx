import { useDeckStore } from '../deck';
import { Editor, StudioEditor } from '../editor';
import { PresenterView, RehearsalReport, usePresenterStore } from '../presenter';
import { PanelBoundary } from '../shared/PanelBoundary';
import { useSettings } from '../shared/settings';
import { useAppStore } from './appStore';
import { ConfirmModal } from './Confirm';
import { Help } from './Help';
import { Notices } from './Notices';
import { OpenErrorModal, Welcome } from './Welcome';

export function App() {
  const hasDeck = useDeckStore((s) => s.deck !== null);
  const presenting = usePresenterStore((s) => s.active);
  const info = useAppStore((s) => s.info);
  const virtualKeyboard = info !== null && (info.isDev || info.e2e);
  const layout = useSettings((s) => s.editor.layout);

  return (
    <>
      {presenting ? (
        <PanelBoundary name="Presenter view">
          <PresenterView />
        </PanelBoundary>
      ) : hasDeck ? (
        layout === 'studio' ? (
          <StudioEditor virtualKeyboard={virtualKeyboard} />
        ) : (
          <Editor virtualKeyboard={virtualKeyboard} />
        )
      ) : (
        <PanelBoundary name="Welcome">
          <Welcome />
        </PanelBoundary>
      )}
      <RehearsalReport />
      {!presenting && <Help />}
      <OpenErrorModal />
      {!presenting && <ConfirmModal />}
      <Notices />
    </>
  );
}
