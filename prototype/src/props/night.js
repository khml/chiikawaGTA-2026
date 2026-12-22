// 夜だけ光る物。光源を増やすと全部の素材の描画が重くなるので、光る色と加算の重ねで表す。
// どれも昼は描かない。
import * as THREE from "three";

const lamps = new Set();
const color = new THREE.Color();

function lamp(night, day, options) {
  const material = new THREE.MeshBasicMaterial(options);
  material.userData.glow = true;
  material.visible = false;
  lamps.add({ material, night: new THREE.Color(night), day: new THREE.Color(day) });
  return material;
}

/** 夜の深さ（0〜1）に合わせて、灯りをともす。 */
export function setLamps(amount) {
  for (const { material, night, day } of lamps) {
    material.visible = amount > 0.02;
    material.color.copy(day).lerp(color.copy(night), amount);
  }
}

// 半透明化（camera.js の fadeOccluders）は素材を書き換えるので、隠れる物に付ける灯りは素材を分ける
/** 窓のように、昼の色から灯りの色へ変わる面。 */
export const litPane = (geometry, night = "#ffd57a", day = "#a9dcec") =>
  new THREE.Mesh(geometry, lamp(night, day));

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

/** 車の前後の灯り。car.object の子にする。 */
export function createHeadlights() {
  lights ??= {
    lens: lamp("#fff6c8", "#fffbe0"),
    tail: lamp("#ff5a50", "#e0474c"),
    lensShape: new THREE.SphereGeometry(0.135, 12, 8),
    tailShape: new THREE.SphereGeometry(0.1, 10, 6),
    pool: glowDisc(1.15, 2.1, "#4c4020"),
  };
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(lights.lensShape, lights.lens);
    lens.position.set(side * 0.52, 0.55, 1.3);
    const tail = new THREE.Mesh(lights.tailShape, lights.tail);
    tail.position.set(side * 0.58, 0.55, -1.31);
    // 傷んだ車は片方が消える
    if (side > 0) lens.name = "headlight";
    group.add(lens, tail);
  }
  const pool = lights.pool.clone();
  pool.position.set(0, 0.06, 3.3);
  group.add(pool);
  return group;
}
let lights;
