import { create } from 'zustand';

/**
 * The editor's three workspaces, one question each:
 * what is on the slide (design), what your hands do (controls), what people hear (sound).
 */
export type RightTab = 'design' | 'controls' | 'sound';

/** Inside Controls: what each control does, or the keyboard itself (device, setup, monitor). */
export type ControlsView = 'mappings' | 'keyboard';

interface EditorUiState {
  rightTab: RightTab;
  controlsView: ControlsView;
  fpsVisible: boolean;
  /** Mapping card to expand and scroll to (set when a mapping is created from elsewhere). */
  focusMappingId: string | null;
}

export const useEditorUi = create<EditorUiState>(() => ({
  rightTab: 'design',
  controlsView: 'mappings',
  fpsVisible: false,
  focusMappingId: null,
}));

/** Opens Controls on the mapping list, optionally showing one mapping. */
export function showMappings(focusMappingId: string | null = null): void {
  useEditorUi.setState({ rightTab: 'controls', controlsView: 'mappings', focusMappingId });
}
