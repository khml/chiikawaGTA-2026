// コースの景色。町と同じ塗りと輪郭線を使い、数の多い木や花は1つの形にまとめて描く回数を抑える。
import * as THREE from "three";
import { Sculpture, place, signTexture, toon } from "../style.js";

export const LOOKS = {
  meadow: { sky: "#cfeaf7", ground: "#b9d98a", road: "#e8d2a6", curb: ["#fffaf0", "#f29b7a"], leaf: ["#86bf6a", "#a5cf74"], tree: "round", trees: 200, flowers: 400 },
  beach: { sky: "#bfe8fb", ground: "#f3e2b3", road: "#d9bd8c", curb: ["#fffaf0", "#57b7c9"], leaf: ["#5fb27a", "#7cc486"], tree: "palm", trees: 90, flowers: 120, sea: "#62c4d8" },
  forest: { sky: "#c4e0d6", ground: "#8db573", road: "#cfae83", curb: ["#f3ead2", "#a9805a"], leaf: ["#4f8a5b", "#679c62"], tree: "conifer", trees: 420, flowers: 180 },
  snow: { sky: "#dbe6f5", ground: "#f4f7fb", road: "#c3d0e3", curb: ["#ffffff", "#6f93c9"], leaf: ["#5d8f83", "#76a397"], tree: "conifer", trees: 170, flowers: 0, cap: "#ffffff" },
};

function tree(sculpture, look, { x, z }, leaf) {
  if (look.tree === "palm") {
    sculpture.add(cyl(0.18, 0.3, 3.4), "#a9805a", [x, 1.7, z]);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      sculpture.add(ball(1.3, 8, 5), leaf, [x + Math.cos(a) * 0.9, 3.4, z + Math.sin(a) * 0.9], { scale: [Math.abs(Math.cos(a)) + 0.35, 0.3, Math.abs(Math.sin(a)) + 0.35] });
    }
  } else if (look.tree === "conifer") {
    sculpture.add(cyl(0.2, 0.28, 1), "#8a6a4c", [x, 0.5, z]);
    for (let k = 0; k < 3; k++) sculpture.add(new THREE.ConeGeometry(1.5 - k * 0.35, 1.5, 8), k === 2 && look.cap ? look.cap : leaf, [x, 1.5 + k * 0.85, z]);
  } else sculpture.add(cyl(0.2, 0.28, 1.4), "#a9805a", [x, 0.7, z]).add(ball(1.2), leaf, [x, 2.2, z]);
}

const ball = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
const cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 8);

