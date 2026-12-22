// 遠くに見える森、丘、山、雲。
import * as THREE from "three";
import { distanceToLine } from "../layout.js";
import { place, Sculpture } from "../style.js";
import { ball, DARK_WOOD, rod } from "./shapes.js";

// 通路の両脇の茂みから、森までの間
const CLEARING = 9.5;

/** エリアのすぐ外を囲む森。通路のところは空ける。grows は、そこに木が生えるか（エリアの座標）。 */
export function forest(area, scene, grows = () => true) {
  const woods = new Sculpture();
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const r = 37 + ((i * 17) % 11);
    const h = 3.6 + ((i * 7) % 5) * 0.6;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (!grows({ x, z }) || area.passages.some((line) => distanceToLine({ x, z }, line) < CLEARING)) continue;
    const color = i % 2 ? "#7fa68a" : "#8bb092";
    for (const [k, y] of [[1, 0.36], [0.76, 0.6], [0.5, 0.84]]) {
      woods.add(new THREE.ConeGeometry(h * 0.27 * k, h * 0.42, 8), color, [x, h * y, z]);
    }
    woods.add(rod(0.16, 0.2, h * 0.2, 6), DARK_WOOD, [x, h * 0.08, z]);
  }
  const trees = place(woods.geometry(), scene, { ink: "#56735f" });
  trees.castShadow = false;
}

/** エリアのない斜めの方角と、いちばん外側に置く丘。 */
export function createHills(scene) {
  const hills = new Sculpture();
  const spots = [
    ...[[1, -1], [-1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * 64, z * 64]),
    [100, -70], [-100, -70], [70, -112], [-70, -112], [0, -134], [30, -138], [-32, -136],
    [136, -20], [138, 16], [-136, -20], [-138, 16],
  ];
  spots.forEach(([x, z], i) => hills.add(new THREE.SphereGeometry(1, 20, 10), i % 2 ? "#c3dba0" : "#b6d29a",
    [x, -2, z], { scale: [21, 9 + (i % 3) * 2.5, 15], rotate: [0, Math.atan2(x, z), 0] }));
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
  scene.add(sky);
  return sky;
}
