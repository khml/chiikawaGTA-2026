// 草むしりの野原の見た目。
import * as THREE from "three";
import { uniform } from "three/tsl";
import { glints, swayingMaterial } from "../../materials.js";
import { distanceToLine, ROAD_WIDTH } from "../../layout.ts";
import { inSteps } from "../../piecemeal.ts";
import { forest } from "../../props/backdrop.js";
import { flat, growGrass, patches, paths, puddle } from "../../props/ground.js";
import { caveHome } from "../../props/homes.js";
import { glowDisc, litPane } from "../../props/night.js";
import { breakable } from "../../props/breakable.ts";
import { plantAll } from "../../props/plants.js";
import { placeThings } from "../../props/residents.js";
import { ball, bead, box, CREAM, DARK_WOOD, lathe, rod, WOOD } from "../../props/shapes.js";
import { starGeometry } from "../../props/things.js";
import { PASSAGE_HALF } from "../../scenery.ts";
import { place, Sculpture, signTexture } from "../../style.js";
import { field, flags } from "./area.ts";
import { FIELD_NOOKS } from "./nooks.ts";
import { buildFixtures } from "./attractions-view.js";
import { MAZE, OUTER_SPOTS, PEN } from "./wide-plan.ts";

const HAY = "#e8d27a";
/** 牧場と迷路の中か。歩く所なので、草を生やさない。 */
const trodden = ({ x, z }) => [PEN, MAZE.rect].some(({ minX, maxX, minZ, maxZ }) =>
  x > minX - 0.6 && x < maxX + 0.6 && z > minZ - 0.6 && z < maxZ + 0.6);
const PULLED = ["#a9bf58", "#c3cc66", "#8fae4c", "#e3cf78"];

function layGround(area, scene) {
  flat(puddle({ x: 0, z: 0, rx: area.half + 15, rz: area.half + 15 }, 0.02), "#d2df8e", 0.0025, scene);
  patches(["#c6d97c", "#dfe79a"], scene, area.half - 3);
  const { halfX, halfZ } = field;
  const corner = 3;
  const shape = new THREE.Shape()
    .moveTo(-halfX + corner, -halfZ).lineTo(halfX - corner, -halfZ).quadraticCurveTo(halfX, -halfZ, halfX, -halfZ + corner)
    .lineTo(halfX, halfZ - corner).quadraticCurveTo(halfX, halfZ, halfX - corner, halfZ)
    .lineTo(-halfX + corner, halfZ).quadraticCurveTo(-halfX, halfZ, -halfX, halfZ - corner)
    .lineTo(-halfX, -halfZ + corner).quadraticCurveTo(-halfX, -halfZ, -halfX + corner, -halfZ);
  flat(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), "#e6df9c", 0.007, scene);
  // 抜いたあとの土
  for (let i = 0; i < 22; i++) {
    const spot = { x: Math.sin(i * 12.9) * (halfX - 1.5), z: Math.cos(i * 4.7) * (halfZ - 1.2), rx: 0.5 + (i % 3) * 0.25, rz: 0.35 };
    flat(puddle(spot, 0.15, i), "#d9c688", 0.008 + (i % 2) * 0.0005, scene);
  }
}

