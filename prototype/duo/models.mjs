import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const paint = [0xff382c, 0x0085fc];
const tire = 0x24223a, ink = 0x15162b, white = 0xfff8e6;
const materials = new Map();

export function part(root, geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) {
  if (!materials.has(color)) materials.set(color, new T.MeshLambertMaterial({ color }));
  const mesh = new T.Mesh(geometry, materials.get(color));
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  root.add(mesh);
  return mesh;
}

export function box(root, color, x, y, z, w, h, d, yaw = 0) {
  return part(root, new T.BoxGeometry(w, h, d), color, x, y, z, 0, yaw);
}

export function oval(root, color, x, y, z, w, h, d, segments = 10) {
  const m = part(root, new T.SphereGeometry(1, segments, Math.ceil(segments * 0.65)), color, x, y, z);
  m.scale.set(w, h, d);
  return m;
}

// 固定部品をまとめ、スマホでも描画命令が木やタイヤの本数に比例しないようにする。
export function combine(root) {
  root.updateMatrixWorld();
  const pieces = [];
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry;
    g.deleteAttribute("uv");
    g.applyMatrix4(obj.matrixWorld);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) obj.material.color.toArray(colors, i);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    pieces.push(g);
  });
  return new T.Mesh(mergeGeometries(pieces), new T.MeshLambertMaterial({ vertexColors: true }));
}

function decal(number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#171933";
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fffdf4";
  ctx.font = "italic 1000 90px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(number, 59, 96);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.Mesh(new T.PlaneGeometry(0.36, 0.36), new T.MeshBasicMaterial({ map, transparent: true }));
}

export function makeKart(slot) {
  const root = new T.Group(), body = new T.Group();
  const color = paint[slot], trim = slot ? 0x55efff : 0xffbd25;
  const round = (c, x, y, z, w, h, d, r, tilt = 0) =>
    part(body, new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z, tilt);
  round(ink, 0, 0.235, 0, 1.39, 0.18, 2.1, 0.08);
  round(ink, 0, 0.24, 1.12, 1.78, 0.12, 0.4, 0.05);
  round(color, 0, 0.38, 1.13, 1.73, 0.27, 0.38, 0.11);
  round(white, 0, 0.4, 1.15, 0.46, 0.27, 0.38, 0.08);
  round(color, 0, 0.565, 0.81, 0.6, 0.32, 1.01, 0.12, 0.39);
  round(white, 0, 0.695, 0.89, 0.42, 0.12, 0.85, 0.055, 0.39);
  round(ink, 0, 0.65, -0.45, 0.87, 0.87, 0.22, 0.1, -0.14);
  round(tire, 0, 0.4, -0.91, 1.05, 0.4, 0.37, 0.06);
  round(color, 0, 0.77, -1.01, 1.71, 0.11, 0.34, 0.04);
  round(white, 0, 0.775, -1.02, 0.44, 0.12, 0.35, 0.03);

  for (const side of [-1, 1]) {
    round(color, side * 0.7, 0.405, 0, 0.39, 0.38, 0.97, 0.12);
    round(trim, side * 0.7, 0.37, 0, 0.41, 0.11, 0.9, 0.055);
    round(white, side * 0.59, 0.392, 1.303, 0.285, 0.107, 0.05, 0.024);
    round(ink, side * 0.42, 0.62, -0.98, 0.085, 0.33, 0.22, 0.03);
    round(0xff404e, side * 0.345, 0.43, -1.104, 0.25, 0.1, 0.025, 0.012);
    round(color, side * 0.805, 0.786, -1.01, 0.1, 0.21, 0.38, 0.045);
    for (const end of [-1, 1]) {
      const z = end * 0.747, r = end === 1 ? 0.28 : 0.32;
      const wheel = (c, radius, x, w) => part(body, new T.CylinderGeometry(radius, radius, w, 24),
        c, side * x, r, z, 0, 0, Math.PI / 2);
      wheel(tire, r, 0.774, 0.37);
      wheel(ink, r * 0.87, 0.789, 0.36);
      wheel(trim, r * 0.62, 0.97, 0.021);
      wheel(0x3a4053, r * 0.49, 0.983, 0.02);
      wheel(white, r * 0.21, 1, 0.02);
    }
    oval(body, ink, side * 0.294, 0.804, 0.19, 0.12, 0.117, 0.34).rotation.x = -0.28;
    oval(body, white, side * 0.257, 0.875, 0.425, 0.112, 0.12, 0.132);
    part(body, new T.CylinderGeometry(0.09, 0.09, 0.28, 14), 0x666781, side * 0.13, 0.33, -1.1, Math.PI / 2);
    part(body, new T.CylinderGeometry(0.065, 0.065, 0.04, 14), ink, side * 0.13, 0.33, -1.24, Math.PI / 2);
  }
  part(body, new T.TorusGeometry(0.25, 0.035, 8, 24), tire, 0, 0.83, 0.45, -0.55);
  oval(body, color, 0, 0.805, -0.11, 0.38, 0.43, 0.29);
  oval(body, white, 0, 1.36, -0.095, 0.458, 0.465, 0.45, 32);
  oval(body, color, 0, 1.36, -0.095, 0.268, 0.48, 0.461, 28);
  oval(body, trim, 0, 1.36, -0.095, 0.071, 0.484, 0.467, 24);
  round(ink, 0, 1.38, 0.174, 0.888, 0.394, 0.45, 0.19, -0.068);
  round(0x234075, 0, 1.406, 0.188, 0.84, 0.295, 0.45, 0.147, -0.068);
  round(0x76dfff, 0, 1.471, 0.208, 0.74, 0.107, 0.404, 0.052, -0.068);
  round(0xc4fbff, -0.135, 1.49, 0.407, 0.24, 0.043, 0.018, 0.009);
  for (const side of [-1, 1]) oval(body, color, side * 0.436, 1.35, 0.038, 0.046, 0.112, 0.112);
  root.add(combine(body));
  const badge = decal(slot + 1);
  badge.rotation.x = -1.18;
  badge.position.set(0, 0.755, 0.926);
  root.add(badge);
  const shadow = new T.Mesh(new T.CircleGeometry(1, 24), new T.MeshBasicMaterial({
    color: 0x21152e, transparent: true, opacity: 0.52, depthWrite: false,
  }));
  shadow.scale.set(1.14, 1.39, 1);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.075, 0.026, -0.12);
  root.add(shadow);
  const jets = new T.Group();
  for (const side of [-1, 1]) oval(jets, 0x46efff, side * 0.13, 0.33, -1.63, 0.09, 0.09, 0.45);
  root.add(jets);
  return { root, jets };
}
