// 夜だけ光る物。光源を増やすと全部の素材の描画が重くなるので、光る色と加算の重ねで表す。
// どれも昼は描かない。
import * as THREE from "three";
import { LIGHT_TONES } from "./car-parts.js";

/** 車の後ろの灯りの、夜の色。 */
export const TAIL_LIGHT = "#ff5a50";

const lamps = new Set();
const color = new THREE.Color();
/** 塗り終えた明るさと、そのときの灯りの数。町は後から建つので、数も見る。 */
const painted = { amount: NaN, count: 0 };

function lamp(night, day, options) {
  const material = new THREE.MeshBasicMaterial(options);
  material.userData.glow = true;
  // 同じ色に移り変わる灯りを、まとめて描く側が見分ける
  material.userData.tones = `${night} ${day}`;
  material.visible = false;
  lamps.add({ material, night: new THREE.Color(night), day: new THREE.Color(day) });
  return material;
}

/** 夜の深さ（0〜1）に合わせて、灯りをともす。 */
export function setLamps(amount) {
  if (painted.amount === amount && painted.count === lamps.size) return;
  Object.assign(painted, { amount, count: lamps.size });
  for (const { material, night, day } of lamps) {
    material.visible = amount > 0.02;
    material.color.copy(day).lerp(color.copy(night), amount);
  }
}

// 半透明化（camera.js の fadeOccluders）は素材を書き換えるので、隠れる物に付ける灯りは素材を分ける
/** 窓のように、昼の色から灯りの色へ変わる面。 */
export const litPane = (geometry, night = "#ffd57a", day = "#a9dcec") =>
  new THREE.Mesh(geometry, lamp(night, day));

/** 灯りの色を頂点に持つ形のための素材。色の違う灯りを、まとめて描く。 */
export const paintedLamp = () => lamp("#ffffff", "#ffffff", { vertexColors: true });

/** 地面や壁にこぼれる、まるい明かり。縁へ向かって消える。 */
export function glowDisc(rx, rz, tone = "#6b5224") {
  const geometry = new THREE.CircleGeometry(1, 24);
  const { count } = geometry.attributes.position;
  const fade = new Float32Array(count * 3);
  fade.fill(1, 0, 3);
  geometry.setAttribute("color", new THREE.BufferAttribute(fade, 3));
  geometry.rotateX(-Math.PI / 2).scale(rx, 1, rz);
  return new THREE.Mesh(geometry, lamp(tone, "#000000", {
    // 加算の面に霧を掛けると、遠くで霧の色が足されて円が浮く
    fog: false, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }));
}

/** 前照灯の色。色ごとの素材は、初めて車を作るときにまとめて用意する。後から足すと、次に昼夜が進むまで光らない。 */
const lensOf = (night, day, pool) => ({ lens: lamp(night, day), pool: glowDisc(1.15, 2.1, pool) });

function prepare() {
  lights ??= {
    tail: lamp(TAIL_LIGHT, "#e0474c"),
    lensShape: new THREE.SphereGeometry(0.135, 12, 8),
    tailShape: new THREE.SphereGeometry(0.1, 10, 6),
    tones: Object.fromEntries(Object.entries(LIGHT_TONES).map(([id, { night, lens, pool }]) => [id, lensOf(night, lens, pool)])),
  };
  return lights;
}
let lights;

/** 車の前後の灯り。car.object の子にする。 */
export function createHeadlights() {
  const { tail: tailMaterial, lensShape, tailShape, tones: { usual } } = prepare();
  const group = new THREE.Group();
  group.name = "headlights";
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(lensShape, usual.lens);
    lens.position.set(side * 0.52, 0.55, 1.3);
    lens.userData.lens = true;
    const tail = new THREE.Mesh(tailShape, tailMaterial);
    tail.position.set(side * 0.58, 0.55, -1.31);
    // 傷んだ車は片方が消える
    if (side > 0) lens.name = "headlight";
    group.add(lens, tail);
  }
  const pool = usual.pool.clone();
  pool.name = "pool";
  pool.position.set(0, 0.06, 3.3);
  group.add(pool);
  return group;
}

/** 車に付けた前後の灯りの、前照灯と地面の明かりの色を替える。tone は LIGHT_TONES の名前。 */
export function setHeadlightTone(car, tone) {
  const headlights = car.getObjectByName("headlights");
  if (!headlights) return;
  const { lens, pool } = prepare().tones[tone];
  for (const part of headlights.children) if (part.userData.lens) part.material = lens;
  headlights.getObjectByName("pool").material = pool.material;
}