/** 細長い葉の株。根元を濃く、先を明るくする。 */
function clumpGeometry() {
  const positions = [];
  const colors = [];
  const base = new THREE.Color("#8aa83c");
  const tip = new THREE.Color("#d6de6c");
  const push = (p, color) => {
    positions.push(...p);
    colors.push(color.r, color.g, color.b);
  };
  for (let i = 0; i < 7; i++) {
    const a = i * 2.39996;
    const out = [Math.cos(a), Math.sin(a)];
    const at = (reach, y, width) => [-1, 1].map((edge) =>
      [out[0] * reach - out[1] * width * edge, y, out[1] * reach + out[0] * width * edge]);
    const height = 0.42 + (i % 3) * 0.14;
    const [a0, b0] = at(0.08, 0, 0.045);
    const [a1, b1] = at(0.17, height * 0.62, 0.028);
    const end = [out[0] * 0.34, height, out[1] * 0.34];
    const middle = base.clone().lerp(tip, 0.6);
    for (const [p, color] of [[a0, base], [b0, base], [b1, middle], [a0, base], [b1, middle], [a1, middle],
      [a1, middle], [b1, middle], [end, tip]]) push(p, color);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

/** 風にゆれる背の高い草むら。 */
function* meadowGrass(area, scene) {
  const wind = uniform(0);
  const clear = [...area.parking.map((p) => ({ ...p, r: 2.4 })), ...area.landmarks,
    // 隠れた場所の飾りは草より低いので、生やすと埋もれる
    ...FIELD_NOOKS.places.map((p) => ({ ...p, r: 1.7 })),
    ...OUTER_SPOTS.map((spot) => ({ ...spot, r: spot.r + 0.6 })),
    ...area.residents.flatMap((r) => [{ ...r, r: 0.5 }, r.thing]), ...area.quests.map(({ start }) => ({ ...start, r: 1.2 })),
    ...area.missions.flatMap(({ start, stages }) => [start, ...stages.filter((s) => !s.play).flatMap((s) => s.targets)])
      .map((p) => ({ ...p, r: 1.2 }))];
  const open = (p) => (Math.abs(p.x) > field.halfX + 0.6 || Math.abs(p.z) > field.halfZ + 0.6) && !trodden(p)
    && area.distanceToRoad(p) > ROAD_WIDTH / 2 + 0.7
    && area.passages.every((line) => distanceToLine(p, line) > PASSAGE_HALF - 2)
    && area.circuits.every(({ points }) => distanceToLine(p, points) > 0.8)
    && clear.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > o.r + 0.3);

  const poses = [];
  const pose = new THREE.Object3D();
  for (let i = 0; i < 7000 && poses.length < 3000; i++) {
    if (i % 1500 === 1499) yield;
    const a = i * 2.39996;
    const r = (area.half + 6) * Math.sqrt((i + 0.5) / 7000);
    const p = { x: Math.cos(a) * r, z: Math.sin(a) * r };
    // まんべんなく生やさず、かたまりを作って道のような抜けを残す
    if (Math.sin(p.x * 0.55) + Math.sin(p.z * 0.47 + p.x * 0.2) < -0.6 || !open(p)) continue;
    pose.position.set(p.x, 0, p.z);
    pose.rotation.y = (i % 9) * 0.13;
    pose.scale.setScalar(0.9 + ((i * 7) % 6) * 0.1);
    pose.updateMatrix();
    poses.push(pose.matrix.clone());
  }
  const places = new Float32Array(poses.flatMap(({ elements }) => [elements[12], elements[14]]));
  const grass = new THREE.InstancedMesh(clumpGeometry(), swayingMaterial(places, wind), poses.length);
  poses.forEach((matrix, i) => grass.setMatrixAt(i, matrix));
  scene.add(grass);
  return wind;
}

/** 草の山。茂みと見分けられるよう、寝かせた葉を何本も積み重ねる。 */
function heap(s, [x, y, z], size) {
  s.add(ball, PULLED[2], [x, y + size * 0.08, z], { scale: [size * 0.8, size * 0.36, size * 0.72] });
  for (let i = 0; i < 70; i++) {
    const a = i * 2.39996;
    const reach = size * 0.82 * Math.sqrt((i % 23) / 23);
    const height = size * (0.1 + 0.62 * (1 - reach / size) * (0.6 + (i % 3) * 0.2));
    s.add(new THREE.ConeGeometry(size * 0.055, size * 0.85, 4), PULLED[i % 2 ? i % 3 : 3],
      [x + Math.cos(a) * reach, y + height, z + Math.sin(a) * reach],
      { rotate: [Math.PI / 2 + Math.sin(i * 1.3) * 0.4, i * 1.9, 0] });
  }
}

/** 草むしり場に散らばる、抜いた草の切れはし。踏んで通れるよう、地面に寝かせる。 */
function scraps(scene) {
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute("position", new THREE.Float32BufferAttribute(
    [-0.24, 0, 0, 0, 0, 0.035, 0.24, 0, 0, -0.24, 0, 0, 0.24, 0, 0, 0, 0, -0.035], 3));
  const mesh = new THREE.InstancedMesh(leaf, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 420);
  const pose = new THREE.Object3D();
  for (let i = 0; i < mesh.count; i++) {
    // 数本ずつ寄せて、抜いて置いた跡に見せる
    const heapAt = Math.floor(i / 6);
    pose.position.set(
      Math.sin(heapAt * 12.9898) * (field.halfX - 0.8) + Math.sin(i * 2.4) * 0.3, 0.02,
      Math.sin(heapAt * 78.233) * (field.halfZ - 0.7) + Math.cos(i * 2.4) * 0.3);
    pose.rotation.y = i * 1.3;
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    mesh.setColorAt(i, new THREE.Color(PULLED[i % PULLED.length]));
  }
  scene.add(mesh);
}

function pile({ r }) {
  const s = new Sculpture();
  heap(s, [0, 0, 0], r * 0.95);
  return s.geometry();
}

/** 草を積んだ荷車。引き手は+Z側。 */
function cart() {
  const s = new Sculpture();
  s.add(box(1.5, 0.12, 1.9), WOOD, [0, 0.55, 0]);
  for (const x of [-0.72, 0.72]) s.add(box(0.1, 0.34, 1.9), DARK_WOOD, [x, 0.76, 0]);
  s.add(box(1.5, 0.34, 0.1), DARK_WOOD, [0, 0.76, -0.92]);
  for (const x of [-0.9, 0.9]) {
    s.add(new THREE.TorusGeometry(0.42, 0.08, 8, 24), DARK_WOOD, [x, 0.5, -0.1], { rotate: [0, Math.PI / 2, 0] });
    for (const a of [0, Math.PI / 3, -Math.PI / 3]) s.add(box(0.07, 0.8, 0.07, 0.02), WOOD, [x, 0.5, -0.1], { rotate: [a, 0, 0] });
  }
  for (const x of [-0.45, 0.45]) s.add(rod(0.05, 0.05, 1.3, 8), WOOD, [x, 0.34, 1.4], { rotate: [Math.PI / 2 + 0.3, 0, 0] });
  s.add(rod(0.05, 0.05, 1, 8), WOOD, [0, 0.16, 2], { rotate: [0, 0, Math.PI / 2] });
  heap(s, [0, 0.62, -0.1], 0.82);
  return s.geometry();
}

/** 道具小屋。戸口は+Z側で、熊手と鎌を立てかける。 */
function shed() {
  const s = new Sculpture();
  s.add(box(2.5, 1.7, 1.9, 0.08), "#e7bd82", [0, 0.85, 0]);
  for (const x of [-0.85, -0.35, 0.35, 0.85]) s.add(box(0.05, 1.6, 0.04, 0.01), "#cd9c66", [x, 0.85, 0.96]);
  s.add(box(0.8, 1.25, 0.1), DARK_WOOD, [0, 0.62, 0.97]);
  s.add(ball, "#ffd86b", [0.24, 0.65, 1.04], { scale: [0.05, 0.05, 0.05] });
  // 厚みのある屋根にする。板1枚だと裏の輪郭線が透けて黒ずむ
  for (const edge of [-1, 1]) s.add(box(1.65, 0.16, 2.35), "#c9785a", [edge * 0.7, 2.05, 0], { rotate: [0, 0, -edge * 0.5] });
  s.add(rod(0.09, 0.09, 2.4, 10), "#a85f45", [0, 2.44, 0], { rotate: [Math.PI / 2, 0, 0] });
  for (const z of [-0.9, 0.9]) {
    const gable = new THREE.CylinderGeometry(0.75, 0.75, 0.12, 3).rotateX(-Math.PI / 2);
    s.add(gable, "#e7bd82", [0, 1.91, z], { scale: [1.45, 0.66, 1] });
  }
  s.add(rod(0.035, 0.035, 1.5, 8), WOOD, [-0.75, 0.74, 1.08], { rotate: [-0.14, 0, 0.1] });
  s.add(box(0.5, 0.08, 0.08, 0.02), "#8b98a0", [-0.83, 1.5, 0.98]);
  for (let i = 0; i < 5; i++) s.add(box(0.04, 0.2, 0.04, 0.01), "#8b98a0", [-1.03 + i * 0.1, 1.39, 0.98]);
  s.add(rod(0.035, 0.035, 1.2, 8), WOOD, [0.8, 0.6, 1.08], { rotate: [-0.14, 0, -0.12] });
  s.add(new THREE.TorusGeometry(0.22, 0.035, 6, 16, Math.PI), "#8b98a0", [0.94, 1.22, 0.99]);
  heap(s, [1.6, 0, 0.3], 0.42);
  return s.geometry();
}

/** 受付の机。はんこと合格の紙を置く。 */
function desk() {
  const s = new Sculpture();
  s.add(box(1.3, 0.1, 0.72), "#f3d9ab", [0, 0.62, 0]);
  for (const x of [-0.54, 0.54]) for (const z of [-0.26, 0.26]) s.add(rod(0.055, 0.065, 0.6, 8), DARK_WOOD, [x, 0.3, z]);
  for (let i = 0; i < 3; i++) s.add(box(0.34, 0.015, 0.26, 0.005), CREAM, [-0.3 + i * 0.015, 0.68 + i * 0.015, 0], { rotate: [0, i * 0.12, 0] });
  s.add(rod(0.07, 0.07, 0.07, 12), "#e2604f", [0.2, 0.71, 0.1]);
  s.add(ball, WOOD, [0.2, 0.8, 0.1], { scale: [0.05, 0.07, 0.05] });
  s.add(rod(0.09, 0.08, 0.2, 12), "#8fc9ea", [0.45, 0.77, -0.12]);
  return s.geometry();
}

function signboard(mark, scene) {
  const s = new Sculpture();
  // 柱を板の上まで伸ばすと、文字より手前に出て重なる
  for (const x of [-0.65, 0.65]) s.add(rod(0.07, 0.09, 1.1, 10), DARK_WOOD, [x, 0.55, 0]);
  s.add(box(1.75, 0.72, 0.1), WOOD, [0, 1.42, 0]);
  s.add(box(2, 0.12, 0.26), "#c9785a", [0, 1.83, 0]);
  const mesh = place(s.geometry(), scene, { x: mark.x, z: mark.z, turn: mark.face });
  const map = signTexture("草むしり検定", { width: 420 });
  // 裏から見ても文字が反転しないよう、両面に貼る
  for (const turn of [0, Math.PI]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.34), new THREE.MeshBasicMaterial({ map }));
    face.position.set(0, 1.42, turn ? -0.062 : 0.062);
    face.rotation.y = turn;
    mesh.add(face);
  }
  return mesh;
}

