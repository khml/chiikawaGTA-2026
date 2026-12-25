// 遠くに見える森、丘、山、雲。
import * as THREE from "three";
import { distanceToLine, HALF_SIZE, halfOf, TOWN_HALF } from "../layout.ts";
import { glints } from "../materials.js";
import { gapToRiver, riverFlows } from "../river.ts";
import { place, Sculpture } from "../style.js";
import { ball, DARK_WOOD, rod } from "./shapes.js";

// 通路の両脇の茂みから、森までの間
const CLEARING = 9.5;
// 川岸の桟橋と、舟から見る景色をふさがない間
const RIVERSIDE = 4;

/**
 * エリアを囲む輪の形を、方角ごとに分けて置く。1つの形だと、背中側の分まで、いつも全部を描くことになる。
 * at は、その座標の物を足す形を返す。
 */
export function ring() {
  const quarters = Array.from({ length: 4 }, () => new Sculpture());
  return {
    at: (/** @type {number} */ x, /** @type {number} */ z) => quarters[(x < 0 ? 1 : 0) + (z < 0 ? 2 : 0)],
    /** @param {THREE.Object3D} scene @param {string} ink */
    settle(scene, ink) {
      for (const quarter of quarters) if (quarter.parts.length) place(quarter.geometry(), scene, { ink }).castShadow = false;
    },
  };
}

/**
 * エリアのすぐ外を囲む森。通路のところは空ける。grows は、そこに木が生えるか（エリアの座標）。
 * @param {any} area
 * @param {THREE.Object3D} scene
 * @param {(p: { x: number, z: number }) => boolean} [grows]
 */
export function forest(area, scene, grows = () => true) {
  const trees = ring();
  const half = halfOf(area);
  // 広いエリアでは、囲いの角にかからない所まで輪を広げ、木の間が空かないよう本数も増やす
  const grow = (half - HALF_SIZE) * 1.2;
  const count = Math.round((90 * half) / HALF_SIZE);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = 37 + grow + ((i * 17) % 11);
    const h = 3.6 + ((i * 7) % 5) * 0.6;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (!grows({ x, z }) || area.toRiver?.({ x, z }) < RIVERSIDE || area.passages.some((line) => distanceToLine({ x, z }, line) < CLEARING)) continue;
    const color = i % 2 ? "#7fa68a" : "#8bb092";
    const woods = trees.at(x, z);
    for (const [k, y] of [[1, 0.36], [0.76, 0.6], [0.5, 0.84]]) {
      woods.add(new THREE.ConeGeometry(h * 0.27 * k, h * 0.42, 8), color, [x, h * y, z]);
    }
    woods.add(rod(0.16, 0.2, h * 0.2, 6), DARK_WOOD, [x, h * 0.08, z]);
  }
  trees.settle(scene, "#56735f");
}

// 丘のいちばん長い半径
const HILL_REACH = 21;

/** エリアのない斜めの方角と、いちばん外側に置く丘。areas に重なる丘は置かない。 */
export function createHills(scene, areas = []) {
  const hills = new Sculpture();
  const spots = [
    ...[[1, -1], [-1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * 64, z * 64]),
    [100, -70], [-100, -70], [70, -112], [-70, -112], [0, -134], [30, -138], [-32, -136],
    [136, -20], [138, 16], [-136, -20], [-138, 16],
  ];
  // 草原を広げると隣のエリアが外へずれるので、丘も同じだけ外へ出す
  const shift = (v) => v + Math.sign(v) * (TOWN_HALF - HALF_SIZE);
  const inArea = (x, z) => areas.some(({ center, half }) => Math.hypot(
    Math.max(0, Math.abs(x - center.x) - half), Math.max(0, Math.abs(z - center.z) - half)) < 16);
  spots.forEach(([x, z], i) => {
    if (inArea(shift(x), shift(z)) || (riverFlows(areas) && gapToRiver({ x: shift(x), z: shift(z) }) < HILL_REACH + RIVERSIDE)) return;
    hills.add(new THREE.SphereGeometry(1, 20, 10), i % 2 ? "#c3dba0" : "#b6d29a",
      [shift(x), -2, shift(z)], { scale: [HILL_REACH, 9 + (i % 3) * 2.5, 15], rotate: [0, Math.atan2(x, z), 0] });
  });
  place(hills.geometry(), scene, { ink: "#94b27c" }).castShadow = false;
}

