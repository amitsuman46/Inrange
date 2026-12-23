/**
 * Turns the Human Reference Atlas bodies (240 to 370 MB each) into public/body-male.glb and body-female.glb (about 2 MB each).
 *
 * Only needed if you want to change the models. From any empty folder:
 *   npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer
 *   curl -O https://cdn.humanatlas.io/digital-objects/ref-organ/united-male/v1.10/assets/3d-vh-m-united.glb
 *   curl -O https://cdn.humanatlas.io/digital-objects/ref-organ/united-female/v1.10/assets/3d-vh-f-united.glb
 *   node build-body.mjs male 3d-vh-m-united.glb body-male.glb marks-male.json
 *   node build-body.mjs female 3d-vh-f-united.glb body-female.glb marks-female.json
 *
 * Source: 3D Reference Organ Sets for United, Male and Female, v1.10, Human Reference Atlas, CC BY 4.0.
 * Changes: parts merged into groups, meshes simplified and compressed, skin smoothed like a shop mannequin.
 */
import { writeFileSync } from 'node:fs'
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { quantize } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

const [sex, src, out, marksOut] = process.argv.slice(2)
if (sex !== 'male' && sex !== 'female') throw new Error('Start with male or female')
const PREFIX = sex === 'male' ? 'VH_M_' : 'VH_F_'
// name: [triangles, parts to include, parts to leave out]
const GROUPS = {
  skin: [60000, ['skin']],
  heart: [36000, ['cardiac_chamber']],
  liver: [22000, [sex === 'male' ? 'liver_capsule' : 'capsule_of_the_liver']],
  gallbladder: [1800, ['gallbladder_']],
  pancreas: [18000, ['pancreas']],
  kidneys: [18000, ['kidney_capsule_L', 'kidney_capsule_R', 'hilum_of_kidney_L', 'hilum_of_kidney_R']],
  urinary: [14000, ['renal_pelvis_ureter', 'urinary_bladder']],
  spleen: [8000, ['spleen']],
  lungs: [14000, ['lungs']],
  gut: [26000, ['small_intestine', 'colon']],
  brain: [16000, ['Allen_brain']],
  airway: [12000, ['larynx', 'trachea_of_respiratory_system']],
  spine: [45000, ['vertebra']],
  bones: [26000, ['pelvis', 'lower_limb'], ['VH_M_ligaments_of_knee_R', 'VH_M_ligaments_of_knee_L', 'VH_F_ligaments_of_knee_R', 'VH_F_ligaments_of_knee_L']],
  arteries: [50000, ['blood_vasculature'], /eye|vein|placenta|uter/i],
  veins: [50000, ['blood_vasculature'], /eye|arter|placenta|uter/i],
}

await MeshoptEncoder.ready; await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const source = await io.read(src)
const byName = new Map(source.getRoot().listNodes().map((n) => [n.getName(), n]))

const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene()
let skinVerts
const boxes = {}
for (const [name, [target, parts, skip]] of Object.entries(GROUPS)) {
  const pos = [], index = [], seen = new Map()
  const walk = (node) => {
    if (skip instanceof RegExp ? skip.test(node.getName()) : skip?.includes(node.getName())) return
    const m = node.getWorldMatrix()
    for (const prim of node.getMesh()?.listPrimitives() ?? []) {
      const P = prim.getAttribute('POSITION').getArray(), I = prim.getIndices().getArray()
      const map = new Uint32Array(P.length / 3)
      for (let i = 0; i < map.length; i++) {
        const [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]
        const v = [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r])
        const key = v.map((n) => Math.round(n * 2e5)).join()
        if (!seen.has(key)) { seen.set(key, pos.length / 3); pos.push(...v) }
        map[i] = seen.get(key)
      }
      for (let i = 0; i < I.length; i += 3) {
        const t = [map[I[i]], map[I[i + 1]], map[I[i + 2]]]
        if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) index.push(...t)
      }
    }
    node.listChildren().forEach(walk)
  }
  for (const p of parts) {
    const node = byName.get(PREFIX + p) ?? byName.get(p)
    if (!node) throw new Error(`Missing part ${p}`)
    walk(node)
  }
  const positions = new Float32Array(pos)
  if (name === 'skin') {
    const x = middle(positions)
    smooth(positions, index, (a, b, c) => Math.abs(a - x) < 0.075 && b > -0.16 && b < 0.05 && c > -0.02, 4000)
    if (sex === 'female') smooth(positions, index, (a, b, c) => Math.abs(a - x) < 0.17 && b > 0.32 && b < 0.5 && c > 0.05, 120)
    skinVerts = positions
  }
  boxes[name] = box(positions)
  const [simple, error] = MeshoptSimplifier.simplify(new Uint32Array(index), positions, 3, Math.min(index.length, target * 3), 0.02, name === 'skin' ? [] : ['Prune'])
  const { p, n, idx } = finish(positions, simple)
  console.log(name.padEnd(12), index.length / 3, '->', idx.length / 3, 'error', error.toFixed(4))
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(p).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(n).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buffer))
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)))
}

