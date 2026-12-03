import { clampToRoom, distance, rectCentre, rectSize, rotatePoint, type Point, type Rect, type RoomSize } from '../acoustics/geometry'

/**
 * The stage: any shape the user likes, made of straight edges between
 * corners (a polygon, seen from above). The audience can be all round it.
 * Positions in metres.
 *
 * Rules (CLAUDE.md, "Stage"): spots on the stage or within
 * STAGE_CLEARANCE_M of any edge are not seats; speakers on the stage (inside
 * it or on an edge) move with it; edges may not cross each other.
 */
export interface Stage {
  /** The corners in order round the edge, in metres. At least 3. */
  points: Point[]
}

/** The id used to select the stage, like a speaker or listener id. */
export const STAGE_ID = 'stage'

/** Smallest side of the stage (across or along) or of the audience area, in metres. */
export const MIN_AREA_SIDE_M = 0.5

/** Size of a new stage, in metres: across (x) and along (y). */
export const DEFAULT_STAGE_WIDTH_M = 40
export const DEFAULT_STAGE_DEPTH_M = 40

/** Spots on the stage, or this close to an edge, are not seats, in metres. */
export const STAGE_CLEARANCE_M = 3

/** How far off the stage edge a speaker can be and still count as on it, in metres (rounding room). */
export const ON_STAGE_TOLERANCE_M = 0.01

/**
 * Most corners a stage can have. Far more than any real stage needs; it
 * stops a damaged plan file freezing the page while every pair of edges is
 * checked for crossing.
 */
export const MAX_STAGE_CORNERS = 500

/** Corners on a round stage. 24 straight edges are within about 1% of a true circle. */
export const ROUND_STAGE_CORNERS = 24

/** Starting shapes, drawn to fill the stage's current size. */
export type StageShape = 'rectangle' | 'round' | 'thrust' | 'l-shape'

export const STAGE_SHAPES: { shape: StageShape; label: string }[] = [
  { shape: 'rectangle', label: 'Rectangle' },
  { shape: 'round', label: 'Round' },
  { shape: 'thrust', label: 'Thrust' },
  { shape: 'l-shape', label: 'L-shape' },
]

/** The smallest rectangle round the stage, in metres. */
export function stageBounds(stage: Stage): Rect {
  return stage.points.reduce(
    (r, p) => ({ x1: Math.min(r.x1, p.x), y1: Math.min(r.y1, p.y), x2: Math.max(r.x2, p.x), y2: Math.max(r.y2, p.y) }),
    { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity },
  )
}

/**
 * A starting shape filling a rectangle, corners in order. Thrust: the
 * main stage across the back 60% with a runway (a quarter of the width)
 * out to the front. L-shape: a strip across the front 40% and a strip up
 * the left 40%. Front means towards y = 0.
 */
export function shapePoints(shape: StageShape, r: Rect): Point[] {
  const { widthM, depthM } = rectSize(r)
  const at = (u: number, v: number): Point => ({ x: r.x1 + u * widthM, y: r.y1 + v * depthM })
  switch (shape) {
    case 'rectangle':
      return [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]
    case 'round': {
      const c = rectCentre(r)
      return Array.from({ length: ROUND_STAGE_CORNERS }, (_, i) => {
        const a = (2 * Math.PI * i) / ROUND_STAGE_CORNERS
        return { x: c.x + (widthM / 2) * Math.cos(a), y: c.y + (depthM / 2) * Math.sin(a) }
      })
    }
    case 'thrust':
      return [at(0.375, 0), at(0.625, 0), at(0.625, 0.4), at(1, 0.4), at(1, 1), at(0, 1), at(0, 0.4), at(0.375, 0.4)]
    case 'l-shape':
      return [at(0, 0), at(1, 0), at(1, 0.4), at(0.4, 0.4), at(0.4, 1), at(0, 1)]
  }
}

/** A rectangular stage. */
export function rectStage(r: Rect): Stage {
  return { points: shapePoints('rectangle', r) }
}