/** 漂うほたる。数がいくつでも1回で描けるよう、点の集まりにする。昼は描かない。 */
function fireflies(spots) {
  const size = 16;
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const d = Math.hypot((i % size) - 7.5, Math.floor(i / size) - 7.5) / 7.5;
    pixels.set([255, 255, 255, 255 * Math.max(0, 1 - d) ** 1.5], i * 4);
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const { sprite: points, attribute: position } = glints(new Float32Array(spots.length * 3), {
    color: "#e4ff8a", map, size: 0.3, transparent: true,
  });
  const { material } = points;
  points.visible = false;
  const drift = (time) => {
    spots.forEach(([x, y, z], i) => position.setXYZ(i,
      x + Math.sin(time * 0.5 + i * 1.7) * 0.7, y + Math.sin(time * 0.9 + i * 2.9) * 0.3, z + Math.cos(time * 0.4 + i * 2.3) * 0.7));
    position.needsUpdate = true;
  };
  const night = (amount) => {
    material.opacity = Math.max(0, amount * 2 - 1);
    points.visible = material.opacity > 0;
  };
  drift(0);
  return { points, drift, night };
}

function lamp(mesh, geometry, night, day) {
  const pane = litPane(geometry, night, day);
  // 昼に無い物なので、視線をさえぎる物に数えない
  pane.raycast = () => {};
  mesh.add(pane);
}

