// 山の見た目。scene の原点はエリアの中心。高さは area-view.js がまとめて持ち上げるので、ここでは平らに置く。
import * as THREE from "three";
import { inSteps } from "../../piecemeal.ts";
import { forest } from "../../props/backdrop.js";
import { flat, growGrass, paths, puddle } from "../../props/ground.js";
import { glowDisc, litPane } from "../../props/night.js";
import { plantAll } from "../../props/plants.js";
import { placeThings } from "../../props/residents.js";
import { ball, box, CREAM, DARK_WOOD, rod, WOOD } from "../../props/shapes.js";
import { house, houseLights } from "../../props/things.js";
import { place, Sculpture, signTexture, toon } from "../../style.js";
import { SEASONS } from "../../weather.ts";
import { flowerField } from "./area.js";

const LEAF = "#7fae86";

/** 山の林の針葉樹。数が多いので、球の葉の木より少ない三角形で作る。 */
function pine(seed) {
  const s = new Sculpture();
  s.add(rod(0.13, 0.18, 0.6, 6), DARK_WOOD, [0, 0.3, 0]);
  const green = seed ? "#76a77f" : LEAF;
  for (const [radius, y] of [[0.85, 0.95], [0.66, 1.45], [0.45, 1.9]]) s.add(new THREE.ConeGeometry(radius, 0.85, 8), green, [0, y, 0]);
  return s.geometry();
}

function cairn() {
  const s = new Sculpture();
  [[1, 0.25], [0.75, 0.65], [0.52, 0.98], [0.32, 1.22]].forEach(([r, y], i) =>
    s.add(ball, i % 2 ? "#cfccc2" : "#dcd9d0", [0, y, 0], { scale: [r, r * 0.45, r * 0.9] }));
  s.add(rod(0.03, 0.03, 1, 6), WOOD, [0, 1.8, 0]);
  s.add(box(0.5, 0.3, 0.04, 0.01), "#ef7f6e", [0.27, 2.13, 0]);
  return s.geometry();
}

function bell() {
  const s = new Sculpture();
  for (const x of [-0.6, 0.6]) s.add(rod(0.07, 0.09, 1.9, 8), DARK_WOOD, [x, 0.95, 0]);
  s.add(box(1.5, 0.14, 0.2), WOOD, [0, 1.92, 0]);
  s.add(new THREE.CylinderGeometry(0.17, 0.34, 0.5, 14), "#e8c35a", [0, 1.52, 0]);
  s.add(ball, "#e8c35a", [0, 1.78, 0], { scale: [0.18, 0.12, 0.18] });
  s.add(ball, DARK_WOOD, [0, 1.22, 0], { scale: [0.08, 0.08, 0.08] });
  return s.geometry();
}

/** 町をながめる望遠鏡。筒は、町のある南へ向ける。 */
function scope() {
  const s = new Sculpture();
  s.add(rod(0.05, 0.12, 1, 8), DARK_WOOD, [0, 0.5, 0]);
  s.add(rod(0.11, 0.16, 0.8, 10), "#5fb6e8", [0, 1.12, 0.05], { rotate: [Math.PI / 2 + 0.1, 0, 0] });
  s.add(rod(0.17, 0.17, 0.08, 10), CREAM, [0, 1.08, 0.45], { rotate: [Math.PI / 2 + 0.1, 0, 0] });
  return s.geometry();
}

function guidepost() {
  const s = new Sculpture();
  s.add(rod(0.08, 0.1, 1.5, 8), DARK_WOOD, [0, 0.75, 0]);
  s.add(box(1.5, 0.45, 0.08), WOOD, [0, 1.45, 0]);
  return s.geometry();
}

function lanternPost() {
  const s = new Sculpture();
  s.add(rod(0.06, 0.09, 1.4, 8), DARK_WOOD, [0, 0.7, 0]);
  s.add(box(0.42, 0.1, 0.42, 0.03), WOOD, [0, 1.8, 0]);
  return s.geometry();
}

