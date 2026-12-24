// 地面に敷く物と、草花。
import * as THREE from "three";
import { halfOf, PASSAGE_ROAD_HALF, ROAD_WIDTH, roadHalfOf } from "../layout.ts";
import { keepStill } from "../scattered.js";
import { Sculpture, toon } from "../style.js";
import { water } from "../water-surface.js";
import { bead } from "./shapes.js";

// 人と車が通るので、草地ほどは積もらない
const SNOW_ON_ROAD = 0.5;

/** snow は、雪の日に積もる深さ（0〜1）。水面と水辺は 0 にする。 */
export function flat(geometry, color, y, scene, snow = 1) {
  const mesh = new THREE.Mesh(geometry, toon(color));
  mesh.position.y = y;
  mesh.receiveShadow = true;
  mesh.userData.ground = true;
  mesh.userData.snow = snow;
  scene.add(mesh);
}

/** 点の列に沿った帯。手で描いたように見せるため、幅をわずかに揺らす。half は点ごとに変えられる。 */
export function ribbon(points, half, wobble) {
  const positions = [];
  const indices = [];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const left = { x: (b.z - a.z) / length, z: -(b.x - a.x) / length };
    for (const side of [1, -1]) {
      const w = (typeof half === "function" ? half(p) : half) + wobble * (Math.sin(i * 0.9 + side) + Math.sin(i * 0.37 * side + p.x)) * 0.5;
      positions.push(p.x + left.x * w * side, 0, p.z + left.z * w * side);
    }
    if (i) indices.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function puddle({ x, z, rx, rz }, wobble = 0.06, seed = 0) {
  const shape = new THREE.Shape(Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    const k = 1 + wobble * (Math.sin(a * 3 + seed) + 0.6 * Math.sin(a * 5 + seed * 2));
    return new THREE.Vector2(Math.cos(a) * rx * k, Math.sin(a) * rz * k);
  }));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(x, 0, z);
}

/** 地面の色むら。reach は中心からの届く距離。 */
export function patches(colors, scene, reach = 27) {
  for (let i = 0; i < 34; i++) {
    const a = i * 2.39996;
    const r = reach * Math.sqrt((i + 0.5) / 34);
    const size = 1.6 + (i % 5) * 0.5;
    const spot = { x: Math.cos(a) * r, z: Math.sin(a) * r, rx: size * 1.4, rz: size };
    flat(puddle(spot, 0.1, i), colors[i % 3 ? 0 : 1], 0.003 + (i % 3) * 0.0015, scene);
  }
}

/** 散歩道、駐車場所、道。 */
export function paths(area, colors, scene) {
  for (const { points } of area.circuits) flat(ribbon(points, 0.36, 0.06), colors.trail, 0.008, scene, 0.7);
  area.parking.forEach(({ x, z }, i) => flat(puddle({ x, z, rx: 2.1, rz: 2.1 }, 0.05, i), colors.parking, 0.01, scene, SNOW_ON_ROAD));

  // 縁をすべて敷いてから道を重ねるので、分かれ目に縁の線が残らない
  // 雪が積もっても道と草地を見分けられるよう、縁の線を残す
  for (const [extra, color, y, snow] of [[0.17, colors.edge, 0.014, 0.25], [0, colors.road, 0.02, SNOW_ON_ROAD]]) {
    const half = ROAD_WIDTH / 2 + extra;
    for (const road of area.roads) flat(ribbon(road.points, roadHalfOf(road) + extra, 0.12), color, y, scene, snow);
    // 通路は、草原ではない側のエリアが敷く。広い道は、このエリアの端で町の道の幅に戻し、中の置物にかからないようにする
    const widening = (p) => Math.max(0, Math.min(1, (Math.max(Math.abs(p.x), Math.abs(p.z)) - halfOf(area)) / 6));
    for (const points of area.side ? area.passages.slice(0, 1) : []) {
      flat(ribbon(points, (p) => half + (PASSAGE_ROAD_HALF - ROAD_WIDTH / 2) * widening(p), 0.12), color, y, scene, snow);
    }
    for (const [id, { x, z }] of Object.entries(area.nodes)) {
      const widest = Math.max(ROAD_WIDTH / 2, ...area.roads.filter(({ from, to }) => from === id || to === id).map(roadHalfOf));
      flat(new THREE.CircleGeometry(widest + extra + 0.25, 32).rotateX(-Math.PI / 2).translate(x, 0, z), color, y, scene, snow);
    }
  }
}

