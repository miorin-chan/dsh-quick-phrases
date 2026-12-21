/** Vertical drag-to-reorder geometry for the quick-phrases manager list. */

export const DRAG_THRESHOLD_PX = 4
export const DRAG_OUTSIDE_PX = 56

export interface DragPlacement {
  readonly from: number
  readonly to: number
  readonly offset: number
  readonly snap: number
  readonly height: number
}

export function dragIntent(
  startY: number,
  lifted: boolean,
  pointer: { readonly clientX: number; readonly clientY: number },
  bounds: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number },
): 'wait' | 'move' | 'outside' {
  if (!lifted && Math.abs(pointer.clientY - startY) < DRAG_THRESHOLD_PX) return 'wait'
  const outX = pointer.clientX < bounds.left - DRAG_OUTSIDE_PX || pointer.clientX > bounds.right + DRAG_OUTSIDE_PX
  const outY = pointer.clientY < bounds.top - DRAG_OUTSIDE_PX || pointer.clientY > bounds.bottom + DRAG_OUTSIDE_PX
  return outX || outY ? 'outside' : 'move'
}

export function dragPlacement(heights: readonly number[], from: number, rawDelta: number): DragPlacement {
  const height = heights[from] ?? 0
  let min = 0
  for (let i = 0; i < from; i++) min -= heights[i] ?? 0
  let max = 0
  for (let i = from + 1; i < heights.length; i++) max += heights[i] ?? 0
  const offset = Math.max(min, Math.min(max, rawDelta))

  let to = from
  let snap = 0
  if (offset > 0) {
    let acc = 0
    for (let i = from + 1; i < heights.length; i++) {
      const h = heights[i] ?? 0
      if (offset > acc + h / 2) {
        acc += h
        to = i
        snap = acc
      } else {
        break
      }
    }
  } else if (offset < 0) {
    let acc = 0
    for (let i = from - 1; i >= 0; i--) {
      const h = heights[i] ?? 0
      if (-offset > acc + h / 2) {
        acc += h
        to = i
        snap = -acc
      } else {
        break
      }
    }
  }
  return { from, to, offset, snap, height }
}

export function rowOffset(preview: DragPlacement, index: number): number {
  if (index === preview.from) return preview.offset
  if (preview.from < preview.to && index > preview.from && index <= preview.to) return -preview.height
  if (preview.from > preview.to && index >= preview.to && index < preview.from) return preview.height
  return 0
}