await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 8 }))
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
await io.write(out, doc)
writeFileSync(marksOut, JSON.stringify({ ...limbs(skinVerts), lungs: boxes.lungs, airway: boxes.airway, spine: boxes.spine }))

function middle(p) { let s = 0; for (let i = 0; i < p.length; i += 3) s += p[i]; return s / (p.length / 3) }
function box(p) {
  const lo = [9, 9, 9], hi = [-9, -9, -9]
  for (let i = 0; i < p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]) }
  return [lo, hi].map((v) => v.map((n) => +n.toFixed(4)))
}

/** Relaxes part of the skin into a plain surface. */
function smooth(p, index, where, rounds) {
  const inside = (i) => where(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])
  const ids = []; for (let i = 0; i < p.length / 3; i++) if (inside(i)) ids.push(i)
  const set = new Set(ids), near = new Map(ids.map((i) => [i, new Set()]))
  for (let i = 0; i < index.length; i += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++)
    if (a !== b && set.has(index[i + a])) near.get(index[i + a]).add(index[i + b])
  const list = ids.map((i) => [i, [...near.get(i)]]).filter(([, n]) => n.length)
  for (let k = 0; k < rounds; k++) for (const [i, n] of list) for (let c = 0; c < 3; c++) {
    let s = 0; for (const j of n) s += p[j * 3 + c]
    p[i * 3 + c] = s / n.length
  }
}

/** Keeps only used vertices and works out smooth normals. */
function finish(positions, index) {
  const map = new Map(), p = [], idx = new Uint32Array(index.length)
  index.forEach((v, i) => {
    if (!map.has(v)) { map.set(v, p.length / 3); p.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]) }
    idx[i] = map.get(v)
  })
  const n = new Float32Array(p.length)
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]
    const u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k])
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) n[q + k] += f[k]
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l }
  return { p: new Float32Array(p), n, idx }
}

/** Centre line of each arm and leg, used to place the simplified limb vessels and arm bones. */
function limbs(p) {
  const slice = (axis, at, keep) => {
    const s = [0, 0, 0]; let n = 0
    for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + axis] - at) < 0.006 && keep(p[i], p[i + 1])) { for (let c = 0; c < 3; c++) s[c] += p[i + c]; n++ }
    return n ? s.map((x) => +(x / n).toFixed(4)) : null
  }
  const line = (from, to, axis, keep) => Array.from({ length: 12 }, (_, k) => slice(axis, from + ((to - from) * k) / 11, keep)).filter(Boolean)
  return {
    armL: line(0.22, 0.47, 0, (x, y) => y > -0.2), armR: line(-0.22, -0.47, 0, (x, y) => y > -0.2),
    legL: line(0.0, -0.84, 1, (x) => x > 0.02 && x < 0.3), legR: line(0.0, -0.84, 1, (x) => x < -0.02 && x > -0.3),
  }
}