/** A new stage: 40 m × 40 m rectangle in the middle of the room (smaller if the room is). */
export function defaultStage(room: RoomSize): Stage {
  const widthM = Math.min(DEFAULT_STAGE_WIDTH_M, room.widthM)
  const depthM = Math.min(DEFAULT_STAGE_DEPTH_M, room.lengthM)
  const x1 = (room.widthM - widthM) / 2
  const y1 = (room.lengthM - depthM) / 2
  return rectStage({ x1, y1, x2: x1 + widthM, y2: y1 + depthM })
}

/**
 * The stage for plans saved before the stage could move (plan file
 * version 1): along the front wall (y = 0), full width and 3 m deep.
 */
export function frontWallStage(room: RoomSize): Stage {
  return rectStage({ x1: 0, y1: 0, x2: room.widthM, y2: Math.min(STAGE_CLEARANCE_M, room.lengthM) })
}

/** A point's place in one rectangle, carried to the same share of the way across another. */
function mapBetween(from: Rect, to: Rect, p: Point): Point {
  const share = (v: number, a: number, b: number) => (b - a > 0 ? (v - a) / (b - a) : 0.5)
  return {
    x: to.x1 + share(p.x, from.x1, from.x2) * (to.x2 - to.x1),
    y: to.y1 + share(p.y, from.y1, from.y2) * (to.y2 - to.y1),
  }
}

/**
 * The stage with a given centre and size (of the rectangle round it), in
 * metres, keeping its shape. The size is kept between MIN_AREA_SIDE_M and
 * the room; the centre slides so the whole stage stays inside the room, so
 * dragging it to a wall never shrinks it. Without a stage, a rectangle.
 */
export function placeStage(room: RoomSize, centre: Point, widthM: number, depthM: number, stage?: Stage): Stage {
  const w = Math.min(Math.max(widthM, MIN_AREA_SIDE_M), room.widthM)
  const d = Math.min(Math.max(depthM, MIN_AREA_SIDE_M), room.lengthM)
  const cx = Math.min(Math.max(centre.x, w / 2), room.widthM - w / 2)
  const cy = Math.min(Math.max(centre.y, d / 2), room.lengthM - d / 2)
  const to = { x1: cx - w / 2, y1: cy - d / 2, x2: cx + w / 2, y2: cy + d / 2 }
  if (!stage) return rectStage(to)
  const from = stageBounds(stage)
  return { points: stage.points.map((p) => mapBetween(from, to, p)) }
}

/** The stage's edges, each from one corner to the next (the last back to the first). */
function edges(stage: Stage): [Point, Point][] {
  return stage.points.map((p, i) => [p, stage.points[(i + 1) % stage.points.length]])
}

/** The nearest point on a straight edge to a point, as a share of the way along it (0 to 1). */
function shareAlong([a, b]: [Point, Point], p: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSq = dx * dx + dy * dy
  return lengthSq === 0 ? 0 : Math.min(Math.max(((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq, 0), 1)
}

function pointAlong([a, b]: [Point, Point], share: number): Point {
  return { x: a.x + share * (b.x - a.x), y: a.y + share * (b.y - a.y) }
}

function distanceToEdge(edge: [Point, Point], p: Point): number {
  return distance(p, pointAlong(edge, shareAlong(edge, p)))
}

/** Whether a point is inside the stage (crossing count). Points exactly on an edge may count either way; use isOnStage for those. */
export function isInsideStage(stage: Stage, p: Point): boolean {
  let inside = false
  for (const [a, b] of edges(stage)) {
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)) inside = !inside
  }
  return inside
}

/** Distance across the floor from a point to the stage, in metres. 0 if it is on the stage. */
export function distanceToStage(stage: Stage, p: Point): number {
  if (isInsideStage(stage, p)) return 0
  return Math.min(...edges(stage).map((e) => distanceToEdge(e, p)))
}

/** Whether a point is on the stage: inside it or on an edge. */
export function isOnStage(stage: Stage, p: Point): boolean {
  return distanceToStage(stage, p) <= ON_STAGE_TOLERANCE_M
}

/** Whether a spot counts as a seat: not on the stage and more than STAGE_CLEARANCE_M from it. */
export function isSeat(stage: Stage, p: Point): boolean {
  return distanceToStage(stage, p) > STAGE_CLEARANCE_M
}

