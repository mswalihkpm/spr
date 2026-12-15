export interface SelectionModifierEvent {
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
}

/**
 * Standard multi-row selection handler supporting:
 * 1. Shift + Click: Range selection between the anchor row and the clicked row.
 * 2. Ctrl / Cmd + Click: Individual row toggle.
 * 3. Normal Click: Individual row toggle (preserving multi-select friendliness).
 */
export function computeNextSelection(
  orderedIds: string[],
  currentSelected: string[],
  clickedId: string,
  lastAnchorId: string | null,
  event?: SelectionModifierEvent
): { nextSelected: string[]; nextAnchor: string } {
  const isShift = Boolean(event?.shiftKey);

  if (isShift && lastAnchorId) {
    const anchorIdx = orderedIds.indexOf(lastAnchorId);
    const clickIdx = orderedIds.indexOf(clickedId);
    if (anchorIdx !== -1 && clickIdx !== -1) {
      const start = Math.min(anchorIdx, clickIdx);
      const end = Math.max(anchorIdx, clickIdx);
      const rangeIds = orderedIds.slice(start, end + 1);
      const merged = new Set(currentSelected);
      rangeIds.forEach((id) => merged.add(id));
      return {
        nextSelected: Array.from(merged),
        nextAnchor: lastAnchorId,
      };
    }
  }

  // Ctrl+Click, Cmd+Click, or normal Click -> toggle individual item
  const exists = currentSelected.includes(clickedId);
  const nextSelected = exists
    ? currentSelected.filter((id) => id !== clickedId)
    : [...currentSelected, clickedId];

  return {
    nextSelected,
    nextAnchor: clickedId,
  };
}
