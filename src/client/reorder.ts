/** Vertical drag-to-reorder geometry for the quick-phrases manager list. */

const DRAG_THRESHOLD_PX = 4
const DRAG_OUTSIDE_PX = 56

type Pointer = Pick<PointerEvent, 'clientX' | 'clientY'>
type Bounds = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>

export interface DragPlacement {
  readonly from: number
  readonly to: number
  readonly offset: number
  readonly snap: number
  readonly height: number
}

export function dragIntent(startY: number, lifted: boolean, pointer: Pointer, bounds: Bounds): 'wait' | 'move' | 'outside' {
  if (!lifted && Math.abs(pointer.clientY - startY) < DRAG_THRESHOLD_PX) return 'wait'
  const out = pointer.clientX < bounds.left - DRAG_OUTSIDE_PX
    || pointer.clientX > bounds.right + DRAG_OUTSIDE_PX
    || pointer.clientY < bounds.top - DRAG_OUTSIDE_PX
    || pointer.clientY > bounds.bottom + DRAG_OUTSIDE_PX
  return out ? 'outside' : 'move'
}

export function dragPlacement(heights: readonly number[], from: number, rawDelta: number): DragPlacement {
  const height = heights[from] ?? 0
  const min = -heights.slice(0, from).reduce((sum, h) => sum + h, 0)
  const max = heights.slice(from + 1).reduce((sum, h) => sum + h, 0)
  const offset = Math.max(min, Math.min(max, rawDelta))
  const step = offset < 0 ? -1 : 1
  let to = from
  let travel = 0
  for (let i = from + step; i >= 0 && i < heights.length; i += step) {
    const h = heights[i] ?? 0
    if (Math.abs(offset) <= travel + h / 2) break
    travel += h
    to = i
  }
  return { from, to, offset, snap: step * travel, height }
}

export function rowOffset({ from, to, offset, height }: DragPlacement, index: number): number {
  if (index === from) return offset
  if (index > from && index <= to) return -height
  if (index < from && index >= to) return height
  return 0
}