/**
 * Where a point on the old stage ends up on the new one, in metres. A
 * point on an edge stays the same share of the way along that edge, so a
 * speaker on an edge stays on it when the stage moves, is resized or has
 * a corner dragged. A point inside keeps its place in the rectangle round
 * the stage. If corners were added or removed, it stays put.
 */
export function followStage(from: Stage, to: Stage, p: Point): Point {
  if (from.points.length !== to.points.length) return p
  const fromEdges = edges(from)
  const nearest = fromEdges.reduce((best, e, i) => (distanceToEdge(e, p) < distanceToEdge(fromEdges[best], p) ? i : best), 0)
  if (distanceToEdge(fromEdges[nearest], p) <= ON_STAGE_TOLERANCE_M) {
    return pointAlong(edges(to)[nearest], shareAlong(fromEdges[nearest], p))
  }
  return mapBetween(stageBounds(from), stageBounds(to), p)
}

/** Whether two edges cross (touching at a shared corner doesn't count; the caller skips neighbours). */
function edgesCross([a, b]: [Point, Point], [c, d]: [Point, Point]): boolean {
  const side = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  const d1 = side(c, d, a)
  const d2 = side(c, d, b)
  const d3 = side(a, b, c)
  const d4 = side(a, b, d)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true
  // Touching or overlapping in a line.
  const onSegment = (p: Point, q: Point, r: Point) =>
    Math.min(p.x, q.x) <= r.x && r.x <= Math.max(p.x, q.x) && Math.min(p.y, q.y) <= r.y && r.y <= Math.max(p.y, q.y)
  return (d1 === 0 && onSegment(c, d, a)) || (d2 === 0 && onSegment(c, d, b)) || (d3 === 0 && onSegment(a, b, c)) || (d4 === 0 && onSegment(a, b, d))
}

/** Why a stage can't be used, or null if it is fine. */
export function stageProblem(stage: Stage): string | null {
  const n = stage.points.length
  if (n < 3) return 'The stage needs at least 3 corners.'
  if (n > MAX_STAGE_CORNERS) return `The stage can have at most ${MAX_STAGE_CORNERS} corners.`
  if (stage.points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return 'A stage corner is not a number.'
  const { widthM, depthM } = rectSize(stageBounds(stage))
  if (widthM < MIN_AREA_SIDE_M || depthM < MIN_AREA_SIDE_M) return `The stage must be at least ${MIN_AREA_SIDE_M} m across and along.`
  const es = edges(stage)
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const neighbours = j === i + 1 || (i === 0 && j === n - 1)
      if (neighbours) {
        // Neighbours share a corner; they may only meet there (not double back along each other).
        const shared = j === i + 1 ? es[i][1] : es[i][0]
        const [a, b] = es[i]
        const [c, d] = es[j]
        const otherI = j === i + 1 ? a : b
        const otherJ = j === i + 1 ? d : c
        const cross = (otherI.x - shared.x) * (otherJ.y - shared.y) - (otherI.y - shared.y) * (otherJ.x - shared.x)
        const dot = (otherI.x - shared.x) * (otherJ.x - shared.x) + (otherI.y - shared.y) * (otherJ.y - shared.y)
        if (cross === 0 && dot > 0) return 'Two stage edges lie on top of each other.'
      } else if (edgesCross(es[i], es[j])) {
        return 'Stage edges cannot cross each other.'
      }
    }
  }
  return null
}

/** The stage with every corner kept inside the room, or null if that leaves a stage we can't use. */
export function fitStage(stage: Stage, room: RoomSize): Stage | null {
  const fitted = { points: stage.points.map((p) => clampToRoom(p, room)) }
  return stageProblem(fitted) === null ? fitted : null
}

/** The stage with one corner moved (kept inside the room), or null if its edges would cross. */
export function moveCorner(stage: Stage, index: number, to: Point, room: RoomSize): Stage | null {
  if (index < 0 || index >= stage.points.length) return null
  return fitStage({ points: stage.points.map((p, i) => (i === index ? to : p)) }, room)
}

