import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Sex } from '../types'
import female from './marks-female.json'
import male from './marks-male.json'

/**
 * Simplified shapes for parts the anatomy model does not include:
 * thyroid, ribs, arm bones, and the vessels of the limbs and neck.
 * They were drawn on the male body, then moved and scaled to fit the one in use.
 */
const MARKS = { male, female }
/** Maps a point near the chest or the neck of the male body to the same place on this one. */
export function fitTo(sex: Sex, part: 'lungs' | 'airway'): THREE.Matrix4 {
  const [a, b] = male[part], [c, d] = MARKS[sex][part]
  const k = [0, 1, 2].map((i) => (d[i] - c[i]) / (b[i] - a[i]))
  return new THREE.Matrix4().set(k[0], 0, 0, c[0] - a[0] * k[0], 0, k[1], 0, c[1] - a[1] * k[1], 0, 0, k[2], c[2] - a[2] * k[2], 0, 0, 0, 1)
}
type P = [number, number, number]
const v = ([x, y, z]: P | number[]) => new THREE.Vector3(x, y, z)
const curve = (pts: THREE.Vector3[]) => new THREE.CatmullRomCurve3(pts, false, 'centripetal')
const tube = (c: THREE.Curve<THREE.Vector3>, radius: number, steps = 48, sides = 8) => new THREE.TubeGeometry(c, steps, radius, sides)

const CENTER_X = 0.003

export function thyroid(sex: Sex): THREE.BufferGeometry {
  const lobe = (side: number) => {
    const g = new THREE.SphereGeometry(1, 40, 32)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), narrow = 1 - 0.32 * Math.max(0, y) // lobes taper towards the top
      const bump = 1 + 0.035 * Math.sin(p.getX(i) * 9 + y * 11) * Math.cos(p.getZ(i) * 8)
      p.setXYZ(i, p.getX(i) * 0.0105 * narrow * bump, y * 0.025, p.getZ(i) * 0.0105 * narrow * bump)
    }
    g.rotateZ(side * -0.2).rotateY(side * 0.35).translate(CENTER_X + side * 0.0175, 0.626, 0.03)
    return g
  }
  // A flat band that bows forward over the windpipe and sinks into both lobes.
  const band = curve([v([CENTER_X - 0.02, 0.616, 0.03]), v([CENTER_X - 0.01, 0.6135, 0.0375]), v([CENTER_X, 0.6125, 0.0395]), v([CENTER_X + 0.01, 0.6135, 0.0375]), v([CENTER_X + 0.02, 0.616, 0.03])])
  const isthmus = tube(band, 0.0046, 40, 20).translate(0, -0.6135, 0).scale(1, 1.75, 1).translate(0, 0.6135, 0)
  const g = mergeGeometries([lobe(1), lobe(-1), isthmus]).applyMatrix4(fitTo(sex, 'airway'))
  g.computeVertexNormals()
  return g
}

export function ribsAndArms(sex: Sex): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 12; i++) {
    const t = i / 11
    const rx = 0.062 + 0.078 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI * 0.5), rz = 0.07 + 0.035 * Math.min(1, t * 2)
    const top = 0.588 - i * 0.0205, reach = i < 7 ? 1 : i < 10 ? 0.86 - (i - 7) * 0.06 : 0.5 - (i - 10) * 0.1
    for (const side of [1, -1]) {
      const pts = Array.from({ length: 16 }, (_, k) => {
        const a = (k / 15) * Math.PI * reach * 0.94 + 0.08
        return new THREE.Vector3(CENTER_X + side * Math.sin(a) * rx, top - 0.05 * (1 - Math.cos(a)) * 0.75 + (a > 2.2 ? (a - 2.2) * 0.02 : 0), -0.012 - Math.cos(a) * rz)
      })
      parts.push(tube(curve(pts), 0.0034, 40, 6))
    }
  }
  parts.push(new THREE.CapsuleGeometry(0.011, 0.1, 6, 12).scale(1, 1, 0.4).rotateX(-0.12).translate(CENTER_X, 0.485, 0.09))
  parts.forEach((g) => g.applyMatrix4(fitTo(sex, 'lungs')))
  for (const side of [1, -1]) {
    const arm = armPath(sex, side)
    const bone = (from: number, to: number, r: number, dz: number, dx = 0) => {
      const pts = Array.from({ length: 10 }, (_, k) => arm.getPointAt(from + ((to - from) * k) / 9).add(new THREE.Vector3(dx, 0, dz)))
      parts.push(tube(curve(pts), r, 24, 8))
      for (const end of [pts[0], pts[9]]) parts.push(new THREE.SphereGeometry(r * 1.7, 12, 10).translate(end.x, end.y, end.z))
    }
    bone(0, 0.5, 0.009, -0.005); bone(0.53, 0.93, 0.0055, 0, side * 0.009); bone(0.53, 0.93, 0.0055, 0, side * -0.009)
    parts.push(tube(curve([v([CENTER_X + side * 0.014, 0.566, 0.062]), v([side * 0.08, 0.582, 0.04]), v([side * 0.155, 0.572, -0.02])]), 0.005, 20, 8).applyMatrix4(fitTo(sex, 'lungs')))
  }
  // Merging needs matching attributes and indexes.
  return mergeGeometries(parts.map((g) => { const n = g.index ? g : g.toNonIndexed(); n.deleteAttribute('uv'); return n.index ? n.toNonIndexed() : n }))
}