export function pondWater(pond, scene) {
  flat(puddle({ ...pond, rx: pond.rx + 0.3, rz: pond.rz + 0.3 }), "#7fa6a0", 0.012, scene, 0);
  water(puddle(pond), "#9fd8e6", 0.018, scene);
  flat(puddle({ x: pond.x - 0.6, z: pond.z - 0.4, rx: 2.2, rz: 1.2 }, 0.1, 2), "#c2ebf1", 0.022, scene, 0);
  const lily = new THREE.CircleGeometry(0.34, 20, 0.3, Math.PI * 2 - 0.6).rotateX(-Math.PI / 2);
  [[-1.9, 1.1], [1.6, -1.2], [2.3, 0.7], [-0.4, 1.6]].forEach(([x, z]) =>
    flat(lily.clone().translate(pond.x + x, 0, pond.z + z), "#8fbf7a", 0.03, scene, 0));
}

/**
 * 草と小さな花。数が多いので、まとめて1回で描く。grows は、そこに生えるか。
 * @param {any} area
 * @param {THREE.Object3D} scene
 * @param {(p: { x: number, z: number }) => boolean} [grows]
 * @param {{ reach?: number, tufts?: number, daisies?: number }} [amount] reach は中心からの届く距離
 */
export function growGrass(area, scene, grows = () => true, { reach = 33, tufts = 900, daisies = 260 } = {}) {
  const blade = (x, lean) => [x - 0.018, 0, 0, x + 0.018, 0, 0, x + lean, 0.17, 0];
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute("position", new THREE.Float32BufferAttribute([...blade(-0.05, -0.05), ...blade(0, 0.01), ...blade(0.05, 0.06)], 3));

  const daisy = new Sculpture();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    daisy.add(bead, "#ffffff", [Math.cos(a) * 0.06, 0.03, Math.sin(a) * 0.06], { scale: [0.045, 0.015, 0.045] });
  }
  daisy.add(bead, "#ffd24d", [0, 0.045, 0], { scale: [0.035, 0.02, 0.035] });

  const spread = (geometry, material, count, offset, sizes) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    const pose = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; placed < count && i < count * 4; i++) {
      const a = i * 2.39996 + offset;
      const r = reach * Math.sqrt((i + 1) / (count * 1.6));
      const p = { x: Math.cos(a) * r, z: Math.sin(a) * r };
      const onPond = area.ponds.some(({ x, z, rx, rz }) => Math.hypot((p.x - x) / (rx + 0.5), (p.z - z) / (rz + 0.5)) < 1);
      if (!grows(p) || onPond || area.roadGap(p) < 0.3) continue;
      pose.position.set(p.x, 0.01, p.z);
      pose.rotation.y = i * 1.7;
      pose.scale.setScalar(sizes[i % sizes.length]);
      pose.updateMatrix();
      mesh.setMatrixAt(placed++, pose.matrix);
    }
    mesh.count = placed;
    // 花は雪に埋もれる（props/weather.js）
    mesh.userData.flowers = material.vertexColors;
    mesh.frustumCulled = false;
    scene.add(keepStill(mesh));
  };
  spread(tuft, new THREE.MeshBasicMaterial({ color: "#7d9f5c", side: THREE.DoubleSide }), tufts, 0, [0.8, 1.1, 1.4]);
  spread(daisy.geometry(), toon({ vertexColors: true }), daisies, 1.1, [1, 1.3, 1.6]);
}
