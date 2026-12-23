import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import type { OrganId, Sex } from '../types'
import { fitTo, limbVessels, ribsAndArms, thyroid } from './extras'

export type Layer = 'skin' | 'skeleton' | 'organs' | 'blood'
export type Layers = Record<Layer, boolean>

/** layer, colour when solid, colour of its glow, and how it looks in the overview: [solid, glow]. */
const PARTS: Record<string, { layer: Layer; color: number; glow?: number; rest: [number, number]; rough?: number }> = {
  skin: { layer: 'skin', color: 0x2a8fe0, rest: [0, 0.62] },
  ribs: { layer: 'skeleton', color: 0x9fd4ff, rest: [0, 0.4] },
  spine: { layer: 'skeleton', color: 0x9fd4ff, rest: [0, 0.34] },
  bones: { layer: 'skeleton', color: 0x9fd4ff, rest: [0, 0.5] },
  brain: { layer: 'organs', color: 0x9fb8ff, rest: [0, 0.28] },
  lungs: { layer: 'organs', color: 0xc98fa8, glow: 0x7fb4ff, rest: [0, 0.3] },
  gut: { layer: 'organs', color: 0xd99a86, glow: 0x7fb4ff, rest: [0, 0.22] },
  airway: { layer: 'organs', color: 0xb9d6ea, rest: [0, 0.35] },
  spleen: { layer: 'organs', color: 0x8e2a48, rest: [0.9, 0.2], rough: 0.4 },
  thyroid: { layer: 'organs', color: 0xd9564f, rest: [1, 0.3], rough: 0.45 },
  heart: { layer: 'organs', color: 0xc4202f, rest: [1, 0.3], rough: 0.36 },
  liver: { layer: 'organs', color: 0x9c3327, rest: [1, 0.3], rough: 0.34 },
  gallbladder: { layer: 'organs', color: 0x6f8f3a, rest: [1, 0.1], rough: 0.4 },
  pancreas: { layer: 'organs', color: 0xe0a052, rest: [1, 0.3], rough: 0.5 },
  kidneys: { layer: 'organs', color: 0xa82a34, rest: [1, 0.3], rough: 0.36 },
  urinary: { layer: 'organs', color: 0xd8b070, rest: [0.75, 0.1], rough: 0.5 },
  arteries: { layer: 'blood', color: 0xe02a34, rest: [0.85, 0.2], rough: 0.4 },
  veins: { layer: 'blood', color: 0x2f62d8, rest: [0.7, 0.2], rough: 0.4 },
}

/** What to light up for each organ. `with` sets how solid the neighbours stay. */
const FOCUS: Record<OrganId, { parts: string[]; with?: Record<string, number>; zoom: number; turn: number }> = {
  thyroid: { parts: ['thyroid'], with: { arteries: 0.25, veins: 0.2, airway: 0 }, zoom: 3.6, turn: 0.25 },
  heart: { parts: ['heart'], with: { arteries: 0.85, veins: 0.75 }, zoom: 2.6, turn: 0.18 },
  liver: { parts: ['liver', 'gallbladder'], with: { arteries: 0.3, veins: 0.3 }, zoom: 2.1, turn: -0.2 },
  pancreas: { parts: ['pancreas'], with: { arteries: 0.3, veins: 0.3 }, zoom: 2.9, turn: 0.1 },
  kidneys: { parts: ['kidneys', 'urinary'], with: { arteries: 0.6, veins: 0.5 }, zoom: 1.9, turn: 0.12 },
  blood: { parts: ['arteries', 'veins'], with: { heart: 0.75 }, zoom: 1, turn: 0.15 },
  bones: { parts: ['bones', 'spine', 'ribs'], zoom: 1, turn: 0.3 },
}

const glowMaterial = (color: number) => new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color(color) }, power: { value: 0 } },
  vertexShader: `varying vec3 n; varying vec3 e;
    void main(){ vec4 p = modelViewMatrix * vec4(position,1.); n = normalize(normalMatrix*normal); e = normalize(-p.xyz); gl_Position = projectionMatrix*p; }`,
  fragmentShader: `uniform vec3 color; uniform float power; varying vec3 n; varying vec3 e;
    void main(){ float r = 1. - abs(dot(normalize(n), normalize(e))); gl_FragColor = vec4(color * (pow(r, 2.4) * 1.15 + .045) * power, 1.); }`,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide,
})