function ribbon(course, from, to, y, colorOf, parent) {
  const positions = [], colors = [];
  const n = Math.ceil(course.length / 1.2);
  for (let i = 0; i < n; i++) {
    const a = (course.length * i) / n, b = (course.length * (i + 1)) / n;
    const q = [course.at(a, from), course.at(a, to), course.at(b, from), course.at(b, to)];
    const c = new THREE.Color(colorOf(i));
    for (const v of [q[0], q[1], q[2], q[1], q[3], q[2]]) {
      positions.push(v.x, y, v.z);
      colors.push(c.r, c.g, c.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, toon({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  parent.add(mesh);
}

/** 裏から見ても鏡写しにならないよう、表向きの板を2枚背中合わせにする。 */
function gate(course) {
  const group = new THREE.Group();
  const { x, z, heading } = course.at(course.start + 3);
  group.position.set(x, 0, z);
  group.rotation.y = heading;
  const posts = new Sculpture();
  for (const side of [-1, 1]) posts.add(cyl(0.3, 0.35, 5.4), "#f29b7a", [side * (course.half + 0.8), 2.7, 0]);
  place(posts.geometry(), group);
  const board = new THREE.MeshBasicMaterial({ map: signTexture(`${course.name}コース`, { width: 960, height: 128 }) });
  for (const [turn, at] of [[Math.PI, -0.02], [0, 0.02]]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(course.half * 2 + 1.6, 1.5), board);
    sign.position.set(0, 5, at);
    sign.rotation.y = turn;
    group.add(sign);
  }
  return group;
}

export function buildScenery(course) {
  const look = LOOKS[course.id];
  const world = new THREE.Group();
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const center = new THREE.Vector3();
  for (let s = 0; s < course.length; s += 4) center.add(course.at(s));
  center.multiplyScalar(4 / course.length).setY(0);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), toon(look.ground));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(center.x, -0.03, center.z);
  ground.receiveShadow = true;
  world.add(ground);
  const h = course.half;
  ribbon(course, -h, h, 0.01, () => look.road, world);
  for (const side of [-1, 1]) ribbon(course, side * h, side * (h + 0.6), 0.03, (i) => look.curb[Math.floor(i / 3) % 2], world);
  ribbon(course, -0.12, 0.12, 0.025, (i) => (i % 6 < 3 ? "#fffaf0" : look.road), world);
  ribbon(course, -h, h, 0.028, (i) => (Math.abs(i * 1.2 - course.start - 3) < 0.7 ? "#5b4636" : look.road), world);

  // 海はスタートの直線から見える西の外側に置き、木や花はその岸までにする
  let shore = -Infinity;
  if (look.sea) {
    shore = Infinity;
    for (let s = 0; s < course.length; s += 4) shore = Math.min(shore, course.at(s).x);
    shore -= h + 9;
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(300, 700), toon(look.sea));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(shore - 150, -0.01, center.z);
    world.add(sea);
  }
  for (const jump of course.jumps ?? []) {
    const { x, z, heading } = course.at(jump - 1);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(h * 2, 0.2, 2.6), toon("#f29b7a"));
    ramp.position.set(x, 0.3, z);
    ramp.rotation.order = "YXZ";
    ramp.rotation.set(-0.24, heading, 0);
    ramp.receiveShadow = true;
    world.add(ramp);
  }
  const beside = (gap, spread) => course.at(rand() * course.length, (rand() < 0.5 ? -1 : 1) * (h + gap + rand() ** 2 * spread));
  const clear = (p, gap) => Math.abs(course.locate(p.x, p.z).side) > h + gap && p.x > shore + 1;
  const trees = new Sculpture();
  for (let i = 0; i < look.trees; i++) {
    const p = beside(8, 26);
    if (clear(p, 7)) tree(trees, look, p, look.leaf[Math.floor(rand() * 2)]);
  }
  place(trees.geometry(), world);
  const flowers = new Sculpture();
  for (let i = 0; i < look.flowers; i++) {
    const p = beside(1, 9);
    if (clear(p, 0.8)) flowers.add(ball(0.14, 6, 4), ["#ffffff", "#f7a8b8", "#f9d977", "#c7aee8"][i % 4], [p.x, 0.12, p.z]);
  }
  if (look.flowers) place(flowers.geometry(), world, { ink: null });
  const far = new Sculpture();
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    if (center.x + Math.cos(a) * 190 < shore) continue;
    far.add(ball(30, 16, 10), look.cap && i % 2 ? look.cap : look.leaf[i % 2], [center.x + Math.cos(a) * 190, -8, center.z + Math.sin(a) * 190], { scale: [1, 0.55 + rand() * 0.7, 1] });
  }
  for (let i = 0; i < 20; i++) {
    const a = rand() * Math.PI * 2, r = 80 + rand() * 100, y = 32 + rand() * 26;
    for (let k = 0; k < 3; k++) far.add(ball(4 - Math.abs(k - 1) * 1.3), "#ffffff", [center.x + Math.cos(a) * r + (k - 1) * 4, y, center.z + Math.sin(a) * r]);
  }
  place(far.geometry(), world, { ink: null }).castShadow = false;
  const arch = gate(course);
  arch.name = "gate";
  world.add(arch);
  return world;
}
