// 広げた所の通り（遊歩道、明かりの柱、休む所）の見た目。座標はエリアの中心から。
import * as THREE from "three";
import { glowDisc, litPane } from "../../props/night.js";
import { flat } from "../../props/ground.js";
import { ball, box, CREAM, DARK_WOOD, rod, WOOD } from "../../props/shapes.js";
import { place, Sculpture } from "../../style.js";
import { LAMPS, PROMENADE, RESTS } from "./park.ts";

const LAMP_Y = 2.7;
const HALF_WIDTH = 1.1;

function trail() {
  const corners = [];
  const { points } = PROMENADE;
  const sides = points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const [dx, dz] = [((b.z - a.z) / length) * HALF_WIDTH, (-(b.x - a.x) / length) * HALF_WIDTH];
    return [[p.x + dx, 0, p.z + dz], [p.x - dx, 0, p.z - dz]];
  });
  for (let i = 1; i < sides.length; i++) {
    const [[a, b], [c, d]] = [sides[i - 1], sides[i]];
    corners.push(...a, ...b, ...c, ...b, ...d, ...c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function postShape() {
  const s = new Sculpture();
  s.add(rod(0.07, 0.11, LAMP_Y, 8), DARK_WOOD, [0, LAMP_Y / 2, 0]);
  s.add(ball, "#cfe6ee", [0, LAMP_Y + 0.08, 0], { scale: [0.19, 0.19, 0.19] });
  s.add(rod(0.26, 0.2, 0.1, 10), CREAM, [0, LAMP_Y + 0.28, 0]);
  s.add(ball, "#f48fb1", [0, LAMP_Y + 0.4, 0], { scale: [0.1, 0.1, 0.1] });
  return s.geometry();
}

function benchShape() {
  const s = new Sculpture();
  s.add(box(1.5, 0.12, 0.55, 0.04), WOOD, [0, 0.46, 0]);
  s.add(box(1.5, 0.4, 0.1, 0.04), WOOD, [0, 0.85, -0.28]);
  for (const x of [-0.62, 0.62]) s.add(box(0.12, 0.8, 0.45, 0.03), DARK_WOOD, [x, 0.4, -0.08]);
  return s.geometry();
}

/** 灯りのガラスに、少し大きい光る面を重ねる。何本あっても1回で描く。 */
function lampGlows() {
  const s = new Sculpture();
  const glass = new THREE.IcosahedronGeometry(0.21, 1);
  for (const { x, z } of LAMPS) s.add(glass, "#ffffff", [x, LAMP_Y + 0.08, z]);
  const mesh = litPane(s.geometry(), "#ffe2a0", "#cfe6ee");
  // 視線をさえぎる物に数えると、昼の半透明化の起き方が変わる
  mesh.raycast = () => {};
  return mesh;
}

/** 地面の明かりは、何本あっても1回で描く。 */
function lampPools() {
  const disc = glowDisc(2.6, 2.6, "#5a4018");
  const pools = new THREE.InstancedMesh(disc.geometry, disc.material, LAMPS.length);
  const at = new THREE.Matrix4();
  LAMPS.forEach(({ x, z }, i) => pools.setMatrixAt(i, at.makeTranslation(x, 0.05, z)));
  pools.raycast = () => {};
  return pools;
}

/** 壊れない置き物を返す。 */
export function buildPark(scene) {
  flat(trail(), "#f6dfc4", 0.009, scene);
  const [post, bench] = [postShape(), benchShape()];
  const meshes = [
    ...LAMPS.map(({ x, z }) => place(post, scene, { x, z })),
    ...RESTS.map(({ x, z, face }) => place(bench, scene, { x, z, turn: face })),
  ];
  scene.add(lampGlows(), lampPools());
  return meshes;
}