/** 季節の置き物。どれも小さく、通れる飾りにする。 */
const DECOR = {
  spring(s) {
    s.add(rod(0.24, 0.18, 0.3, 10), "#d98a63", [0, 0.15, 0]);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      s.add(ball, i % 2 ? "#f6a8c0" : "#fdd3de", [Math.cos(a) * 0.16, 0.42, Math.sin(a) * 0.16], { scale: [0.11, 0.09, 0.11] });
    }
  },
  summer(s) {
    s.add(rod(0.025, 0.025, 1, 6), WOOD, [0, 0.5, 0]);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      s.add(new THREE.ConeGeometry(0.1, 0.34, 4), i % 2 ? "#6fc3e0" : "#ffd45e",
        [Math.cos(a) * 0.17, 1.02 + Math.sin(a) * 0.17, 0.03], { rotate: [0, 0, a - Math.PI / 2] });
    }
  },
  autumn(s) {
    for (const [x, z, r] of [[0, 0, 0.28], [0.36, 0.12, 0.19], [-0.3, 0.18, 0.16]]) {
      s.add(ball, "#ee9440", [x, r * 0.75, z], { scale: [r, r * 0.75, r] });
      s.add(rod(0.03, 0.04, 0.1, 6), "#7a8f4a", [x, r * 1.5 + 0.04, z]);
    }
  },
  winter(s) {
    s.add(ball, "#f8fbff", [0, 0.27, 0], { scale: [0.3, 0.28, 0.3] });
    s.add(ball, "#f8fbff", [0, 0.66, 0], { scale: [0.2, 0.2, 0.2] });
    s.add(rod(0.215, 0.215, 0.07, 12), "#e2604f", [0, 0.51, 0]);
    for (const x of [-0.07, 0.07]) s.add(ball, "#4a3b30", [x, 0.7, 0.18], { scale: [0.025, 0.025, 0.025] });
  },
};
const DECOR_SPOTS = [[-6.2, 22.5], [6.2, 22.5], [-7.5, 28], [7.5, 28], [-9, -10], [9, -12.5]];

// 花畑は季節で色を替える。冬は雪の下になるので出さない
const BLOOMS = { spring: "#f7a9c4", summer: "#ffd94f", autumn: "#e98ab8", winter: null };

/**
 * 外周と通路の茂み。壊れず動かないので、区画ごとに1回で描く。
 * ほかのエリアの茂みを1本ずつ置くと、頂上から見渡したときに三角形が上限を超える。
 */
function hedgerow(plants, scene) {
  const s = new Sculpture();
  const leaf = new THREE.SphereGeometry(1, 8, 6);
  s.add(leaf, "#aecb8e", [0, 0.35, 0], { scale: [0.85, 0.75, 0.85] });
  for (const [x, z] of [[0.6, 0.2], [-0.5, 0.45], [-0.15, -0.65]]) s.add(leaf, "#a3c384", [x, 0.25, z], { scale: [0.5, 0.45, 0.5] });
  s.add(leaf, "#b8d298", [0.1, 0.9, 0], { scale: [0.45, 0.35, 0.45] });
  const geometry = s.geometry();
  const material = toon({ vertexColors: true });
  const pose = new THREE.Object3D();
  // 映らない区画は描かないように、4つに分ける
  for (const [west, north] of [[true, true], [true, false], [false, true], [false, false]]) {
    const group = plants.filter(({ x, z }) => (x < 0) === west && (z < 0) === north);
    const mesh = new THREE.InstancedMesh(geometry, material, group.length);
    group.forEach(({ x, z, r, turn }, i) => {
      pose.position.set(x, 0, z);
      pose.rotation.y = turn;
      pose.scale.setScalar(r);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    // 既定では1株分の大きさで画面の外と判断され、区画ごと消える
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
}

/** 花の株。数が多いので、まとめて描く。 */
function flowers(scene) {
  const s = new Sculpture();
  s.add(rod(0.015, 0.015, 0.24, 4), "#6f9a52", [0, 0.12, 0]);
  const head = new THREE.OctahedronGeometry(1);
  s.add(head, "#ffffff", [0, 0.27, 0], { scale: [0.11, 0.05, 0.11] });
  const material = toon({ vertexColors: true });
  const count = 150;
  const mesh = new THREE.InstancedMesh(s.geometry(), material, count);
  const pose = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996;
    const r = flowerField.r * Math.sqrt((i + 0.5) / count);
    pose.position.set(flowerField.x + Math.cos(a) * r, 0, flowerField.z + Math.sin(a) * r);
    pose.rotation.y = a;
    pose.scale.setScalar(0.85 + (i % 4) * 0.12);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
  }
  scene.add(mesh);
  return mesh;
}

function lanterns(area, scene) {
  return area.landmarks.filter(({ kind }) => kind === "lantern").map(({ x, z }) => {
    const mesh = place(lanternPost(), scene, { x, z });
    const lamp = litPane(new THREE.BoxGeometry(0.28, 0.3, 0.28).translate(0, 1.6, 0), "#ffcf6e", "#f6e7b8");
    lamp.raycast = () => {};
    mesh.add(lamp);
    const pool = glowDisc(1.6, 1.6, "#5c4420");
    pool.position.set(x, 0.06, z);
    scene.add(pool);
    return mesh;
  });
}

function sign(mesh) {
  const map = signTexture("ぽこぽこ山", { width: 420 });
  // 裏から見ても文字が反転しないよう、両面に貼る
  for (const turn of [0, Math.PI]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.36), new THREE.MeshBasicMaterial({ map }));
    face.position.set(0, 1.45, turn ? -0.046 : 0.046);
    face.rotation.y = turn;
    mesh.add(face);
  }
}

