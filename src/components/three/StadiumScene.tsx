import { ArrowDownToLine, Maximize, Minimize, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState, type Dispatch, type PointerEvent, type ReactNode } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Point } from '../../acoustics/geometry'
import type { Coverage } from '../../model/coverage'
import { bandIndex, type LevelMap } from '../../model/levelMap'
import { DEFAULT_EAR_HEIGHT_M, modelOf, surfaceUnderM, type PlanState } from '../../model/room'
import type { PlanAction } from '../../model/roomReducer'
import type { SoundRing } from '../../model/soundRings'
import { snapToGrid } from '../../model/snap'
import { STAGE_CLEARANCE_M, STAGE_ID, stageLabelPoint } from '../../model/stage'
import { warningsFor } from '../../model/warnings'
import { gridStepM } from '../RoomView'
import {
  aimDirection,
  CAMERA_FOV_DEG,
  MAX_CAMERA_TILT_DEG,
  rayToPlan,
  resetView,
  toScene,
  topView,
  zoomLimitsM,
  type CameraView,
  type Vec3,
} from './sceneMath'
import { useFullScreen } from './useFullScreen'

interface Props {
  state: PlanState
  dispatch: Dispatch<PlanAction>
  map: LevelMap | null
  coverage: Coverage | null
  rings: SoundRing[] | null
  /** Told where the pointer is on the floor (metres), or null when it is off the floor. */
  onPointerAt?: (point: Point | null) => void
  /** Snap dragged speakers and listeners to a grid this many metres apart; null for no snapping. */
  snapStepM?: number | null
  /** Shown along the bottom in full screen, where the panels round the stadium can't be seen (the map key and level readout). */
  fullScreenInfo?: ReactNode
}

/** A speaker or listener being dragged: which one, the height it is dragged at, and where on it it was grabbed (plan metres). */
interface ItemDrag {
  id: string
  heightM: number
  grabOffset: Point
}

/** Thinnest the stage is drawn, in metres, so a stage on the floor (0 m high) still shows. */
const MIN_STAGE_DRAWN_M = 0.1

/** A speaker or listener counts as under the pointer from this many pixels away. */
const PICK_SLOP_PX = 14

/** A press that moves less than this many pixels before letting go is a click, not a camera drag. */
const CLICK_SLOP_PX = 5

/** The parts of the scene, each rebuilt on its own when what it shows changes. */
type LayerName = 'base' | 'map' | 'stage' | 'items' | 'marks' | 'rings'
const LAYERS: LayerName[] = ['base', 'map', 'stage', 'items', 'marks', 'rings']

/** A name tag in the HTML layer over the scene, kept over a scene point. */
interface Label {
  el: HTMLElement
  at: Vec3
}

interface Layer {
  group: THREE.Group
  labels: Label[]
}

interface World {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  layers: Record<LayerName, Layer>
  labelHost: HTMLElement
  render: () => void
  setView: (view: CameraView) => void
}

/**
 * The stadium in 3D: drag to orbit, right-drag or Shift-drag to pan, scroll
 * or pinch to zoom. Click a speaker, listener or the stage to select it,
 * and drag a speaker or listener across the floor to move it.
 * Everything shown comes from the plan and from src/model, the same as the
 * flat plan, so the two always agree.
 */