function pool(scene, x, z, r, tone) {
  const disc = glowDisc(r, r, tone);
  disc.position.set(x, 0.05, z);
  scene.add(disc);
  return disc;
}

const LIGHTS = {
  windmill(mesh) {
    for (const [y, z] of [[2.1, 1.39], [3.2, 1.24]]) lamp(mesh, new THREE.CircleGeometry(0.17, 16).translate(0, y, z), "#ffd57a", "#a9dcec");
  },
  shed(mesh) {
    lamp(mesh, new THREE.CircleGeometry(0.22, 16).translate(0, 1.93, 0.975), "#ffd57a", "#e7bd82");
    lamp(mesh, new THREE.PlaneGeometry(0.5, 0.3).translate(0, 1.0, 1.025), "#ffc466", "#a06f47");
  },
  desk(mesh) {
    lamp(mesh, rod(0.02, 0.025, 0.34, 6).translate(-0.5, 0.84, -0.22), "#6b4a2f", "#6b4a2f");
    lamp(mesh, rod(0.08, 0.14, 0.17, 12).translate(-0.5, 1.07, -0.22), "#ffe0a0", "#c9785a");
  },
};
const POOLS = { windmill: [2.6, 2.2], shed: [2.2, 2], desk: [0, 1.7] };

/** 窓とランプの明かり。静かな夜にするので、建物の足元にだけこぼす。足元の明かりを返す。 */
function lightUp(mark, mesh, scene) {
  if (!LIGHTS[mark.kind]) return [];
  LIGHTS[mark.kind](mesh);
  const [forward, r] = POOLS[mark.kind];
  return [pool(scene, mark.x + Math.sin(mark.face) * forward, mark.z + Math.cos(mark.face) * forward, r, "#5c4420")];
}

