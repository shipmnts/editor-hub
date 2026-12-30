// The example shown in the toolbar picker. `at` is the history index its load is recorded at; Puck records it
// 250 ms later (`recorded`). Undo past that index takes the example off the page, so the label clears.
export type LoadedExample = { id: string; at: number; recorded: boolean };

export const startExample = (id: string, historyIndex: number): LoadedExample => ({ id, at: historyIndex + 1, recorded: false });

// Returns the same object when nothing changes, so callers can skip a state update.
export function trackExample(loaded: LoadedExample | null, historyIndex: number): LoadedExample | null {
  if (!loaded) return loaded;
  if (!loaded.recorded) return historyIndex >= loaded.at ? { ...loaded, recorded: true } : loaded;
  return historyIndex < loaded.at ? null : loaded;
}