export default function StadiumScene({ state, dispatch, map, coverage, rings, onPointerAt, snapStepM = null, fullScreenInfo = null }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLDivElement>(null)
  const worldRef = useRef<World | null>(null)
  const pressRef = useRef<{ x: number; y: number } | null>(null)
  const dragRef = useRef<ItemDrag | null>(null)
  const [theme, setTheme] = useState(0)
  const fullScreen = useFullScreen(hostRef)
  const { room } = state

  // Set up the renderer, camera and controls once; tidy them away when the 3D view closes.
  useEffect(() => {
    const host = hostRef.current
    const labelHost = labelRef.current
    if (!host || !labelHost) return
    const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.localClippingEnabled = true
    renderer.domElement.className = 'scene-canvas'
    host.prepend(renderer.domElement)

    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 2.2))
    const sun = new THREE.DirectionalLight(0xffffff, 1.4)
    sun.position.set(0.6, 1, 0.8)
    scene.add(sun)

    const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, 1, 0.5, 5000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.maxPolarAngle = (MAX_CAMERA_TILT_DEG * Math.PI) / 180
    controls.screenSpacePanning = false

    const layers = Object.fromEntries(
      LAYERS.map((name) => {
        const group = new THREE.Group()
        scene.add(group)
        return [name, { group, labels: [] }]
      }),
    ) as unknown as Record<LayerName, Layer>

    let frame = 0
    const project = new THREE.Vector3()
    const render = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        renderer.render(scene, camera)
        // Keep each name tag over its point; hide it when the point is behind the camera.
        const { clientWidth: w, clientHeight: h } = renderer.domElement
        for (const layer of Object.values(layers)) {
          for (const label of layer.labels) {
            project.set(...label.at).project(camera)
            const hidden = project.z > 1 || project.z < -1
            label.el.style.visibility = hidden ? 'hidden' : 'visible'
            label.el.style.transform = `translate(${((project.x + 1) / 2) * w}px, ${((1 - project.y) / 2) * h}px)`
          }
        }
      })
    }
    controls.addEventListener('change', render)

    const setView = (view: CameraView) => {
      camera.position.set(...view.position)
      controls.target.set(...view.target)
      controls.update()
      render()
    }

    const resize = () => {
      const width = host.clientWidth
      // Full screen fills the screen; otherwise a box that fits the card and the window.
      const height = document.fullscreenElement === host ? host.clientHeight : Math.round(Math.min(width * 0.7, window.innerHeight * 0.75))
      renderer.setSize(width, height)
      camera.aspect = width / Math.max(height, 1)
      camera.updateProjectionMatrix()
      render()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()

    worldRef.current = { renderer, scene, camera, controls, layers, labelHost, render, setView }

    // Colours follow the light or dark setting, so rebuild when it changes.
    const dark = window.matchMedia('(prefers-color-scheme: dark)')
    const onTheme = () => setTheme((t) => t + 1)
    dark.addEventListener('change', onTheme)

    return () => {
      dark.removeEventListener('change', onTheme)
      cancelAnimationFrame(frame)
      observer.disconnect()
      controls.dispose()
      for (const layer of Object.values(layers)) clearLayer(layer)
      renderer.dispose()
      renderer.domElement.remove()
      worldRef.current = null
    }
  }, [])

  // A new stadium size: fit the camera to it again, and set how far it may zoom.
  useEffect(() => {
    const w = worldRef.current
    if (!w) return
    const { minM, maxM } = zoomLimitsM(room)
    w.controls.minDistance = minM
    w.controls.maxDistance = maxM
    w.setView(resetView(room, w.camera.aspect))
  }, [room])

  // The floor, its grid and the walls.
  useEffect(() => {
    const w = worldRef.current
    if (!w) return
    const layer = w.layers.base
    clearLayer(layer)
    const c = palette()
    w.renderer.setClearColor(c.background)
    const { widthM, lengthM } = room
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(widthM, lengthM).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c.floor }))
    floor.position.set(widthM / 2, 0, -lengthM / 2)
    layer.group.add(floor)

    const step = gridStepM(Math.max(widthM, lengthM))
    const grid: Vec3[] = []
    for (let x = step; x < widthM; x += step) grid.push(toScene({ x, y: 0 }, 0.005), toScene({ x, y: lengthM }, 0.005))
    for (let y = step; y < lengthM; y += step) grid.push(toScene({ x: 0, y }, 0.005), toScene({ x: widthM, y }, 0.005))
    layer.group.add(segments(grid, c.grid))
    layer.group.add(loop(corners(0, 0, widthM, lengthM, 0.01), c.walls))

    addLabel(w, layer, toScene({ x: widthM / 2, y: 0 }, 0), 'Front wall (y = 0)', 'scene-label faint')
    addLabel(w, layer, toScene({ x: widthM / 2, y: lengthM }, 0), 'Back wall', 'scene-label faint')
    w.render()
  }, [room, theme])

  // The loudness map: one coloured square per grid square, on the floor.
  useEffect(() => {
    const w = worldRef.current
    if (!w) return
    const layer = w.layers.map
    clearLayer(layer)
    if (map && map.topDb !== null) layer.group.add(mapMesh(map, room.widthM, room.lengthM, map.topDb, palette()))
    w.render()
  }, [map, room, theme])

  // The stage, its seat clearance and the audience area.
  const selectedStage = state.selectedId === STAGE_ID
  useEffect(() => {
    const w = worldRef.current
    if (!w) return
    const layer = w.layers.stage
    clearLayer(layer)
    const c = palette()
    const points = state.stage.points
    const topM = Math.max(state.stageHeightM, MIN_STAGE_DRAWN_M)

    const shape = new THREE.Shape(points.map((p) => new THREE.Vector2(p.x, p.y)))
    const slab = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: topM, bevelEnabled: false }).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: c.stage }),
    )
    slab.userData.id = STAGE_ID
    layer.group.add(slab)
    layer.group.add(loop(points.map((p) => toScene(p, topM + 0.01)), selectedStage ? c.focus : c.muted))
    const label = stageLabelPoint(state.stage)
    addLabel(w, layer, toScene(label, topM), 'Stage', 'scene-label strong')

    if (state.audienceArea) {
      layer.group.add(clearanceBand(points, c.muted))
      const a = state.audienceArea
      layer.group.add(loop(corners(a.x1, a.y1, a.x2, a.y2, 0.03), c.muted))
      addLabel(w, layer, toScene({ x: a.x1, y: a.y1 }, 0), 'Audience area', 'scene-label faint start')
    }
    w.render()
  }, [state.stage, state.stageHeightM, state.audienceArea, selectedStage, theme])

  // Speakers and listeners, at their heights, with their names.
  const { speakers, listeners, models, selectedId, stage, stageHeightM } = state
  useEffect(() => {
    const w = worldRef.current
    if (!w) return
    const layer = w.layers.items
    clearLayer(layer)
    const c = palette()
    const size = markerSizeM(room)
    // Rings and poles start from what each thing stands on; a stage on the floor is drawn a little thick.
    const stageOf = { stage, stageHeightM: Math.max(stageHeightM, MIN_STAGE_DRAWN_M) }

    for (const s of speakers) {
      const at = toScene(s.position, s.heightM)
      const body = new THREE.Mesh(
        s.role === 'main' ? new THREE.BoxGeometry(size, size, size) : new THREE.ConeGeometry(size * 0.6, size, 3),
        new THREE.MeshLambertMaterial({ color: s.role === 'main' ? c.main : c.delay }),
      )
      body.position.set(...at)
      body.userData.id = s.id
      layer.group.add(body)
      layer.group.add(segments([toScene(s.position, surfaceUnderM(stageOf, s.position)), at], c.muted))
      const aim = new THREE.Vector3(...aimDirection(s.aimDeg, s.tiltDeg))
      layer.group.add(new THREE.ArrowHelper(aim, new THREE.Vector3(...at), size * 2.4, c.text, size * 0.6, size * 0.4))
      if (s.id === selectedId) layer.group.add(selectionRing(s.position, surfaceUnderM(stageOf, s.position), size, c.focus))

      const model = modelOf(models, s)
      const overLimit = warningsFor(models, s).length > 0
      const tag = addLabel(w, layer, [at[0], at[1] + size, at[2]], s.name, `scene-label strong${s.id === selectedId ? ' selected' : ''}`)
      const detail = document.createElement('small')
      detail.textContent = `${model?.model ?? 'No model'}, ${Math.round(s.powerW)} W${overLimit ? ' — over its limit' : ''}`
      if (overLimit) detail.className = 'is-problem'
      tag.append(detail)
    }

    for (const l of listeners) {
      const at = toScene(l.position, l.heightM)
      const head = new THREE.Mesh(new THREE.SphereGeometry(size * 0.4, 24, 16), new THREE.MeshLambertMaterial({ color: c.listener }))
      head.position.set(...at)
      head.userData.id = l.id
      layer.group.add(head)
      layer.group.add(segments([toScene(l.position, 0), at], c.muted))
      if (l.id === selectedId) layer.group.add(selectionRing(l.position, surfaceUnderM(stageOf, l.position), size, c.focus))
      addLabel(w, layer, [at[0], at[1] + size * 0.6, at[2]], l.name, `scene-label${l.id === selectedId ? ' selected' : ''}`)
    }
    w.render()
  }, [speakers, listeners, models, selectedId, stage, stageHeightM, room, theme])

  // The quietest and loudest seats.
  useEffect(() => {
    const w = worldRef.current
    if (!w) return
    const layer = w.layers.marks
    clearLayer(layer)
    if (coverage) {
      const c = palette()
      const size = markerSizeM(room)
      for (const [letter, spot] of [
        ['Q', coverage.quietest],
        ['L', coverage.loudest],
      ] as const) {
        const at = toScene(spot.point, DEFAULT_EAR_HEIGHT_M)
        const mark = new THREE.Mesh(new THREE.OctahedronGeometry(size * 0.35), new THREE.MeshLambertMaterial({ color: c.text }))
        mark.position.set(...at)
        layer.group.add(mark)
        addLabel(w, layer, [at[0], at[1] + size * 0.5, at[2]], `${letter} ${spot.levelDb.toFixed(1)} dB`, 'scene-label strong')
      }
    }
    w.render()
  }, [coverage, room, theme])

  // Sound travelling out: rings at ear height, cut off at the walls.
  useEffect(() => {
    const w = worldRef.current
    if (!w) return
    const layer = w.layers.rings
    clearLayer(layer)
    if (rings) {
      const c = palette()
      const walls = wallPlanes(room.widthM, room.lengthM)
      const diagonal = Math.hypot(room.widthM, room.lengthM)
      for (const ring of rings) {
        if (ring.radiusM === null) continue
        const circle = Array.from({ length: 96 }, (_, i) => {
          const a = (2 * Math.PI * i) / 96
          return toScene({ x: ring.speaker.position.x + ring.radiusM! * Math.cos(a), y: ring.speaker.position.y + ring.radiusM! * Math.sin(a) }, DEFAULT_EAR_HEIGHT_M)
        })
        const line = loop(circle, ring.speaker.role === 'main' ? c.main : c.delay)
        const material = line.material as THREE.LineBasicMaterial
        material.clippingPlanes = walls
        material.transparent = true
        material.opacity = Math.max(0.3, 1 - ring.radiusM / diagonal)
        layer.group.add(line)
      }
    }
    w.render()
  }, [rings, room, theme])

  /**
   * What is under the pointer, by its id, or null. Speakers and listeners
   * come first, and count from up to PICK_SLOP_PX away on screen, as they
   * can be only a few pixels across when the camera is far back; then the
   * stage.
   */
  function pick(e: PointerEvent): string | null {
    const w = worldRef.current
    if (!w) return null
    const ray = pointerRay(w, e)
    const hitIn = (group: THREE.Group) => {
      const pickable = group.children.filter((o) => o.userData.id !== undefined)
      return (ray.intersectObjects(pickable, false)[0]?.object.userData.id as string | undefined) ?? null
    }
    const rect = w.renderer.domElement.getBoundingClientRect()
    const onScreen = new THREE.Vector3()
    let nearest: { id: string; px: number } | null = null
    for (const item of [...state.speakers, ...state.listeners]) {
      onScreen.set(...toScene(item.position, item.heightM)).project(w.camera)
      if (onScreen.z > 1) continue
      const px = Math.hypot(rect.left + ((onScreen.x + 1) / 2) * rect.width - e.clientX, rect.top + ((1 - onScreen.y) / 2) * rect.height - e.clientY)
      if (px <= PICK_SLOP_PX && (!nearest || px < nearest.px)) nearest = { id: item.id, px }
    }
    return hitIn(w.layers.items.group) ?? nearest?.id ?? hitIn(w.layers.stage.group)
  }

  /** The floor spot under the pointer, if it is on the floor. */
  function floorAt(e: PointerEvent): Point | null {
    const w = worldRef.current
    if (!w) return null
    const p = rayToPlan(...rayParts(w, e), 0)
    return p && p.x >= 0 && p.x <= room.widthM && p.y >= 0 && p.y <= room.lengthM ? p : null
  }

  return (
    <div className="scene">
      <div
        ref={hostRef}
        className="scene-host"
        onPointerDownCapture={(e) => {
          // Runs before the camera controls see the press, so grabbing a speaker or listener moves it instead of the view.
          const w = worldRef.current
          if (!w || e.target !== w.renderer.domElement || e.button !== 0) return
          const id = pick(e)
          const item = [...state.speakers, ...state.listeners].find((i) => i.id === id)
          if (!item) return
          const at = rayToPlan(...rayParts(w, e), item.heightM)
          if (!at) return
          w.controls.enabled = false
          w.renderer.domElement.setPointerCapture(e.pointerId)
          dragRef.current = { id: item.id, heightM: item.heightM, grabOffset: { x: item.position.x - at.x, y: item.position.y - at.y } }
          dispatch({ type: 'select', id: item.id })
        }}
        onPointerDown={(e) => {
          pressRef.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerUp={(e) => {
          const press = pressRef.current
          pressRef.current = null
          if (dragRef.current) {
            // A drag ends here; it already selected what it moved.
            dragRef.current = null
            if (worldRef.current) worldRef.current.controls.enabled = true
            return
          }
          // A click on the scene (not a camera drag, not a button) selects what is under it, or nothing.
          const onScene = e.target === worldRef.current?.renderer.domElement
          if (onScene && press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < CLICK_SLOP_PX) dispatch({ type: 'select', id: pick(e) })
        }}
        onPointerMove={(e) => {
          onPointerAt?.(floorAt(e))
          const d = dragRef.current
          const w = worldRef.current
          if (!d || !w) return
          // Along the level of the thing being dragged, so it stays under the pointer; Alt places it freely.
          const at = rayToPlan(...rayParts(w, e), d.heightM)
          if (!at) return
          const wanted = { x: at.x + d.grabOffset.x, y: at.y + d.grabOffset.y }
          const position = snapStepM === null || e.altKey ? wanted : snapToGrid(wanted, snapStepM, room, state.stage)
          dispatch({ type: 'moveItem', id: d.id, position })
        }}
        onPointerCancel={() => {
          dragRef.current = null
          if (worldRef.current) worldRef.current.controls.enabled = true
        }}
        onPointerLeave={() => onPointerAt?.(null)}
      >
        <div ref={labelRef} className="scene-labels" aria-hidden="true" />
        <div className="scene-buttons">
          <button type="button" onClick={() => worldRef.current && worldRef.current.setView(resetView(room, worldRef.current.camera.aspect))}>
            <RotateCcw size={16} aria-hidden="true" /> Reset view
          </button>
          <button type="button" onClick={() => worldRef.current && worldRef.current.setView(topView(room, worldRef.current.camera.aspect))}>
            <ArrowDownToLine size={16} aria-hidden="true" /> Top view
          </button>
          {fullScreen.supported && (
            <button type="button" onClick={fullScreen.toggle}>
              {fullScreen.isFull ? <Minimize size={16} aria-hidden="true" /> : <Maximize size={16} aria-hidden="true" />}
              {fullScreen.isFull ? 'Exit full screen' : 'Full screen'}
            </button>
          )}
        </div>
        {fullScreen.isFull && fullScreenInfo && <div className="scene-info">{fullScreenInfo}</div>}
      </div>
      <p className="hint">
        Drag to turn the view, right-drag or Shift-drag to slide it, and scroll or pinch to zoom. Click a speaker, listener or the stage to select it, and drag a speaker or listener to move it (onto the grid with snapping on; hold Alt to place it freely).
        Heights are measured from the floor; the stage is drawn at its real height.
      </p>
    </div>
  )
}

/** The scene colours, read from the page's colour tokens so 3D matches the flat plan in light and dark. */
function palette() {
  const css = getComputedStyle(document.documentElement)
  const get = (name: string) => new THREE.Color(css.getPropertyValue(name).trim() || '#888888')
  return {
    background: get('--bg'),
    floor: get('--floor'),
    grid: get('--grid'),
    walls: get('--walls'),
    stage: get('--stage'),
    muted: get('--muted'),
    text: get('--text'),
    focus: get('--focus'),
    main: get('--main-speaker'),
    delay: get('--delay-speaker'),
    listener: get('--listener'),
    map: [0, 1, 2, 3, 4].map((i) => get(`--map-${i}`)),
  }
}
type Palette = ReturnType<typeof palette>

/** Marker size that scales with the stadium, like the flat plan's, in metres. */
function markerSizeM(room: { widthM: number; lengthM: number }): number {
  return (Math.max(room.widthM, room.lengthM) / 40) * 0.9
}

/** Remove everything in a layer and free its memory on the graphics card. */
function clearLayer(layer: Layer) {
  layer.group.traverse((o) => {
    const mesh = o as THREE.Mesh
    mesh.geometry?.dispose()
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (Array.isArray(material)) material.forEach((m) => m.dispose())
    else material?.dispose()
  })
  layer.group.clear()
  for (const label of layer.labels) label.el.remove()
  layer.labels = []
}

/**
 * A name tag over a scene point. The outer tag is moved to the point; the
 * inner text sits centred above it (or starting at it, with "start").
 * Returns the inner text, to add to.
 */
function addLabel(w: World, layer: Layer, at: Vec3, text: string, className: string): HTMLElement {
  const tag = document.createElement('span')
  tag.className = 'scene-tag'
  const inner = document.createElement('span')
  inner.className = className
  inner.textContent = text
  tag.append(inner)
  w.labelHost.append(tag)
  layer.labels.push({ el: tag, at })
  return inner
}

function segments(points: Vec3[], color: THREE.Color): THREE.LineSegments {
  const geometry = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p)))
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color }))
}