export const build = inSteps(function* (area, scene) {
  flat(puddle({ x: 0, z: 31, rx: 13, rz: 8 }, 0.08), "#dbe6ab", 0.003, scene);
  flat(puddle({ ...flowerField, rx: flowerField.r + 0.6, rz: flowerField.r + 0.6 }, 0.08, 2), "#c5dc8c", 0.006, scene);
  paths(area, { trail: "#e2e6b8", parking: "#e4d0a6", edge: "#c9a679", road: "#efdcb8" }, scene);
  yield;
  growGrass(area, scene, () => true, { reach: 42, tufts: 500, daisies: 120 });
  yield;
  // 南の外に森を置くと、頂上から町が隠れる
  forest(area, scene, ({ z }) => z < 10);
  yield;

  const builders = { cairn, bell, guidepost, scope };
  const marks = area.landmarks.filter(({ kind }) => kind !== "lantern").map((mark) => {
    const at = { x: mark.x, z: mark.z, turn: mark.face };
    if (mark.kind === "house") {
      const mesh = place(house(mark), scene, at);
      const lights = houseLights();
      lights.raycast = () => {};
      mesh.add(lights);
      return mesh;
    }
    const mesh = place(builders[mark.kind](), scene, at);
    if (mark.kind === "guidepost") sign(mesh);
    return mesh;
  });

  yield;

  const decor = SEASONS.flatMap((season) => {
    const s = new Sculpture();
    DECOR[season](s);
    const geometry = s.geometry();
    return DECOR_SPOTS.map(([x, z]) => Object.assign(place(geometry, scene, { x, z }), { userData: { season } }));
  });
  const bloom = flowers(scene);
  hedgerow(area.plants.filter(({ fence }) => fence), scene);
  yield;
  scene.userData.season = (season) => {
    for (const mesh of decor) mesh.visible = mesh.userData.season === season;
    bloom.visible = Boolean(BLOOMS[season]);
    if (BLOOMS[season]) bloom.material.color.set(BLOOMS[season]);
  };

  return [
    ...plantAll(area.plants.filter(({ fence }) => !fence), scene, { pine: { shapes: [pine(0), pine(1)], leaf: LEAF, burst: LEAF } }),
    ...marks, ...lanterns(area, scene), ...placeThings(area, scene),
  ];
});

const RING = "#ff5c8a";

/** 目的地に置く物。草や道と見分けられるよう、足元に輪を付ける。 */
function marker(shape, radius = 0.55) {
  return () => {
    const group = new THREE.Group();
    const s = new Sculpture();
    shape(s);
    place(s.geometry(), group, { size: 1.15 });
    const circle = new THREE.Mesh(new THREE.RingGeometry(radius, radius + 0.12, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: RING }));
    circle.position.y = 0.06;
    group.add(circle);
    return group;
  };
}

export const markers = {
  bento: marker((s) => {
    s.add(box(0.5, 0.24, 0.36, 0.05), "#d9574a", [0, 0.2, 0]);
    s.add(box(0.54, 0.07, 0.4, 0.02), "#3c4a3e", [0, 0.36, 0]);
    s.add(box(0.1, 0.34, 0.42, 0.02), CREAM, [0, 0.23, 0]);
  }),
  pennant: marker((s) => {
    s.add(rod(0.035, 0.045, 1.3, 8), CREAM, [0, 0.65, 0]);
    s.add(new THREE.ConeGeometry(0.17, 0.55, 3), "#5fb6e8", [0.3, 1.12, 0], { rotate: [0, 0, -Math.PI / 2], scale: [1, 1, 0.3] });
  }),
  pinecone: marker((s) => {
    for (const [r, y] of [[0.2, 0.18], [0.17, 0.32], [0.12, 0.45], [0.06, 0.55]]) s.add(new THREE.ConeGeometry(r, 0.2, 8), "#8a5a35", [0, y, 0]);
  }),
  petal: marker((s) => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      s.add(ball, "#ff86ab", [Math.cos(a) * 0.19, 0.3, Math.sin(a) * 0.19], { scale: [0.16, 0.06, 0.11], rotate: [0, -a, 0] });
    }
    s.add(ball, "#ffd94f", [0, 0.33, 0], { scale: [0.11, 0.08, 0.11] });
  }, 0.45),
  linen: marker((s) => {
    s.add(box(0.6, 0.18, 0.42, 0.09), "#ffffff", [0, 0.22, 0]);
    for (const x of [-0.14, 0.14]) s.add(box(0.08, 0.2, 0.44, 0.02), "#8fc3e6", [x, 0.22, 0]);
  }),
  chime: marker((s) => {
    s.add(ball, "#a9e0ec", [0, 0.52, 0], { scale: [0.22, 0.2, 0.22] });
    s.add(box(0.14, 0.3, 0.02, 0.005), "#f6a8c0", [0, 0.18, 0]);
    s.add(rod(0.012, 0.012, 0.2, 5), DARK_WOOD, [0, 0.33, 0]);
  }, 0.4),
  letter: marker((s) => {
    s.add(box(0.56, 0.36, 0.06, 0.02), CREAM, [0, 0.5, 0]);
    s.add(ball, "#e2604f", [0, 0.5, 0.04], { scale: [0.07, 0.07, 0.03] });
  }),
};
