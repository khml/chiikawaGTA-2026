// 車の種類ごとの部品と飾り。当たり判定、座席、前照灯の位置が変わらないよう、車体の上と外側に足す。
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { toon } from "../style.js";

/** 灯りの色。lens と glow は昼の灯り、night と pool は夜に光る色と地面の明かり。 */
export const LIGHT_TONES = {
  usual: { lens: "#fffbe0", glow: "#fff2b0", night: "#fff6c8", pool: "#4c4020" },
  sky: { lens: "#d5f1ff", glow: "#8fd8ff", night: "#a8e4ff", pool: "#1f4054" },
  peach: { lens: "#ffe0ec", glow: "#ffa8c8", night: "#ffb8d4", pool: "#4f2438" },
  mint: { lens: "#e0ffe6", glow: "#a0f0b0", night: "#b8ffc8", pool: "#23482c" },
};

/** 種類ごとの車輪。書いていない種類は、いつもの車と同じ。 */
const WHEELS = { mame: { radius: 0.25 }, nohara: { radius: 0.35, track: 0.82, width: 0.26 } };
export const bodyShapeOf = (type) => WHEELS[type] ?? {};

// 車の本体より細かくは作らない。薄い部品の角は丸めても見えないので、ただの箱にする
const box = (w, h, d) => (Math.min(w, h, d) < 0.15 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, 0.04));
const ball = (r) => new THREE.SphereGeometry(r, 8, 5);
const pole = (r, height) => new THREE.CylinderGeometry(r, r, height, 6);

function flatShape(points) {
  return new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))));
}

const star = () => flatShape(Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
  const r = i % 2 ? 0.1 : 0.22;
  return [Math.cos(a) * r, Math.sin(a) * r];
}));

const flower = () => flatShape(Array.from({ length: 40 }, (_, i) => {
  const a = (i / 40) * Math.PI * 2;
  const r = 0.14 + 0.07 * Math.abs(Math.cos(a * 2.5));
  return [Math.cos(a) * r, Math.sin(a) * r];
}));

/** add(形, 素材, x, y, z) は car.js の車体へ部品を足し、その部品を返す。 */
const TYPE_PARTS = {
  mame(add, { body, cream, dark }) {
    for (const x of [-0.72, 0.72]) {
      for (const z of [-0.82, 0.82]) add(ball(1), body, x, 0.52, z).scale.set(0.2, 0.2, 0.4);
      add(pole(0.02, 0.24), dark, x * 1.1, 0.88, 0.6);
      add(ball(0.11), body, x * 1.1, 1.04, 0.6);
    }
    add(ball(1), body, 0, 0.7, 0.95).scale.set(0.55, 0.09, 0.34);
    add(pole(0.015, 0.6), dark, 0.62, 1.05, -1.18);
    add(ball(0.08), cream, 0.62, 1.38, -1.18);
  },
  nimotsu(add, { body, cream }) {
    for (const x of [-0.74, 0.74]) add(box(0.12, 0.42, 0.52), body, x, 0.98, -1.08);
    add(box(1.6, 0.5, 0.1), body, 0, 1.02, -1.34);
    const wood = toon("#d8a86a");
    add(box(0.62, 0.46, 0.4), wood, -0.34, 1.08, -1.08);
    add(box(0.56, 0.34, 0.38), cream, 0.34, 1.02, -1.08);
    add(box(0.4, 0.3, 0.34), wood, 0.28, 1.34, -1.08);
  },
  hayate(add, { body, cream, dark }) {
    add(box(1.24, 0.12, 0.3), body, 0, 0.3, 1.42);
    for (const x of [-0.2, 0.2]) add(box(0.14, 0.03, 0.72), cream, x, 0.755, 0.95);
    for (const x of [-0.82, 0.82]) add(box(0.08, 0.1, 1.0), dark, x, 0.26, 0);
    for (const x of [-0.55, 0.55]) add(box(0.08, 0.36, 0.1), dark, x, 0.98, -1.22);
    add(box(1.7, 0.08, 0.36), body, 0, 1.18, -1.26);
    for (const x of [-0.85, 0.85]) add(box(0.06, 0.22, 0.4), cream, x, 1.18, -1.26);
  },
  nohara(add, { body, dark, cream }) {
    for (const x of [-0.66, 0.66]) add(pole(0.05, 0.72), dark, x, 1.05, -1.02);
    add(pole(0.05, 1.32), dark, 0, 1.41, -1.02).rotation.z = Math.PI / 2;
    for (const x of [-0.82, 0.82]) for (const z of [-0.82, 0.82]) add(box(0.3, 0.08, 0.78), body, x, 0.75, z);
    for (const x of [-0.45, 0.45]) add(box(0.08, 0.36, 0.08), dark, x, 0.48, 1.43);
    add(box(1.1, 0.08, 0.08), dark, 0, 0.66, 1.43);
    add(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 16), dark, 0, 0.66, -1.46).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 6), cream, 0, 0.66, -1.46).rotation.x = Math.PI / 2;
  },
};

/**
 * @param {Function} add
 * @param {{ type?: string, flag?: string, rack?: string, sticker?: string }} style
 * @param {any} materials
 */
export function dressCar(add, { type, flag, rack, sticker }, materials) {
  TYPE_PARTS[type]?.(add, materials);
  const { dark, cream } = materials;
  if (flag) {
    add(pole(0.025, 1.3), dark, -0.72, 1.4, -1.24);
    const cloth = toon({ color: "#ff7f6e", side: THREE.DoubleSide });
    add(flatShape([[0, 0.17], [0, -0.17], [0.55, 0]]), cloth, -0.72, 1.86, -1.24)// 運転中は後ろから見るので、布は真後ろへ向けず、斜めに開く
    .rotation.y = Math.PI / 2 + 0.6;
    add(ball(0.06), cream, -0.72, 2.08, -1.24);
  }
  if (rack) {
    // 種類の部品（旗の根元、荷物、翼、予備の車輪）と重ならない、後ろの外側に張り出す
    add(box(1.3, 0.07, 0.34), dark, 0, 0.9, -1.53);
    for (const x of [-0.6, 0.6]) add(box(0.06, 0.3, 0.06), dark, x, 0.75, -1.38);
    add(box(0.7, 0.28, 0.28), toon("#b9805a"), -0.12, 1.07, -1.53);
    add(box(0.08, 0.3, 0.3), cream, -0.12, 1.07, -1.53);
  }
  if (sticker) {
    const color = toon(sticker === "star" ? "#fff4a8" : "#ffffff");
    for (const side of [-1, 1]) {
      const mark = add(sticker === "star" ? star() : flower(), color, side * 0.818, 0.45, 0);
      mark.rotation.y = side * Math.PI / 2;
      mark.castShadow = false;
      if (sticker === "flower") add(ball(0.06), toon("#ffc94a"), side * 0.82, 0.45, 0).scale.x = 0.3;
    }
  }
}