const HUB = 4.3;

function tower() {
  const s = new Sculpture();
  s.add(lathe([[1.6, 0], [1.5, 0.3], [1, 4.3], [0, 4.35]], 24), "#fff6e2");
  s.add(lathe([[1.28, 4.2], [1.2, 4.45], [0.75, 5.15], [0, 5.55]], 24), "#e58a6c");
  s.add(box(0.75, 1.15, 0.2), DARK_WOOD, [0, 0.55, 1.46]);
  for (const [y, z] of [[2.1, 1.28], [3.2, 1.13]]) {
    s.add(rod(0.24, 0.24, 0.16, 16), CREAM, [0, y, z], { rotate: [Math.PI / 2, 0, 0] });
    s.add(rod(0.17, 0.17, 0.2, 16), "#a9dcec", [0, y, z], { rotate: [Math.PI / 2, 0, 0] });
  }
  s.add(rod(0.14, 0.14, 0.75, 10), DARK_WOOD, [0, HUB, 1.3], { rotate: [Math.PI / 2, 0, 0] });
  return s.geometry();
}

/** 風車の羽根。回せるよう、軸を原点にする。 */
function blades() {
  const s = new Sculpture();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    /** @type {(along: number, across: number) => [number, number, number]} */
    const at = (along, across) => [Math.cos(a) * along - Math.sin(a) * across, Math.sin(a) * along + Math.cos(a) * across, 0];
    const rotate = [0, 0, a];
    s.add(box(2.9, 0.12, 0.09, 0.02), WOOD, at(1.45, 0), { rotate });
    s.add(box(2, 0.62, 0.05, 0.02), CREAM, at(1.82, 0.37), { rotate });
    for (const along of [1.35, 1.95, 2.55]) s.add(box(0.06, 0.62, 0.08, 0.02), WOOD, at(along, 0.37), { rotate });
  }
  s.add(ball, "#e58a6c", [0, 0, 0.06], { scale: [0.24, 0.24, 0.18] });
  return s.geometry();
}

function flagGeometry() {
  const s = new Sculpture();
  s.add(rod(0.035, 0.045, 1.1, 8), CREAM, [0, 0.55, 0]);
  s.add(box(0.46, 0.28, 0.05, 0.02), "#ff9a5c", [0.25, 0.94, 0]);
  return s.geometry();
}

/** 抜ける草。背景の草と見分けられるよう、濃い緑の太い葉と白い根元、足元の輪を付ける。 */
function pickable(leaf, ring, extra) {
  const group = new THREE.Group();
  const s = new Sculpture();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    s.add(ball, leaf, [Math.cos(a) * 0.17, 0.26, Math.sin(a) * 0.17],
      { scale: [0.085, 0.3, 0.045], rotate: [Math.sin(a) * 0.62, -a, -Math.cos(a) * 0.62] });
  }
  s.add(ball, leaf, [0, 0.36, 0], { scale: [0.07, 0.34, 0.07] });
  s.add(ball, CREAM, [0, 0.07, 0], { scale: [0.11, 0.09, 0.11] });
  extra?.(s);
  place(s.geometry(), group, { size: 1.15 });
  const circle = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.47, 28), new THREE.MeshBasicMaterial({ color: ring }));
  circle.rotation.x = -Math.PI / 2;
  circle.position.y = 0.035;
  group.add(circle);
  return group;
}

/** 相手の足元の輪。体の色が草に近くても、どこにいるか分かるようにする。 */
export function foeMarker() {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff5c8a" }));
  ring.position.y = 0.035;
  return new THREE.Group().add(ring);
}

