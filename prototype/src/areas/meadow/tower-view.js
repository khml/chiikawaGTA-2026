// 展望台の見た目。寸法は tower.ts が決める。正面は +Z（扉と望遠鏡の側）。
// 遠くの目印になるよう、霧を掛けない。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { litPane } from "../../props/night.js";
import { DARK_WOOD, WOOD } from "../../props/shapes.js";
import { place, Sculpture, signTexture } from "../../style.js";
import { BASE_RADIUS, DECK_HEIGHT, DECK_RADIUS, FACE, WALK_OUTER } from "./tower.ts";

const CREAM = "#fbf3df";
const ROOF = "#e9765f";
const SPLIT = 4.5;

const cube = new THREE.BoxGeometry(1, 1, 1);
const post = new THREE.CylinderGeometry(1, 1, 1, 6);

/** 窓の面を、胴の周りに並べる。 */
const windows = (heights, turns, radius) => mergeGeometries(heights.flatMap((y, i) => turns.map((turn) =>
  new THREE.PlaneGeometry(0.42, 0.6).translate(0, y + i * 0.1, radius).rotateY(turn))));

function lowerShape() {
  const s = new Sculpture();
  s.add(new THREE.CylinderGeometry(BASE_RADIUS - 0.08, BASE_RADIUS, SPLIT, 14), CREAM, [0, SPLIT / 2, 0]);
  s.add(new THREE.CylinderGeometry(BASE_RADIUS + 0.04, BASE_RADIUS + 0.08, 0.4, 14), "#d6d3cb", [0, 0.2, 0]);
  s.add(cube, DARK_WOOD, [0, 0.72, BASE_RADIUS - 0.04], { scale: [0.8, 1.4, 0.16] });
  s.add(cube, ROOF, [0, 1.56, BASE_RADIUS + 0.04], { scale: [1.2, 0.14, 0.4], rotate: [0.3, 0, 0] });
  return s.geometry();
}

function upperShape() {
  const s = new Sculpture();
  const height = DECK_HEIGHT - SPLIT;
  s.add(new THREE.CylinderGeometry(BASE_RADIUS - 0.2, BASE_RADIUS - 0.08, height, 14), CREAM, [0, SPLIT + height / 2, 0]);
  s.add(new THREE.CylinderGeometry(BASE_RADIUS, BASE_RADIUS, 0.18, 14), "#8fc3e6", [0, SPLIT, 0]);
  return s.geometry();
}

/** 床と手すりと望遠鏡。上ではカメラがこの上に来るので、半透明にする物には数えない。 */
function deckShape() {
  const s = new Sculpture();
  s.add(new THREE.CylinderGeometry(DECK_RADIUS, DECK_RADIUS, 0.2, 24), "#e8c99a", [0, DECK_HEIGHT - 0.1, 0]);
  s.add(new THREE.CylinderGeometry(DECK_RADIUS - 0.2, BASE_RADIUS - 0.1, 0.9, 24, 1, true), WOOD, [0, DECK_HEIGHT - 0.65, 0]);
  const rail = DECK_RADIUS - 0.12;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    s.add(post, "#fffaf0", [Math.sin(a) * rail, DECK_HEIGHT + 0.32, Math.cos(a) * rail], { scale: [0.05, 0.64, 0.05] });
  }
  s.add(new THREE.TorusGeometry(rail, 0.07, 6, 40), ROOF, [0, DECK_HEIGHT + 0.66, 0], { rotate: [Math.PI / 2, 0, 0] });
  const scope = WALK_OUTER + 0.1;
  s.add(post, "#6f7f8a", [0, DECK_HEIGHT + 0.35, scope], { scale: [0.06, 0.7, 0.06] });
  s.add(new THREE.CylinderGeometry(0.16, 0.11, 0.6, 10), "#62c5d3", [0, DECK_HEIGHT + 0.8, scope + 0.05], { rotate: [Math.PI / 2 + 0.15, 0, 0] });
  return s.geometry();
}

/** 上の小屋と屋根と旗。 */
function crownShape() {
  const s = new Sculpture();
  s.add(new THREE.CylinderGeometry(1.1, 1.2, 1.7, 14), CREAM, [0, DECK_HEIGHT + 0.85, 0]);
  s.add(cube, DARK_WOOD, [0, DECK_HEIGHT + 0.62, 1.14], { scale: [0.62, 1.2, 0.1] });
  s.add(new THREE.ConeGeometry(1.75, 1.5, 14), ROOF, [0, DECK_HEIGHT + 2.45, 0]);
  s.add(post, DARK_WOOD, [0, DECK_HEIGHT + 3.75, 0], { scale: [0.05, 1.2, 0.05] });
  s.add(cube, "#ffd65c", [0.42, DECK_HEIGHT + 4.1, 0], { scale: [0.8, 0.46, 0.05] });
  return s.geometry();
}

/** scene に展望台を建て、キャラクターを隠したら半透明にする物を返す。 */
export function buildTower(center, scene) {
  const at = { x: center.x, z: center.z, turn: FACE };
  const [lower, upper, , crown] = [lowerShape, upperShape, deckShape, crownShape].map((shape) => {
    const mesh = place(shape(), scene, at);
    mesh.userData.tower = true;
    for (const part of [mesh, ...mesh.children]) /** @type {any} */ (part).material.fog = false;
    return mesh;
  });

  const lights = (geometry) => {
    const pane = litPane(geometry);
    pane.material.fog = false;
    return pane;
  };
  lower.add(lights(windows([2.3, 3.4], [Math.PI * 0.55, Math.PI, Math.PI * 1.45], BASE_RADIUS + 0.005)));
  upper.add(lights(windows([5.6, 7], [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5], BASE_RADIUS - 0.07)));
  crown.add(lights(new THREE.SphereGeometry(0.2, 10, 8).translate(0, DECK_HEIGHT + 3.3, 0)));

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.36), new THREE.MeshBasicMaterial({ map: signTexture("展望台") }));
  sign.position.set(0, 1.95, BASE_RADIUS + 0.03);
  lower.add(sign);
  // 床は半透明にしないので、返すのは胴と屋根だけ
  return [lower, upper, crown];
}