/** How far outside the room a turned corner may land and still count as inside, in metres (rounding room). */
const TURN_TOLERANCE_M = 1e-9

/**
 * The stage turned round a centre (the middle of the rectangle round it,
 * unless given), in degrees: positive turns clockwise seen from above, the
 * same way aim angles count. Its shape and size don't change. Null if a
 * corner would end up outside the room.
 */
export function rotateStage(stage: Stage, byDeg: number, room: RoomSize, about: Point = rectCentre(stageBounds(stage))): Stage | null {
  if (!Number.isFinite(byDeg)) return null
  const turned = stage.points.map((p) => rotatePoint(p, about, byDeg))
  const outside = turned.some(
    (p) => p.x < -TURN_TOLERANCE_M || p.y < -TURN_TOLERANCE_M || p.x > room.widthM + TURN_TOLERANCE_M || p.y > room.lengthM + TURN_TOLERANCE_M,
  )
  return outside ? null : { points: turned.map((p) => clampToRoom(p, room)) }
}

/** The stage with a new corner halfway along an edge (edge i runs from corner i to the next). The shape doesn't change. */
export function addCorner(stage: Stage, edgeIndex: number): Stage {
  if (stage.points.length >= MAX_STAGE_CORNERS) return stage
  const [a, b] = edges(stage)[edgeIndex]
  const points = [...stage.points]
  points.splice(edgeIndex + 1, 0, pointAlong([a, b], 0.5))
  return { points }
}

/** The stage without one corner, or null if that would leave fewer than 3 or crossing edges. */
export function removeCorner(stage: Stage, index: number): Stage | null {
  if (stage.points.length <= 3) return null
  const next = { points: stage.points.filter((_, i) => i !== index) }
  return stageProblem(next) === null ? next : null
}

/**
 * Where a straight line across or along the room crosses the stage edges,
 * as pairs (start, end) of the stretches that are on the stage, in order,
 * in metres along that line. `along` 'y': the line x = at, giving y values.
 * 'x': the line y = at, giving x values.
 */
export function stageSpans(stage: Stage, along: 'x' | 'y', at: number): [number, number][] {
  const cuts: number[] = []
  for (const [a, b] of edges(stage)) {
    const [pa, pb, qa, qb] = along === 'y' ? [a.x, b.x, a.y, b.y] : [a.y, b.y, a.x, b.x]
    if (pa <= at !== pb <= at) cuts.push(qa + ((at - pa) * (qb - qa)) / (pb - pa))
  }
  cuts.sort((p, q) => p - q)
  const spans: [number, number][] = []
  for (let i = 0; i + 1 < cuts.length; i += 2) spans.push([cuts[i], cuts[i + 1]])
  return spans
}

/**
 * Where new main speakers go: the front, back, left and right of the
 * stage, on its edge, in line with the middle of the rectangle round it.
 * Front is the edge nearest y = 0.
 */
export function stageSides(stage: Stage): { front: Point; back: Point; left: Point; right: Point } {
  const c = rectCentre(stageBounds(stage))
  const down = stageSpans(stage, 'y', c.x)
  const across = stageSpans(stage, 'x', c.y)
  const b = stageBounds(stage)
  // A line through the middle always crosses the edge; the fallbacks are for a stage thinner than rounding.
  return {
    front: { x: c.x, y: down[0]?.[0] ?? b.y1 },
    back: { x: c.x, y: down.at(-1)?.[1] ?? b.y2 },
    left: { x: across[0]?.[0] ?? b.x1, y: c.y },
    right: { x: across.at(-1)?.[1] ?? b.x2, y: c.y },
  }
}

/** Where to write "Stage": the middle of the longest stretch of stage on the line down its middle. */
export function stageLabelPoint(stage: Stage): Point {
  const c = rectCentre(stageBounds(stage))
  const spans = stageSpans(stage, 'y', c.x)
  if (spans.length === 0) return c
  const [y1, y2] = spans.reduce((best, s) => (s[1] - s[0] > best[1] - best[0] ? s : best))
  return { x: c.x, y: (y1 + y2) / 2 }
}