function armPath(sex: Sex, side: number) {
  const { armL, armR } = MARKS[sex], fit = fitTo(sex, 'lungs')
  // Past the wrist the centre of a slice wanders between fingers, so stop where it no longer goes down.
  const raw = (side > 0 ? armL : armR).slice(2), end = raw.findIndex((p, i) => i > 0 && p[1] > raw[i - 1][1] - 0.008)
  return curve([v([side * 0.168, 0.54, -0.028]).applyMatrix4(fit), v([side * 0.213, 0.45, -0.026]).applyMatrix4(fit), ...raw.slice(0, end < 0 ? undefined : end).map(v)])
}

export interface Vessels { arteries: THREE.BufferGeometry; veins: THREE.BufferGeometry; arteryPaths: THREE.Curve<THREE.Vector3>[]; veinPaths: THREE.Curve<THREE.Vector3>[] }

export function limbVessels(sex: Sex): Vessels {
  const chest = fitTo(sex, 'lungs'), neck = fitTo(sex, 'airway'), { legL, legR } = MARKS[sex]
  const at = (p: P) => v(p).applyMatrix4(chest), up = (p: P) => v(p).applyMatrix4(neck)
  const shift = (pts: THREE.Vector3[], x: number, z: number) => pts.map((p) => p.clone().add(new THREE.Vector3(x, 0, z)))
  const routes = [1, -1].flatMap((side) => {
    const arm = armPath(sex, side).getPoints(14).slice(1)
    const leg = (side > 0 ? legL : legR).slice(1).filter((p, i, all) => !i || Math.abs(p[2] - all[i - 1][2]) < 0.04).map(v)
    return [
      [at([CENTER_X + side * 0.018, 0.55, 0.018]), at([side * 0.075, 0.572, 0.012]), at([side * 0.14, 0.555, -0.012]), ...arm],
      [at([side * 0.052, 0.075, -0.012]), at([side * 0.085, 0.03, 0.012]), ...shift(leg, 0, 0.012)],
      [at([CENTER_X + side * 0.012, 0.55, 0.012]), up([CENTER_X + side * 0.03, 0.62, 0.008]), up([side * 0.037, 0.7, 0.012]), up([side * 0.045, 0.775, 0.012])],
    ]
  })
  const trunk = [0.53, 0.45, 0.36, 0.27, 0.19, 0.115].map((y) => at([0, y, -0.028]))
  const arteryPaths = routes.map(curve), veinPaths = routes.map((r) => curve(shift(r, 0.009, -0.004).reverse()))
  const build = (list: THREE.Curve<THREE.Vector3>[]) => mergeGeometries(list.map((c) => tube(c, 0.0034, 90, 8)))
  const result = { arteries: build(arteryPaths), veins: build(veinPaths), arteryPaths, veinPaths }
  arteryPaths.push(curve(shift(trunk, 0.012, 0))); veinPaths.push(curve(shift(trunk, -0.014, 0).reverse()))
  return result
}