export const weedMarker = () => pickable("#2f9a52", "#ffffff");

export const goldMarker = () => pickable("#ffc61a", "#ff9a1f", (s) => {
  s.add(starGeometry(0.17), "#fff27a", [0, 0.88, -0.04]);
  for (const a of [0.3, 2.4, 4.5]) s.add(bead, "#ffffff", [Math.cos(a) * 0.34, 0.62, Math.sin(a) * 0.34], { scale: [0.05, 0.08, 0.05] });
});

export function hayMarker() {
  const group = new THREE.Group();
  const s = new Sculpture();
  s.add(rod(0.3, 0.3, 0.72, 16), HAY, [0, 0.34, 0], { rotate: [0, 0, Math.PI / 2] });
  for (const x of [-0.18, 0.18]) s.add(rod(0.315, 0.315, 0.07, 16), "#e2604f", [x, 0.34, 0], { rotate: [0, 0, Math.PI / 2] });
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4;
    for (const edge of [-1, 1]) {
      s.add(new THREE.ConeGeometry(0.035, 0.24, 4), HAY, [edge * 0.42, 0.34 + Math.sin(a) * 0.18, Math.cos(a) * 0.18],
        { rotate: [Math.cos(a) * 0.3, 0, -edge * Math.PI / 2] });
    }
  }
  place(s.geometry(), group, { size: 1.2 });
  const circle = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.76, 32), new THREE.MeshBasicMaterial({ color: "#ff5c8a" }));
  circle.rotation.x = -Math.PI / 2;
  circle.position.y = 0.04;
  group.add(circle);
  return group;
}

export const build = inSteps(function* (area, scene) {
  layGround(area, scene);
  yield;
  paths(area, { trail: "#e4e3a4", parking: "#e4d096", edge: "#c9a46c", road: "#efdcae" }, scene);
  yield;
  scraps(scene);
  yield;
  growGrass(area, scene, (p) => !trodden(p) && (Math.abs(p.x) > field.halfX || Math.abs(p.z) > field.halfZ || Math.sin(p.x * 3 + p.z * 5) > 0.55),
    { reach: area.half + 3 });
  yield;
  const wind = yield* meadowGrass(area, scene);
  yield;
  forest(area, scene);
  yield;
  for (const { id, x, z } of flags) breakable(scene, id, place(flagGeometry(), scene, { x, z }), { straw: true });
  yield;

  const builders = { shed, cart, desk, pile };
  const sails = [];
  // 羽は天気に合わせて features/field-play.js が回す
  scene.userData.sails = sails;
  const build = (mark) => {
    if (mark.kind === "signboard") return breakable(scene, mark.id, signboard(mark, scene), { straw: true });
    if (mark.kind === "cave") return caveHome(mark, scene);
    const shape = mark.kind === "windmill" ? tower() : builders[mark.kind](mark);
    const mesh = place(shape, scene, { x: mark.x, z: mark.z, turn: mark.face, ink: mark.kind === "pile" ? "#6f8a3c" : undefined });
    breakable(scene, mark.id, mesh, { lights: lightUp(mark, mesh, scene), straw: true });
    if (mark.kind === "windmill") {
      const sail = place(blades(), scene, {
        x: mark.x + Math.sin(mark.face) * 1.7, y: HUB, z: mark.z + Math.cos(mark.face) * 1.7, ink: "#8a6a4c",
      });
      sail.rotation.y = mark.face;
      sails.push(sail);
    }
    return mesh;
  };
  const marks = [];
  for (const mark of area.landmarks) {
    marks.push(build(mark));
    yield;
  }

  const fly = fireflies(Array.from({ length: 16 }, (_, i) => {
    const a = i * 2.39996;
    const r = 8 + 14 * Math.sqrt((i + 0.5) / 16);
    return [Math.cos(a) * r, 0.8 + (i % 4) * 0.3, Math.sin(a) * r];
  }));
  scene.add(fly.points);
  scene.userData.night = fly.night;
  scene.userData.tick = (time) => {
    fly.drift(time);
    wind.value = time;
  };
  const plants = plantAll(area.plants, scene);
  const fixtures = buildFixtures(scene);
  yield;
  return [...plants, ...marks, ...sails, ...fixtures, ...placeThings(area, scene)];
});
