// 町の住人の話で、町に置く小さな物。大きな森は描く量に余裕がないので、部品を少なくする。
import * as THREE from "three";
import { place, Sculpture } from "../style.js";
import { bead, box, rod } from "./shapes.js";

const INK_FREE = { ink: null };

const SHAPES = {
  bell(s) {
    s.add(rod(0.035, 0.035, 0.9, 5), "#8a6242", [0, 0.45, 0]);
    s.add(box(0.26, 0.05, 0.05, 0.02), "#8a6242", [0.09, 0.9, 0]);
    s.add(rod(0.03, 0.11, 0.17, 8), "#ffcf3f", [0.18, 0.76, 0]);
    s.add(bead, "#c9922e", [0.18, 0.66, 0], { scale: [0.04, 0.04, 0.04] });
  },
  paper(s) {
    s.add(box(0.34, 0.02, 0.26, 0.008), "#fffaf0", [0, 0.3, 0], { rotate: [0.5, 0.4, 0.2] });
    s.add(box(0.2, 0.025, 0.02, 0.008), "#8a6242", [0, 0.315, 0], { rotate: [0.5, 0.4, 0.2] });
  },
  shell(s) {
    s.add(bead, "#f8b7c4", [0, 0.14, 0], { scale: [0.18, 0.12, 0.16] });
    s.add(bead, "#fff0e0", [0, 0.09, 0.13], { scale: [0.09, 0.05, 0.06] });
  },
  note(s) {
    s.add(rod(0.025, 0.025, 0.7, 5), "#8a6242", [0, 0.35, 0]);
    s.add(box(0.36, 0.26, 0.04, 0.015), "#fbf0cf", [0, 0.78, 0]);
  },
  fruit(s) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      s.add(bead, "#ffe36b", [Math.sin(a) * 0.12, 0.34 + Math.cos(a) * 0.12, 0], { scale: [0.07, 0.07, 0.05] });
    }
    s.add(bead, "#ffd23f", [0, 0.34, 0], { scale: [0.1, 0.1, 0.07] });
  },
  bookmark(s) {
    s.add(box(0.14, 0.4, 0.02, 0.008), "#8fbf66", [0, 0.34, 0], { rotate: [0, 0, 0.3] });
    s.add(box(0.03, 0.12, 0.02, 0.008), "#d9675c", [-0.08, 0.1, 0], { rotate: [0, 0, 0.3] });
  },
  basket(s) {
    s.add(rod(0.24, 0.2, 0.2, 10), "#c98f4e", [0, 0.1, 0]);
    s.add(box(0.38, 0.05, 0.3, 0.02), "#d9675c", [0, 0.22, 0]);
  },
  box(s) {
    s.add(box(0.5, 0.3, 0.34, 0.03), "#a8774e", [0, 0.17, 0]);
    s.add(box(0.54, 0.08, 0.38, 0.03), "#c9a35b", [0, 0.36, 0]);
  },
  flag(s) {
    s.add(rod(0.28, 0.34, 0.08, 10), "#b08a64", [0, 0.04, 0]);
    s.add(rod(0.02, 0.02, 0.4, 5), "#8a6242", [0, 0.24, 0], { rotate: [0, 0, 0.35] });
    s.add(box(0.2, 0.14, 0.02, 0.008), "#f08a62", [0.02, 0.38, 0]);
  },
  stone(s) {
    s.add(bead, "#a9b0b8", [0, 0.2, 0], { scale: [0.3, 0.3, 0.2] });
    s.add(bead, "#ffe36b", [0, 0.28, 0.17], { scale: [0.07, 0.07, 0.04] });
  },
  star(s) {
    s.add(rod(0.03, 0.03, 0.55, 5), "#8a6242", [0, 0.27, 0]);
    s.add(rod(0.06, 0.09, 0.36, 8), "#c9a35b", [0, 0.6, 0], { rotate: [0.9, 0, 0] });
  },
  lantern(s) {
    s.add(rod(0.025, 0.025, 0.5, 5), "#8a6242", [0, 0.25, 0]);
    s.add(rod(0.14, 0.14, 0.05, 8), "#8a6242", [0, 0.82, 0]);
    s.add(rod(0.12, 0.12, 0.24, 8), "#e8e0d0", [0, 0.66, 0]);
  },
  pot(s) {
    s.add(rod(0.2, 0.17, 0.22, 10), "#8d99a3", [0, 0.13, 0]);
    s.add(rod(0.22, 0.22, 0.03, 10), "#b8c2ca", [0, 0.25, 0]);
    for (const [x, y] of [[-0.05, 0.38], [0.06, 0.5], [-0.02, 0.63]]) s.add(bead, "#fffaf0", [x, y, 0], { scale: [0.06, 0.05, 0.05] });
  },
  book(s) {
    s.add(box(0.32, 0.07, 0.24, 0.01), "#7fa6cf", [0, 0.26, 0], { rotate: [0.4, 0.3, 0] });
    s.add(box(0.28, 0.05, 0.22, 0.008), "#fffaf0", [0.02, 0.27, 0.02], { rotate: [0.4, 0.3, 0] });
  },
  parts(s) {
    s.add(box(0.4, 0.26, 0.3, 0.02), "#c58f5e", [0, 0.16, 0]);
    for (const y of [0.09, 0.22]) s.add(box(0.42, 0.03, 0.32, 0.01), "#8a6242", [0, y, 0]);
  },
  signboard(s) {
    for (const x of [-0.18, 0.18]) s.add(rod(0.025, 0.025, 0.5, 5), "#8a6242", [x, 0.25, 0]);
    s.add(box(0.5, 0.22, 0.05, 0.02), "#fbf0cf", [0, 0.56, 0]);
  },
  // 住人の「おはなし」を聞く場所の立て札
  post(s) {
    s.add(rod(0.03, 0.03, 0.55, 5), "#8a6242", [0, 0.27, 0]);
    s.add(box(0.34, 0.24, 0.05, 0.02), "#ffcf9a", [0, 0.64, 0]);
    for (const x of [-0.09, 0, 0.09]) s.add(bead, "#8a6242", [x, 0.64, 0.035], { scale: [0.028, 0.028, 0.015] });
  },
};