interface Part { name: string; layer: Layer; solid: THREE.Mesh[]; glow: THREE.Mesh[]; now: [number, number]; goal: [number, number]; mat: THREE.MeshPhysicalMaterial; glowMat: THREE.ShaderMaterial; baseGlow: number; tint: THREE.Color; lift: number; flagged?: boolean }
export interface View { organ?: OrganId; layers: Layers; isolate: boolean; /** Sways the camera gently, for the guided tour. */ drift?: boolean }

export class BodyScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(26, 1, 0.05, 20)
  private controls: OrbitControls
  private parts = new Map<string, Part>()
  private boxes = {} as Record<OrganId, THREE.Box3>
  private flow: { points: THREE.Points; paths: THREE.Curve<THREE.Vector3>[]; offsets: Float32Array }[] = []
  private flight?: { t: number; from: THREE.Vector3; to: THREE.Vector3; lookFrom: THREE.Vector3; lookTo: THREE.Vector3 }
  private view: View = { layers: { skin: true, skeleton: true, organs: true, blood: true }, isolate: false }
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches
  private clock = new THREE.Timer()
  private resize: ResizeObserver
  private full = false
  private dust: THREE.Points
  onFrame?: () => void
  onPick?: (organ: OrganId) => void
  /** The organ under the mouse changed. */
  onHover?: (organ?: OrganId) => void
  private hovered?: OrganId
  private pointer?: { x: number; y: number }
  private lastLook = 0
  private swayed = 0
  private ray = new THREE.Raycaster()

  constructor(private host: HTMLElement, private sex: Sex) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    const el = this.renderer.domElement
    host.prepend(el)
    this.scene.background = backdrop()
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.55
    pmrem.dispose()
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-1.2, 1.6, 2)
    const rim = new THREE.DirectionalLight(0x5db8ff, 2.4); rim.position.set(1.6, 0.6, -1.6)
    this.scene.add(key, rim, floor(), this.dust = dust())
    this.controls = new OrbitControls(this.camera, el)
    Object.assign(this.controls, { enablePan: false, enableDamping: !this.still, minDistance: 0.25, maxDistance: 6, maxPolarAngle: Math.PI * 0.72, minPolarAngle: Math.PI * 0.22 })
    el.style.touchAction = 'pan-y' // keep the page scrollable on phones
    this.controls.addEventListener('start', () => { this.flight = undefined })
    this.listenForPicks(el)
    this.resize = new ResizeObserver(() => this.fit()); this.resize.observe(host)
  }

  async load(onProgress: (share: number) => void) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}body-${this.sex}.glb`, (e) => e.total && onProgress(e.loaded / e.total))
    const meshes = new Map<string, THREE.Mesh[]>()
    const add = (name: string, mesh: THREE.Mesh) => meshes.set(name, [...(meshes.get(name) ?? []), mesh])
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => { if (o instanceof THREE.Mesh) { const m = new THREE.Mesh(o.geometry); m.applyMatrix4(o.matrixWorld); add(o.name in PARTS ? o.name : o.parent!.name, m) } })
    const vessels = limbVessels(this.sex)
    add('thyroid', new THREE.Mesh(thyroid(this.sex))); add('ribs', new THREE.Mesh(ribsAndArms(this.sex)))
    add('arteries', new THREE.Mesh(vessels.arteries)); add('veins', new THREE.Mesh(vessels.veins))

    for (const [name, spec] of Object.entries(PARTS)) {
      const list = meshes.get(name)
      if (!list) throw new Error(`Body model is missing ${name}`)
      const mat = new THREE.MeshPhysicalMaterial({ color: spec.color, roughness: spec.rough ?? 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4, transparent: true, emissive: spec.color, emissiveIntensity: 0 })
      const glowMat = glowMaterial(spec.glow ?? spec.color)
      const solid = list, glow = list.map((m) => { const g = m.clone(); g.material = glowMat; return g })
      solid.forEach((m) => { m.material = mat; m.userData.part = name })
      glow.forEach((m) => { m.renderOrder = spec.layer === 'skin' ? 3 : 2 })
      this.scene.add(...solid, ...glow)
      this.parts.set(name, { name, layer: spec.layer, solid, glow, mat, glowMat, now: [0, 0], goal: [0, 0], baseGlow: spec.glow ?? spec.color, tint: new THREE.Color(spec.glow ?? spec.color), lift: 0 })
    }
    for (const id of Object.keys(FOCUS) as OrganId[]) {
      const box = new THREE.Box3()
      if (id === 'blood') box.set(new THREE.Vector3(-0.3, 0.2, -0.1), new THREE.Vector3(0.3, 0.82, 0.1))
      else if (id === 'bones') box.set(new THREE.Vector3(-0.2, -0.05, -0.1), new THREE.Vector3(0.2, 0.68, 0.1))
      else if (id === 'kidneys') this.parts.get('kidneys')!.solid.forEach((m) => box.expandByObject(m))
      else this.parts.get(FOCUS[id].parts[0])!.solid.forEach((m) => box.expandByObject(m))
      if (id === 'blood' || id === 'bones') box.applyMatrix4(fitTo(this.sex, 'lungs'))
      this.boxes[id] = box
    }
    this.addFlow(vessels.arteryPaths, 0xffb0a8); this.addFlow(vessels.veinPaths, 0x9fd0ff)
    this.apply(); this.fit(); this.enter()
    this.renderer.setAnimationLoop(() => this.frame())
  }

  /** Tints the glow of each organ that needs attention. */
  setStatus(colors: Partial<Record<OrganId, string>>) {
    for (const id of Object.keys(FOCUS) as OrganId[]) {
      if (id === 'blood' || id === 'bones') continue // tinting whole systems would hide everything else
      const part = this.parts.get(FOCUS[id].parts[0])
      if (!part) continue
      part.tint.set(colors[id] ?? part.baseGlow)
      if (this.still) part.glowMat.uniforms.color.value.copy(part.tint)
      part.flagged = !!colors[id]
    }
    this.apply()
  }

  setView(view: View) {
    const moved = view.organ !== this.view.organ
    this.view = view
    this.apply()
    if (moved) { this.full = false; this.fly() }
  }

  /** Brightens an organ, from the mouse on the body or from the list beside it. */
  highlight(organ?: OrganId) { this.hovered = organ }

  private apply() {
    const { organ, layers, isolate } = this.view
    const focus = organ && FOCUS[organ]
    for (const [name, part] of this.parts) {
      let goal: [number, number] = [...PARTS[name].rest]
      if (part.flagged) goal[1] = 0.95
      if (focus) {
        const main = focus.parts.includes(name)
        goal = main ? (part.layer === 'skeleton' ? [0.92, 0.5] : [1, 0.16]) : [isolate ? 0 : focus.with?.[name] ?? 0, isolate ? 0 : PARTS[name].rest[1] * (part.layer === 'skin' ? 0.6 : 0.35)]
        if (!main && part.layer === 'organs' && !isolate) goal[1] = Math.min(goal[1], 0.09)
      }
      part.goal = layers[part.layer] ? goal : [0, 0]
      if (this.still) part.now = [...part.goal]
    }
    for (const f of this.flow) f.points.visible = layers.blood && (!isolate || organ === 'blood')
  }

  private place(organ?: OrganId) {
    const look = new THREE.Vector3(), dir = new THREE.Vector3(0, 0.02, 1)
    let height: number, width: number
    if (organ) {
      const size = this.boxes[organ].getSize(new THREE.Vector3())
      this.boxes[organ].getCenter(look)
      const f = FOCUS[organ]
      height = size.y * f.zoom; width = size.x * f.zoom
      dir.set(Math.sin(f.turn), 0.06, Math.cos(f.turn)).normalize()
    } else {
      look.set(0, this.full ? 0 : 0.36, 0).applyMatrix4(fitTo(this.sex, 'lungs')); height = this.full ? 2.05 : 1.24; width = this.full ? 1.1 : 1.02
    }
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    return { look, at: look.clone().addScaledVector(dir, Math.max(height / 2 / half, width / 2 / half / this.camera.aspect)) }
  }
  private jump() { const { look, at } = this.place(this.view.organ); this.camera.position.copy(at); this.controls.target.copy(look); this.controls.update() }
  /** First view: comes in from a little further away and to the side. */
  private enter() {
    this.jump()
    if (this.still) return
    const { look, at } = this.place(this.view.organ)
    this.camera.position.copy(at).sub(look).multiplyScalar(1.45).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.7).add(look)
    this.fly()
  }
  private fly() {
    this.swayed = 0
    if (!this.parts.size || this.still) return this.jump()
    const { look, at } = this.place(this.view.organ)
    this.flight = { t: 0, from: this.camera.position.clone(), to: at, lookFrom: this.controls.target.clone(), lookTo: look }
  }
  zoom(by: number) {
    this.flight = undefined
    const d = this.camera.position.clone().sub(this.controls.target)
    d.setLength(THREE.MathUtils.clamp(d.length() * by, this.controls.minDistance, this.controls.maxDistance))
    this.camera.position.copy(this.controls.target).add(d)
  }
  turn(angle: number) {
    this.flight = undefined
    this.camera.position.sub(this.controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle).add(this.controls.target)
  }
  reset() { this.full = false; this.fly() }
  wholeBody() { this.full = true; this.fly() }

  /** Screen position of a point on an organ. `x` and `y` run from -1 to 1 across it as seen on screen. */
  anchor(organ: OrganId, x: number, y: number) {
    const box = this.boxes[organ]
    if (!box) return undefined
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3())
    const p = c.add(new THREE.Vector3((s.x / 2) * x, (s.y / 2) * y, s.z * 0.2)).project(this.camera)
    return { x: ((p.x + 1) / 2) * this.host.clientWidth, y: ((1 - p.y) / 2) * this.host.clientHeight }
  }

  private addFlow(paths: THREE.Curve<THREE.Vector3>[], color: number) {
    const each = 26, n = paths.length * each
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    const points = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.013, map: dot(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }))
    points.frustumCulled = false; points.renderOrder = 4
    this.flow.push({ points, paths, offsets: Float32Array.from({ length: n }, (_, i) => (i % each) / each) })
    this.scene.add(points)
  }

  private frame() {
    this.clock.update()
    const dt = Math.min(this.clock.getDelta(), 0.05), time = this.clock.getElapsed()
    if (this.flight) {
      const f = this.flight
      f.t = Math.min(1, f.t + dt / 1.3)
      const k = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2
      this.camera.position.lerpVectors(f.from, f.to, k); this.controls.target.lerpVectors(f.lookFrom, f.lookTo, k)
      if (f.t === 1) this.flight = undefined
    }
    if (this.view.drift && !this.flight && !this.still) {
      this.swayed += dt
      this.camera.position.sub(this.controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.cos(this.swayed * 0.55) * 0.11 * dt).add(this.controls.target)
    }
    this.controls.update()
    this.look(time)
    if (!this.still) this.dust.rotation.y = time * 0.012
    const lit = this.hovered && FOCUS[this.hovered].parts
    const ease = 1 - Math.exp(-dt * 5)
    for (const p of this.parts.values()) {
      for (const i of [0, 1]) p.now[i] += (p.goal[i] - p.now[i]) * ease
      p.mat.opacity = p.now[0]; p.mat.depthWrite = p.now[0] > 0.6
      const lift = lit?.includes(p.name) ? 1 : 0
      p.lift += (lift - p.lift) * (this.still ? 1 : 1 - Math.exp(-dt * 12))
      p.mat.emissiveIntensity = p.lift * 0.32
      p.glowMat.uniforms.color.value.lerp(p.tint, ease)
      // Areas that need attention breathe slowly, so they are found without reading the labels.
      const breathe = p.flagged && !this.view.organ && !this.still ? 0.8 + 0.2 * Math.sin(time * 2.2) : 1
      p.glowMat.uniforms.power.value = p.now[1] * breathe * (1 + p.lift * 0.9)
      p.solid.forEach((m) => { m.visible = p.now[0] > 0.01 }); p.glow.forEach((m) => { m.visible = p.now[1] > 0.005 })
    }
    const beat = !this.still && (!this.view.organ || this.view.organ === 'heart') ? 1 + 0.018 * Math.max(0, Math.sin(time * 7)) ** 3 : 1
    this.beat(beat)
    const at = new THREE.Vector3()
    for (const f of this.flow) {
      const pos = f.points.geometry.attributes.position as THREE.BufferAttribute
      const each = f.offsets.length / f.paths.length
      f.offsets.forEach((o, i) => { f.paths[Math.floor(i / each)].getPoint((o + (this.still ? 0 : time * 0.07)) % 1, at); pos.setXYZ(i, at.x, at.y, at.z) })
      pos.needsUpdate = true
      const mat = f.points.material as THREE.PointsMaterial, behind = !!this.view.organ && this.view.organ !== 'blood'
      mat.opacity = behind ? 0.4 : 0.85; mat.depthTest = behind
    }
    this.renderer.render(this.scene, this.camera)
    this.onFrame?.()
  }

  private heartRest?: THREE.Matrix4[]
  private beat(scale: number) {
    const part = this.parts.get('heart')!, meshes = [...part.solid, ...part.glow]
    this.heartRest ??= meshes.map((m) => { m.updateMatrix(); m.matrixAutoUpdate = false; return m.matrix.clone() })
    const c = this.boxes.heart.getCenter(new THREE.Vector3())
    const around = new THREE.Matrix4().makeTranslation(c).multiply(new THREE.Matrix4().makeScale(scale, scale, scale)).multiply(new THREE.Matrix4().makeTranslation(c.negate()))
    meshes.forEach((m, i) => { m.matrix.multiplyMatrices(around, this.heartRest![i]); m.matrixWorldNeedsUpdate = true })
  }

  private listenForPicks(el: HTMLElement) {
    let down = { x: 0, y: 0 }
    el.addEventListener('pointermove', (e) => { this.pointer = e.pointerType === 'mouse' && !e.buttons ? { x: e.clientX, y: e.clientY } : undefined })
    el.addEventListener('pointerleave', () => { this.pointer = undefined; this.point(undefined) })
    el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY } })
    el.addEventListener('click', (e) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return
      const organ = this.organAt(e.clientX, e.clientY)
      if (organ) this.onPick?.(organ)
    })
  }
  private organAt(x: number, y: number): OrganId | undefined {
    const r = this.renderer.domElement.getBoundingClientRect()
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.camera)
    const solid = [...this.parts.values()].filter((p) => p.now[0] > 0.25).flatMap((p) => p.solid)
    const hit = this.ray.intersectObjects(solid, false)[0]?.object.userData.part as string | undefined
    return hit ? (Object.keys(FOCUS) as OrganId[]).find((id) => FOCUS[id].parts.includes(hit)) : undefined
  }
  /** Checks what is under the mouse, at most ten times a second and only after it moved. */
  private look(time: number) {
    if (!this.pointer || time - this.lastLook < 0.1) return
    this.lastLook = time
    this.point(this.organAt(this.pointer.x, this.pointer.y))
    this.pointer = undefined
  }
  private pointed?: OrganId
  private point(organ?: OrganId) {
    if (organ === this.pointed) return
    this.pointed = organ
    this.renderer.domElement.style.cursor = organ ? 'pointer' : ''
    this.onHover?.(organ)
  }

  private fit() {
    const { clientWidth: w, clientHeight: h } = this.host
    if (!w || !h) return
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix()
    if (this.parts.size) { this.flight = undefined; this.jump() }
  }

  dispose() {
    this.renderer.setAnimationLoop(null); this.resize.disconnect(); this.controls.dispose()
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) { o.geometry.dispose(); (o.material as THREE.Material).dispose() } })
    this.scene.environment?.dispose(); (this.scene.background as THREE.Texture).dispose()
    this.renderer.dispose(); this.renderer.domElement.remove()
  }
}

function paint(size: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas'); el.width = el.height = size
  draw(el.getContext('2d')!)
  const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace
  return t
}
const radial = (c: CanvasRenderingContext2D, size: number, stops: [number, string][]) => {
  const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  stops.forEach(([at, color]) => g.addColorStop(at, color)); c.fillStyle = g; c.fillRect(0, 0, size, size)
}
const backdrop = () => paint(512, (c) => { c.fillStyle = '#04111f'; c.fillRect(0, 0, 512, 512); radial(c, 512, [[0, '#0f4a7c'], [0.35, '#0a3158'], [0.7, '#061d36'], [1, '#04111f']]) })
const dot = () => paint(64, (c) => radial(c, 64, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']]))
/** Faint specks around the body, for depth. */
function dust() {
  const n = 260, at = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = 0.7 + Math.random() * 1.6
    at.set([Math.cos(a) * r, -0.9 + Math.random() * 2.2, Math.sin(a) * r], i * 3)
  }
  const points = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)),
    new THREE.PointsMaterial({ color: 0x7cc4ff, size: 0.011, map: dot(), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }))
  points.frustumCulled = false
  return points
}
function floor() {
  const group = new THREE.Group()
  for (const r of [0.36, 0.5, 0.52]) group.add(new THREE.Mesh(new THREE.RingGeometry(r, r + 0.003, 120), new THREE.MeshBasicMaterial({ color: 0x4aa8ee, transparent: true, opacity: 0.45, side: THREE.DoubleSide })))
  group.rotation.x = -Math.PI / 2; group.position.y = -0.92
  return group
}