/** 山と雲。どこまで行っても近づかないよう、見ている場所について動かす。 */
export function createSky(scene) {
  const far = new Sculpture();
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + 0.44;
    // 南は海なので、山を置かない
    if (Math.sin(a) > 0.5) continue;
    far.add(new THREE.ConeGeometry(17 + (i % 3) * 5, 24 + (i % 4) * 5, 7), i % 2 ? "#bcd2e8" : "#c9dcee",
      [Math.cos(a) * 118, 9, Math.sin(a) * 118]);
  }
  const clouds = new Sculpture();
  for (let i = 0; i < 12; i++) {
    const a = i * 0.55 + (i % 3) * 0.1;
    const [x, y, z] = [Math.cos(a) * 105, 36 + (i % 4) * 8, Math.sin(a) * 105];
    for (let k = -2; k <= 2; k++) {
      const size = 5.5 - Math.abs(k) * 1.2;
      clouds.add(ball, "#ffffff", [x - Math.sin(a) * k * 5, y + (k % 2 ? 0 : 1.2), z + Math.cos(a) * k * 5], { scale: [size, size * 0.72, size] });
    }
  }
  const sky = new THREE.Group();
  for (const sculpture of [far, clouds]) {
    // 近くのエリアより手前に来る距離に置いてあるので、奥行きを無視して最初に描く
    const mesh = new THREE.Mesh(sculpture.geometry(), new THREE.MeshBasicMaterial({
      vertexColors: true, fog: false, depthTest: false, depthWrite: false,
    }));
    mesh.renderOrder = -1;
    sky.add(mesh);
  }
  const distant = /** @type {THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]} */ ([...sky.children]);
  const { stars, moon, update } = createNightSky();
  sky.add(stars, moon);
  sky.userData.night = (amount) => {
    // 町と同じだけ暗くしても、山と雲は夜空より目立つ
    distant.forEach((mesh) => mesh.material.color.setScalar(1 - 0.5 * amount));
    update(amount);
  };
  scene.add(sky);
  return sky;
}

/** 星と月。加算で重ねるので、黒へ近づけるほど消える。 */
function createNightSky() {
  const positions = [];
  for (let i = 0; i < 420; i++) {
    const a = i * 2.39996;
    // 方角は黄金角なので、高さに黄金比を使うと星が1本の渦に並ぶ
    const height = 0.04 + ((i * Math.SQRT2) % 1) * 0.9;
    const around = Math.sqrt(1 - height * height);
    positions.push(Math.cos(a) * around * 160, height * 160, Math.sin(a) * around * 160);
  }
  // 透明扱いにすると町より後に描かれ、建物の手前に星が出る
  const options = { fog: false, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending };
  const stars = glints(new Float32Array(positions), { ...options, size: 2, sizeAttenuation: false }).sprite;
  stars.renderOrder = -2;

  const disc = (radius, color, offset) => {
    const material = new THREE.MeshBasicMaterial({ ...options, color });
    material.userData.glow = true;
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 32), material);
    mesh.position.z = offset;
    return mesh;
  };
  const halo = disc(10, "#2b3a66", 0);
  const { count } = halo.geometry.attributes.position;
  // 中心だけ色を持たせ、縁へ向かって空に溶かす
  const fade = new Float32Array(count * 3);
  fade.fill(1, 0, 3);
  halo.geometry.setAttribute("color", new THREE.BufferAttribute(fade, 3));
  halo.material.vertexColors = true;
  const parts = [halo, disc(4.6, "#fff0b8", 0.1)];
  const moon = new THREE.Group();
  moon.add(...parts);
  // 山にかくれないよう、山より後に描く
  parts.forEach((mesh) => (mesh.renderOrder = -0.5));
  // 始めの視点（北西向き）で、少し見上げると入る場所
  moon.position.set(-70, 36, -128);
  moon.lookAt(0, 0, 0);
  const colors = parts.map((mesh) => mesh.material.color.clone());

  const update = (amount) => {
    const shine = Math.max(0, amount * 2 - 1);
    stars.visible = moon.visible = shine > 0;
    stars.material.color.setScalar(shine * 0.85);
    parts.forEach((mesh, i) => mesh.material.color.copy(colors[i]).multiplyScalar(shine));
  };
  update(0);
  return { stars, moon, update };
}
