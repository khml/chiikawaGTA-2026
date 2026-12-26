// そり小屋、返却所、コースの旗、そり。町の座標で置く。
// 頂上からの夜は描く三角形に余裕がないので、旗はまとめて描き、遠くにいる間はまとめて隠せるようにする。
import * as THREE from "three";
import { box, CREAM, DARK_WOOD, rod, WOOD } from "../../props/shapes.js";
import { place, Sculpture, signTexture, toon } from "../../style.js";
import { groundAt } from "../../terrain.ts";
import { COURSES, HUT } from "./sled.ts";
import { RESERVED } from "./reserved.ts";

const FLAG_COLORS = { easy: "#6fc36a", fast: "#f2884b" };
const FLAG_GAP = 4.5;
const SPRAY = 10;

/** 前は +Z。底が y=0。 */
function sledShape() {
  const s = new Sculpture();
  for (const x of [-0.27, 0.27]) {
    s.add(new THREE.BoxGeometry(0.07, 0.06, 1.05), DARK_WOOD, [x, 0.03, 0]);
    s.add(new THREE.BoxGeometry(0.07, 0.06, 0.24), DARK_WOOD, [x, 0.1, 0.6], { rotate: [-0.75, 0, 0] });
    for (const z of [-0.32, 0.32]) s.add(new THREE.BoxGeometry(0.05, 0.08, 0.07), DARK_WOOD, [x, 0.09, z]);
  }
  s.add(new THREE.BoxGeometry(0.66, 0.06, 0.82), "#e2604f", [0, 0.16, -0.05]);
  s.add(rod(0.025, 0.025, 0.62, 5), WOOD, [0, 0.2, 0.6], { rotate: [0, 0, Math.PI / 2] });
  return s.geometry();
}

function hutShape() {
  const s = new Sculpture();
  s.add(box(1.4, 1.05, 1.1), "#d9a877", [0, 0.53, 0]);
  s.add(new THREE.ConeGeometry(1.2, 0.7, 4), "#c8605a", [0, 1.4, 0], { rotate: [0, Math.PI / 4, 0] });
  s.add(new THREE.BoxGeometry(0.46, 0.66, 0.04), DARK_WOOD, [-0.3, 0.33, 0.56]);
  s.add(new THREE.BoxGeometry(0.42, 0.34, 0.04), "#bfe4ef", [0.34, 0.62, 0.56]);
  s.add(new THREE.BoxGeometry(1.3, 0.09, 0.3), WOOD, [0.02, 0.4, 0.7]);
  return s.geometry();
}

function rackShape() {
  const s = new Sculpture();
  for (const x of [-0.6, 0.6]) s.add(rod(0.05, 0.06, 0.9, 6), DARK_WOOD, [x, 0.45, 0]);
  s.add(new THREE.BoxGeometry(1.3, 0.08, 0.08), WOOD, [0, 0.55, 0]);
  s.add(new THREE.BoxGeometry(1.2, 0.34, 0.06), CREAM, [0, 1.02, 0]);
  return s.geometry();
}

function sign(mesh, text, y, z) {
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.28), new THREE.MeshBasicMaterial({ map: signTexture(text) }));
  face.position.set(0, y, z);
  mesh.add(face);
}

/** コースの両わきの旗。当たらない飾りにして、通れる道を狭めない。 */
function flags(parent, center) {
  const spots = Object.entries(COURSES).flatMap(([id, { points }]) => points.slice(1).flatMap((b, i) => {
    const a = points[i];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.ceil(length / FLAG_GAP);
    const side = { x: ((b.z - a.z) / length) * RESERVED.sledCourses.halfWidth, z: (-(b.x - a.x) / length) * RESERVED.sledCourses.halfWidth };
    return Array.from({ length: count }, (_, k) => {
      const t = (k + 1) / count;
      const turn = k % 2 ? 1 : -1;
      return { x: center.x + a.x + (b.x - a.x) * t + side.x * turn, z: center.z + a.z + (b.z - a.z) * t + side.z * turn, color: FLAG_COLORS[id] };
    });
  }));
  const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 4, 1, true).translate(0, 0.35, 0), toon(DARK_WOOD), spots.length);
  const cloth = new THREE.InstancedMesh(new THREE.ConeGeometry(0.11, 0.3, 3, 1, true).rotateZ(-Math.PI / 2).translate(0.15, 0.6, 0), toon("#ffffff"), spots.length);
  const pose = new THREE.Object3D();
  spots.forEach(({ x, z, color }, i) => {
    pose.position.set(x, groundAt(x, z), z);
    pose.updateMatrix();
    pole.setMatrixAt(i, pose.matrix);
    cloth.setMatrixAt(i, pose.matrix);
    cloth.setColorAt(i, new THREE.Color(color));
  });
  // 既定では原点の1本分の大きさで画面の外と判断され、まとめて消える
  pole.computeBoundingSphere();
  cloth.computeBoundingSphere();
  parent.add(pole, cloth);
}

export function createSledView(scene, center) {
  const world = ({ x, z }) => ({ x: center.x + x, z: center.z + z });
  const grounded = (p) => ({ ...p, y: groundAt(p.x, p.z) });
  const still = new THREE.Group();
  scene.add(still);
  const sled = sledShape();

  function buildStill() {
    const hut = place(hutShape(), still, grounded(world(HUT)));
    sign(hut, "そり小屋", 0.95, 0.6);
    place(sled, still, { ...grounded(world({ x: HUT.x + 1.15, z: HUT.z + 0.2 })), turn: 0.3 });
    const rack = place(rackShape(), still, grounded(world({ x: RESERVED.sledReturn.x, z: RESERVED.sledReturn.z + 1.3 })));
    rack.rotation.y = Math.PI;
    sign(rack, "そり返却所", 1.02, 0.04);
    flags(still, center);
  }

  const ride = place(sled, scene);
  ride.rotation.order = "YXZ";
  ride.visible = false;

  const spray = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.07), toon("#ffffff"), SPRAY);
  spray.visible = false;
  spray.frustumCulled = false;
  scene.add(spray);
  const pose = new THREE.Object3D();

  return {
    still,
    /** 動かない物を作る。起動を延ばさないよう、山の景色ができるまで呼ばない。 */
    buildStill,
    ride,
    /** 速いそりの後ろに、雪か草のかけらを散らす。 */
    spray(on, at, heading, time, color) {
      spray.visible = on;
      if (!on) return;
      const { x, y, z } = at;
      spray.material.color.set(color);
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      for (let i = 0; i < SPRAY; i++) {
        const age = (time * 2.5 + i / SPRAY) % 1;
        const side = (i % 2 ? 1 : -1) * (0.3 + age * 0.3);
        const back = 0.5 + age * 0.9;
        pose.position.set(x - sin * back + cos * side, y + Math.sin(age * Math.PI) * 0.3, z - cos * back - sin * side);
        pose.rotation.set(age * 6, i, 0);
        pose.scale.setScalar(1 - age * 0.7);
        pose.updateMatrix();
        spray.setMatrixAt(i, pose.matrix);
      }
      spray.instanceMatrix.needsUpdate = true;
    },
  };
}
