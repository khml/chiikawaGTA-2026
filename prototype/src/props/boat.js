// 川の舟の形。前は +Z、水面が y=0。
import * as THREE from "three";
import { place, Sculpture } from "../style.js";
import { DARK_WOOD, plank, rod, WOOD } from "./shapes.js";

const ball = new THREE.SphereGeometry(1, 12, 8);
/** [左、前] の順。先頭が、こぐ子の席。 */
export const SEATS = [[0, -0.85], [0, 0.75], [0.3, 0.02], [-0.3, 0.02]];
export const SEAT_HEIGHT = 0.2;

/** 横の丸い、小さな木の舟の外側。 */
function hull() {
  const outline = [[0, 1.55], [0.42, 1.05], [0.62, 0.35], [0.64, -0.45], [0.54, -1.15], [0.36, -1.4]];
  const ring = [...outline, ...outline.slice(1).reverse().map(([x, z]) => [-x, z])];
  const at = [];
  const index = [];
  for (const [y, k] of [[-0.12, 0.72], [0.42, 1]]) for (const [x, z] of ring) at.push(x * k, y + (z > 1 ? 0.14 : 0) * (k === 1 ? 1 : 0), z * k);
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    index.push(i, i + n, j, j, i + n, j + n, i, j, i + n, j, j + n, i + n);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  shape.setIndex(index);
  const flat = shape.toNonIndexed();
  flat.computeVertexNormals();
  flat.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(flat.attributes.position.count * 2), 2));
  return { shape: flat, ring };
}

export function boatShape(color = "#e98f6b") {
  const s = new Sculpture();
  const { shape, ring } = hull();
  s.add(shape, color);
  ring.forEach(([x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length];
    s.add(plank(0.09, 0.08, Math.hypot(nx - x, nz - z) + 0.05, 0.02), "#fff3dc", [(x + nx) / 2, 0.44 + ((z > 1 ? 0.07 : 0) + (nz > 1 ? 0.07 : 0)), (z + nz) / 2],
      { rotate: [0, Math.atan2(nx - x, nz - z), 0] });
  });
  s.add(plank(0.95, 0.05, 2.1, 0.02), "#d3a271", [0, 0.04, -0.1]);
  for (const z of [-0.85, 0.02, 0.75]) s.add(plank(0.98, 0.06, 0.26, 0.02), WOOD, [0, 0.18, z]);
  // 夜は、舳先の灯りで行く先が分かる
  s.add(rod(0.03, 0.03, 0.75, 6), DARK_WOOD, [0, 0.85, 1.36]);
  s.add(ball, "#ffd86b", [0, 1.26, 1.36], { scale: [0.13, 0.16, 0.13] });
  return s.geometry();
}

function oarShape(side) {
  const s = new Sculpture();
  s.add(rod(0.03, 0.03, 1.5, 6), WOOD, [side * 0.55, 0, 0], { rotate: [0, 0, Math.PI / 2] });
  s.add(plank(0.42, 0.04, 0.17, 0.02), "#fff3dc", [side * 1.35, 0, 0]);
  return s.geometry();
}

/** 乗る舟。オールは、こぐのに合わせて動かす。 */
export function createBoatModel(scene) {
  const group = place(boatShape(), scene);
  const oars = [1, -1].map((side) => {
    const oar = place(oarShape(side), group, { x: side * 0.6, y: 0.5, z: -0.35 });
    return { oar, side };
  });
  return {
    group,
    /** stroke は、こいだ量。 */
    row(stroke) {
      for (const { oar, side } of oars) {
        oar.rotation.set(0, side * Math.sin(stroke) * 0.45, side * (-0.22 + Math.cos(stroke) * 0.16));
      }
    },
  };
}
