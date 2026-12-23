/**
 * Radial layout for the standalone corner bubbles: 1–4 bubbles spray diagonally out of the composer's
 * upper-right corner, centered on the corner arc's own center.
 * Angles are in degrees, clockwise from straight up.
 */

export interface SprayPoint {
  readonly x: number
  readonly y: number
}

export interface CornerSpray {
  readonly radius: number
  /** One angle per bubble, from the top edge around to the right side. */
  readonly angles: readonly number[]
}

export interface CornerExitZone {
  readonly corner: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }
  readonly arcCenter: SprayPoint
  readonly sprays: readonly CornerSpray[]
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
/** Extra margin around the corner trigger and bubbles that still counts as inside the open exit zone. */
const EXIT_PAD = 12
const SPOKE_PAD = 20

export function sprayPoint(angle: number, radius: number): SprayPoint {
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

function distSqToSegment(p: SprayPoint, a: SprayPoint, b: SprayPoint): number {
  const vx = b.x - a.x
  const vy = b.y - a.y
  const lenSq = vx * vx + vy * vy
  if (lenSq === 0) return (p.x - a.x) ** 2 + (p.y - a.y) ** 2
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq))
  return (p.x - (a.x + vx * t)) ** 2 + (p.y - (a.y + vy * t)) ** 2
}

function pointInTriangle(p: SprayPoint, a: SprayPoint, b: SprayPoint, c: SprayPoint): boolean {
  if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) === 0) return false
  const d1 = (p.x - b.x) * (a.y - b.y) - (a.x - b.x) * (p.y - b.y)
  const d2 = (p.x - c.x) * (b.y - c.y) - (b.x - c.x) * (p.y - c.y)
  const d3 = (p.x - a.x) * (c.y - a.y) - (c.x - a.x) * (p.y - a.y)
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))
}

/**
 * Pure geometric exit zone for open standalone bubbles: padded corner rect unioned with every bubble
 * (plus `EXIT_PAD`) and the gapless fan connecting the corner center to the bubble arc.
 */
export function pointInCornerExitZone(point: SprayPoint, zone: CornerExitZone): boolean {
  const { corner, arcCenter, sprays } = zone
  if (
    point.x >= corner.left - EXIT_PAD && point.x <= corner.right + EXIT_PAD
    && point.y >= corner.top - EXIT_PAD && point.y <= corner.bottom + EXIT_PAD
  ) return true

  const origin = { x: (corner.left + corner.right) / 2, y: (corner.top + corner.bottom) / 2 }
  const bubbleR2 = (BUBBLE_HALF + EXIT_PAD) ** 2
  const spokeR2 = SPOKE_PAD ** 2
  for (const spray of sprays) {
    const centers = spray.angles.map((angle) => {
      const offset = sprayPoint(angle, spray.radius)
      return { x: arcCenter.x + offset.x, y: arcCenter.y + offset.y }
    })
    for (let i = 0; i < centers.length; i++) {
      const c = centers[i]
      if ((point.x - c.x) ** 2 + (point.y - c.y) ** 2 <= bubbleR2) return true
      if (distSqToSegment(point, origin, c) <= spokeR2) return true
      if (i > 0 && pointInTriangle(point, origin, centers[i - 1], c)) return true
    }
  }
  return false
}