function loop(points: Vec3[], color: THREE.Color): THREE.LineLoop {
  const geometry = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p)))
  return new THREE.LineLoop(geometry, new THREE.LineBasicMaterial({ color }))
}

/** The four corners of a rectangle on the plan, in order, at a height. */
function corners(x1: number, y1: number, x2: number, y2: number, heightM: number): Vec3[] {
  return [toScene({ x: x1, y: y1 }, heightM), toScene({ x: x2, y: y1 }, heightM), toScene({ x: x2, y: y2 }, heightM), toScene({ x: x1, y: y2 }, heightM)]
}

/** A flat ring round a selected speaker or listener, on what it stands on (the floor or the stage top), in metres. */
function selectionRing(at: Point, baseM: number, size: number, color: THREE.Color): THREE.Mesh {
  const ring = new THREE.Mesh(new THREE.RingGeometry(size * 0.9, size * 1.15, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color }))
  ring.position.set(...toScene(at, baseM + 0.04))
  return ring
}

/** Clipping planes that keep a drawing inside the walls. */
function wallPlanes(widthM: number, lengthM: number): THREE.Plane[] {
  return [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), 0), // x ≥ 0
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), widthM), // x ≤ width
    new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), // along ≥ 0 (z ≤ 0)
    new THREE.Plane(new THREE.Vector3(0, 0, 1), lengthM), // along ≤ length (z ≥ −length)
  ]
}

