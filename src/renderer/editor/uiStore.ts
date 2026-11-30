import { create } from 'zustand';

/**
 * The three questions the right-hand side answers:
 * what is on the slide (design), what your hands do (controls), what people hear (sound).
 */
export type RightTab = 'design' | 'controls' | 'sound';

/** Inside Controls: what each control does, or the keyboard itself (device, setup, monitor). */
export type ControlsView = 'mappings' | 'keyboard';

/** Inside an element's settings: how it looks, what drives it, where it sits. */
export type ElementView = 'look' | 'play' | 'layout';

/** Under the canvas: speaker notes, or the deck's music laid out across the slides. */
export type DockTab = 'notes' | 'music';

interface EditorUiState {
  rightTab: RightTab;
  controlsView: ControlsView;
  elementView: ElementView;
  dockTab: DockTab;
  fpsVisible: boolean;
  /** Mapping card to expand and scroll to (set when a mapping is created from elsewhere). */
  focusMappingId: string | null;
}

export const useEditorUi = create<EditorUiState>(() => ({
  rightTab: 'design',
  controlsView: 'mappings',
  elementView: 'look',
  dockTab: 'notes',
  fpsVisible: false,
  focusMappingId: null,
}));

/** Opens Controls on the mapping list, optionally showing one mapping. */
export function showMappings(focusMappingId: string | null = null): void {
  useEditorUi.setState({ rightTab: 'controls', controlsView: 'mappings', focusMappingId });
}
