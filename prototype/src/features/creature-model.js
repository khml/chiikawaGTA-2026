// 町に出す生き物の、簡単な形。森は描く量に余裕がないので、丸みの要る胴のほかは粗い球（bead）で作る。
import * as THREE from "three";
import { ball, bead, rod } from "../props/shapes.js";
import { INK, place, Sculpture } from "../style.js";

const FLAT = Math.PI / 2;

const eyes = (s, x, y, z, r = 0.014) => [-x, x].forEach((dx) => s.add(bead, INK, [dx, y, z], { scale: [r, r, r] }));

/** 正面は +Z。 */
const SHAPES = {
  fish(s, { main, sub }) {
    s.add(ball, main, [0, 0, 0], { scale: [0.07, 0.11, 0.18] });
    s.add(new THREE.ConeGeometry(0.09, 0.13, 4), sub, [0, 0, -0.21], { rotate: [FLAT, 0, 0], scale: [0.35, 1, 1] });
    eyes(s, 0.06, 0.03, 0.1, 0.022);
  },
  wings(s, { main, sub }) {
    for (const x of [-1, 1]) {
      s.add(bead, main, [x * 0.11, 0.02, 0.03], { scale: [0.11, 0.015, 0.09], rotate: [0, 0, x * 0.35] });
      s.add(bead, sub, [x * 0.08, 0, -0.08], { scale: [0.07, 0.012, 0.06], rotate: [0, 0, x * 0.35] });
    }
    s.add(bead, sub, [0, 0, 0], { scale: [0.03, 0.03, 0.12] });
    eyes(s, 0.02, 0.025, 0.1);
  },
  crawler(s, { main, sub }) {
    s.add(ball, main, [0, 0, -0.02], { scale: [0.1, 0.075, 0.13] });
    s.add(bead, sub, [0, 0, 0.11], { scale: [0.06, 0.05, 0.05] });
    for (const x of [-1, 1]) s.add(rod(0.008, 0.008, 0.1, 4), sub, [x * 0.04, 0.05, 0.17], { rotate: [0.9, 0, -x * 0.5] });
    eyes(s, 0.035, 0.02, 0.155);
  },
  shell(s, { main, sub }) {
    s.add(bead, main, [0, 0, 0], { scale: [0.14, 0.05, 0.12] });
    s.add(bead, sub, [0, 0.02, -0.1], { scale: [0.06, 0.03, 0.04] });
  },
};

const BODY = { butterfly: "wings", dragonfly: "wings", firefly: "wings", ladybug: "crawler", hopper: "crawler", beetle: "crawler", stag: "crawler" };

export function creatureModel({ kind, look }) {
  const group = new THREE.Group();
  const s = new Sculpture();
  SHAPES[kind === "bug" ? BODY[look.shape] : kind](s, look);
  place(s.geometry(), group);
  if (look.shape === "firefly") {
    const lamp = new THREE.Mesh(bead, new THREE.MeshBasicMaterial({ color: look.sub }));
    lamp.material.userData.glow = true;
    lamp.scale.setScalar(0.05);
    lamp.position.z = -0.13;
    group.add(lamp);
  }
  return group;
}
