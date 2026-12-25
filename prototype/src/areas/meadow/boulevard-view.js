// 大通りの路面の線と、信号の柱と灯り。交差点の横断歩道と停止線の位置は crossing.ts が決める。
import * as THREE from "three";
import { CROSSWALK, CROSSWALK_DEPTH, STOP_LINE } from "../../crossing.ts";
import { headingOn, pointOn, polyline, roadHalfOf } from "../../layout.ts";
import { flat } from "../../props/ground.js";
import { place, Sculpture } from "../../style.js";

const WHITE = "#fffaf0";
const YELLOW = "#f5cd6b";

/** 中心が (x, z) で、heading の向きに long、横に wide の白線などを敷く。 */
function mark(scene, { x, z }, heading, wide, long, color = WHITE) {
  const shape = new THREE.PlaneGeometry(wide, long).rotateX(-Math.PI / 2).rotateY(heading).translate(x, 0, z);
  flat(shape, color, 0.022, scene, 0.5);
}

/** p から、heading の向きの左へ left だけ寄せた点。 */
const beside = ({ x, z }, heading, left) => ({ x: x + Math.cos(heading) * left, z: z - Math.sin(heading) * left });

/** 信号のある分かれ目から出る道ごとに、停止線と横断歩道を敷く。 */
function junctionMarks(area, id, scene) {
  for (const road of area.roads.filter(({ from, to }) => from === id || to === id)) {
    const line = polyline(area.roadBetween(id, road.from === id ? road.to : road.from));
    const half = roadHalfOf(road);
    const wide = "half" in road;
    const at = (distance) => ({ ...pointOn(line, distance), heading: headingOn(line, distance) });

    // 分かれ目へ向かう車は、道の外向きに見て右の車線を走る
    const stop = at(STOP_LINE[wide ? "main" : "side"]);
    mark(scene, beside(stop, stop.heading, -half / 2), stop.heading, half - 0.3, 0.3);

    // 横断歩道は、大通りの西側と脇道の2本。東側に敷くと、20mしかない信号の間が横断歩道で埋まる
    if (wide && pointOn(line, 1).x > area.nodes[id].x) continue;
    const walk = at(CROSSWALK[wide ? "boulevard" : "side"]);
    const stripes = Math.floor(half * 2 - 0.4);
    for (let i = 0; i < stripes; i++) {
      mark(scene, beside(walk, walk.heading, i - (stripes - 1) / 2), walk.heading, 0.5, CROSSWALK_DEPTH);
    }
  }
}

/** 大通りの車線と、信号のある交差点の線。地面の形にまとまるので、描く回数は増えない。 */
export function boulevardGround(area, scene) {
  const { from, to } = area.outskirts.reserved.boulevard;
  const junctions = area.signals.map((id) => area.nodes[id]);
  const clear = (x) => junctions.every((node) => Math.abs(x - node.x) > STOP_LINE.main + 0.9);
  const east = Math.PI / 2;
  // 中央は黄色、同じ向きの2車線の間は白
  for (let x = from.x + 2; x < to.x - 1.6; x += 3.4) {
    if (!clear(x) || !clear(x + 1.6)) continue;
    mark(scene, { x: x + 0.8, z: from.z }, east, 0.18, 1.6, YELLOW);
    for (const side of [-1, 1]) mark(scene, { x: x + 0.8, z: from.z + side * 2.5 }, east, 0.1, 1);
  }
  for (const id of area.signals) junctionMarks(area, id, scene);
}

const COLORS = ["green", "yellow", "red"];
const LIT = { green: "#4fe8a8", yellow: "#ffd84a", red: "#ff665c" };
const DIM = { green: "#2e5446", yellow: "#5e5434", red: "#5e3836" };
const HEIGHT = 2.75;
const ARM = 1.05;
// 灯りの箱の中で、隣の灯りまでの幅
const SPACING = 0.29;

/**
 * 信号の柱（まとめて1つの形）と灯り（まとめて1回で描く）。posts は世界の座標。
 * show(visible, lights) は毎コマ呼んでよく、色は変わったときだけ書き換える。
 */
export function createSignalView(scene, posts) {
  const pole = new THREE.CylinderGeometry(1, 1, 1, 12);
  const ball = new THREE.SphereGeometry(1, 12, 8);
  const casing = new THREE.CapsuleGeometry(0.19, SPACING * 2 + 0.02, 4, 12).rotateZ(Math.PI / 2);
  const body = new Sculpture();
  const lamps = [];
  for (const { x, z, heads } of posts) {
    body.add(pole, "#7f9a96", [x, HEIGHT / 2, z], { scale: [0.09, HEIGHT, 0.09] });
    body.add(pole, "#667f7c", [x, 0.12, z], { scale: [0.19, 0.24, 0.19] });
    body.add(ball, "#fbf3df", [x, HEIGHT + 0.08, z], { scale: [0.13, 0.13, 0.13] });
    for (const { approach, face, arm: [dx, dz] } of heads) {
      const head = { x: x + dx * ARM, z: z + dz * ARM };
      body.add(pole, "#7f9a96", [x + dx * ARM / 2, HEIGHT, z + dz * ARM / 2],
        { scale: [0.05, ARM, 0.05], rotate: [dz * Math.PI / 2, 0, -dx * Math.PI / 2] });
      body.add(casing, "#5f7a78", [head.x, HEIGHT, head.z], { rotate: [0, face, 0] });
      // 見る人の左から、青、黄、赤
      COLORS.forEach((color, i) => {
        const across = (i - 1) * SPACING;
        lamps.push({
          approach, color,
          x: head.x + Math.cos(face) * across + Math.sin(face) * 0.15,
          z: head.z - Math.sin(face) * across + Math.cos(face) * 0.15,
        });
      });
    }
  }
  const group = new THREE.Group();
  // 細い柱の影は見えにくいので、描く回数を増やさない
  place(body.geometry(), group).castShadow = false;

  const material = new THREE.MeshBasicMaterial();
  material.userData.glow = true;
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 10, 8), material, lamps.length);
  const pose = new THREE.Matrix4();
  lamps.forEach(({ x, z }, i) => bulbs.setMatrixAt(i, pose.makeTranslation(x, HEIGHT, z)));
  group.add(bulbs);
  scene.add(group);

  const tint = new THREE.Color();
  let shown = "";
  return {
    show(visible, lights) {
      group.visible = visible;
      const next = `${lights.main} ${lights.side}`;
      if (!visible || next === shown) return;
      shown = next;
      lamps.forEach(({ approach, color }, i) => bulbs.setColorAt(i, tint.set((lights[approach] === color ? LIT : DIM)[color])));
      bulbs.instanceColor.needsUpdate = true;
    },
  };
}