/**
 * The 3 m band round the stage where spots are not seats, as in the flat
 * plan: a strip along every edge and a disc at every corner, drawn once
 * each (the stencil stops overlaps looking darker), cut off at the walls.
 */
function clearanceBand(points: Point[], color: THREE.Color): THREE.Group {
  const group = new THREE.Group()
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.NotEqualStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp,
  })
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]
    const lengthM = Math.hypot(b.x - a.x, b.y - a.y)
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(lengthM, 2 * STAGE_CLEARANCE_M).rotateX(-Math.PI / 2), material)
    strip.position.set(...toScene({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, 0.02))
    strip.rotation.y = Math.atan2(b.y - a.y, b.x - a.x)
    group.add(strip)
    const disc = new THREE.Mesh(new THREE.CircleGeometry(STAGE_CLEARANCE_M, 32).rotateX(-Math.PI / 2), material)
    disc.position.set(...toScene(a, 0.02))
    group.add(disc)
  })
  return group
}

/** The loudness map as one mesh of coloured squares, cut short at the far walls like the flat plan. */
function mapMesh(map: LevelMap, widthM: number, lengthM: number, topDb: number, c: Palette): THREE.Mesh {
  const positions: number[] = []
  const colors: number[] = []
  map.levelsDb.forEach((level, i) => {
    if (level === null) return
    const x1 = (i % map.cols) * map.stepM
    const y1 = Math.floor(i / map.cols) * map.stepM
    const x2 = Math.min(x1 + map.stepM, widthM)
    const y2 = Math.min(y1 + map.stepM, lengthM)
    const [a, b, cc, d] = corners(x1, y1, x2, y2, 0.01)
    for (const p of [a, cc, b, a, d, cc]) positions.push(...p)
    const colour = c.map[bandIndex(level, topDb)]
    for (let k = 0; k < 6; k++) colors.push(colour.r, colour.g, colour.b)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))
}

/** The camera ray through the pointer, as a start point and a direction in scene coordinates. */
function rayParts(w: World, e: PointerEvent): [Vec3, Vec3] {
  const { origin, direction } = pointerRay(w, e).ray
  return [origin.toArray(), direction.toArray()]
}

/** A ray from the camera through the pointer. */
function pointerRay(w: World, e: PointerEvent): THREE.Raycaster {
  const rect = w.renderer.domElement.getBoundingClientRect()
  const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
  const ray = new THREE.Raycaster()
  ray.setFromCamera(ndc, w.camera)
  return ray
}