const ring = (color, inner, outer) => {
  const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  material.userData.glow = true;
  const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 24).rotateX(-Math.PI / 2), material);
  mesh.position.y = 0.04;
  return mesh;
};

/** kind の形に、足元の輪を付けた物。 */
export function createStoryThing(kind, color = "#ff8a3d") {
  const group = new THREE.Group();
  const s = new Sculpture();
  SHAPES[kind](s);
  place(s.geometry(), group, INK_FREE);
  if (color) group.add(ring(color, 0.36, 0.46));
  // 光る実だけは、夜でも見つけられるようにする
  if (kind === "fruit") group.traverse((/** @type {THREE.Mesh} */ o) => o.isMesh && (o.material = glowing("#ffe36b")));
  return group;
}

function glowing(color) {
  const material = new THREE.MeshBasicMaterial({ color });
  material.userData.glow = true;
  return material;
}

/** ともった灯り。灯りの形の上に重ねて見せる。 */
export function createFlame() {
  const flame = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.25, 8), glowing("#ffc95c"));
  flame.position.y = 0.66;
  return flame;
}

const SPARKS = 36;
const BURSTS = 3;
const BURST_SECONDS = 2.2;
const COLORS = ["#ff8aa8", "#ffd86b", "#8fd8ff"];

/** ごく簡単な打ち上げ花火。粒は1回の描画にまとめる。 */
export function createFireworks(scene) {
  const material = glowing("#ffffff");
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 0), material, SPARKS * BURSTS);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const color = new THREE.Color();
  for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, color.set(COLORS[Math.floor(i / SPARKS)]));
  scene.add(mesh);
  const matrix = new THREE.Matrix4();
  return {
    hide() {
      mesh.visible = false;
    },
    /** time は打ち上げ始めからの秒。center の上の空に開く。 */
    show(time, center) {
      mesh.visible = time >= 0;
      for (let burst = 0; burst < BURSTS; burst++) {
        const age = ((time + (burst * BURST_SECONDS) / BURSTS) % BURST_SECONDS) / BURST_SECONDS;
        const spread = 1.8 * Math.sqrt(age);
        const size = 1 - age;
        for (let i = 0; i < SPARKS; i++) {
          const up = 1 - (2 * (i + 0.5)) / SPARKS;
          const flat = Math.sqrt(1 - up * up);
          const turn = i * 2.39996;
          matrix.makeScale(size, size, size).setPosition(
            center.x + (burst - 1) * 2.6 + Math.cos(turn) * flat * spread,
            3.4 + (burst === 1 ? 0.8 : 0) + up * spread - age * age,
            center.z - 2 + Math.sin(turn) * flat * spread);
          mesh.setMatrixAt(burst * SPARKS + i, matrix);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

