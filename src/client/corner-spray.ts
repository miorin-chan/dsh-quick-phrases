/**
 * Radial layout for the standalone corner bubbles: 1–4 bubbles spray diagonally out of the composer's
 * upper-right corner, centered on the corner arc's own center.
 * Angles are in degrees, clockwise from straight up.
 */

export interface CornerSpray {
  readonly radius: number
  /** One angle per bubble, from the top edge around to the right side. */
  readonly angles: readonly number[]
}

export interface CornerRoom {
  /** Radius of the composer's upper-right corner; the spray is centered on that arc's center. */
  readonly cornerRadius: number
  /** Free pixels to the right of the composer before the nearest clipping edge. */
  readonly right: number
}

interface SprayShape { readonly radius: number; readonly axis: number; readonly step: number }

/** Fewer bubbles stay closer to the corner; the axis keeps the first one clear of the row above the composer. */
const SPRAYS: Readonly<Record<number, SprayShape>> = {
  1: { radius: 58, axis: 45, step: 0 },
  2: { radius: 62, axis: 54, step: 36 },
  3: { radius: 70, axis: 62, step: 34 },
  4: { radius: 74, axis: 60, step: 32 },
}
/** Without room on the right, a wider and flatter arc runs back along the top edge instead. */
const TOP_ARC = { radius: 100, lastAngle: 9, step: 22.5 } as const
const BUBBLE_HALF = 16
const EDGE_CLEARANCE = 6

export function sprayPoint(angle: number, radius: number): { readonly x: number; readonly y: number } {
  const rad = angle * Math.PI / 180
  return { x: Math.sin(rad) * radius, y: -Math.cos(rad) * radius }
}

export function cornerSpray(count: number, room: CornerRoom): CornerSpray {
  const { radius, axis, step } = SPRAYS[count] ?? SPRAYS[4]
  const angles = Array.from({ length: count }, (_, i) => axis + (i - (count - 1) / 2) * step)
  const reach = Math.max(...angles.map(angle => sprayPoint(angle, radius).x)) + BUBBLE_HALF - room.cornerRadius
  if (reach + EDGE_CLEARANCE <= room.right) return { radius, angles }
  return {
    radius: TOP_ARC.radius,
    angles: Array.from({ length: count }, (_, i) => TOP_ARC.lastAngle - (count - 1 - i) * TOP_ARC.step),
  }
}

/** Tooltips open away from the corner so they never cover a neighboring bubble. */
export function outwardSide(angle: number): 'top' | 'right' | 'left' {
  const { x } = sprayPoint(angle, 1)
  if (Math.abs(x) <= 0.6) return 'top'
  return x < 0 ? 'left' : 'right'
}

export function clippingAncestors(card: HTMLElement): readonly HTMLElement[] {
  const out: HTMLElement[] = []
  for (let el = card.parentElement; el; el = el.parentElement) {
    if (!['', 'visible'].includes(window.getComputedStyle(el).overflowX)) out.push(el)
  }
  return out
}

export function measureCornerRoom(card: HTMLElement): CornerRoom {
  const edge = Math.min(window.innerWidth, ...clippingAncestors(card).map(el => el.getBoundingClientRect().right))
  return {
    cornerRadius: Number.parseFloat(window.getComputedStyle(card).borderTopRightRadius) || 0,
    right: edge - card.getBoundingClientRect().right,
  }
}
