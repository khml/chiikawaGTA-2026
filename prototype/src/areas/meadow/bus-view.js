// バスの車体と、停留所の標識の見た目。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createHeadlights } from "../../props/night.js";
import { place, Sculpture, signTexture } from "../../style.js";
import { benchAt, signAt } from "./bus.ts";

const BODY = "#7fc8b4";
const CREAM = "#fbf3df";
const WOOD = "#a87a52";
const DARK = "#5b4a40";

const cube = new THREE.BoxGeometry(1, 1, 1);
const tube = new THREE.CylinderGeometry(1, 1, 1, 12);
const block = (s, color, size, at) => s.add(cube, color, at, { scale: size });

/** 仲間と住人が乗る席。[左, 前]。 */
export const SEATS = [[0.38, 0.25], [-0.38, 0.25], [0.38, -0.75], [-0.38, -0.75]];
export const PASSENGER_SEATS = [[0.38, 1.15], [-0.38, 1.15]];
export const FLOOR = 0.42;

/** 乗っている子が見えるように、窓のない開いた車体にする。屋根は、見下ろすときに隠せるように分ける。 */
export function createBusModel(scene, paint = BODY) {
  const body = new Sculpture();
  block(body, paint, [1.6, 0.16, 3.9], [0, 0.34, 0]);
  for (const x of [-0.76, 0.76]) {
    block(body, paint, [0.08, 0.42, 3.9], [x, 0.62, 0]);
    block(body, CREAM, [0.11, 0.08, 3.92], [x, 0.86, 0]);
    for (const z of [-1.9, -0.45, 0.85, 1.9]) block(body, CREAM, [0.08, 1.3, 0.08], [x, 1.5, z]);
    for (const z of [-1.25, 1.25]) body.add(tube, DARK, [x, 0.3, z], { scale: [0.3, 0.18, 0.3], rotate: [0, 0, Math.PI / 2] });
  }
  for (const z of [-1.92, 1.92]) block(body, paint, [1.6, 0.5, 0.08], [0, 0.66, z]);
  for (const x of [-0.48, 0.48]) block(body, "#fff2b0", [0.22, 0.14, 0.04], [x, 0.55, 1.97]);
  for (const x of [-0.55, 0.55]) block(body, "#e9765f", [0.18, 0.12, 0.04], [x, 0.55, -1.97]);
  const roofShape = new Sculpture();
  block(roofShape, CREAM, [1.76, 0.14, 4.05], [0, 2.2, 0]);
  block(roofShape, paint, [1.3, 0.1, 3.4], [0, 2.3, 0]);

  const group = new THREE.Group();
  place(body.geometry(), group);
  const roof = place(roofShape.geometry(), group);
  const lights = createHeadlights();
  // 車より長い車体の前後の端に合わせる
  for (const part of lights.children) part.position.z += Math.sign(part.position.z) * 0.67;
  group.add(lights);
  scene.add(group);
  return { group, roof };
}

function signShape(paint) {
  const s = new Sculpture();
  s.add(tube, "#6f7f8a", [0, 0.85, 0], { scale: [0.05, 1.7, 0.05] });
  s.add(tube, "#8a9099", [0, 0.05, 0], { scale: [0.2, 0.1, 0.2] });
  block(s, paint, [1.02, 0.42, 0.06], [0, 1.82, 0]);
  return s.geometry();
}

function benchShape() {
  const s = new Sculpture();
  block(s, WOOD, [1.1, 0.1, 0.42], [0, 0.42, 0]);
  block(s, WOOD, [1.1, 0.34, 0.08], [0, 0.72, -0.2]);
  for (const x of [-0.45, 0.45]) block(s, DARK, [0.1, 0.42, 0.36], [x, 0.21, 0]);
  return s.geometry();
}

/** 停留所ごとの標識と長いす。名前は表と裏の両方から読める。 */
export function busStopSigns(stops, scene, paint = BODY) {
  const [sign, bench] = [signShape(paint), benchShape()];
  for (const stop of stops) {
    // 標識は道に沿う向きに立て、長いすは道を向ける
    const along = stop.heading;
    const post = place(sign, scene, { ...signAt(stop), turn: along + Math.PI / 2 });
    post.castShadow = false;
    const face = new THREE.PlaneGeometry(0.94, 0.34).translate(0, 1.82, 0.036);
    const plate = new THREE.Mesh(mergeGeometries([face, face.clone().rotateY(Math.PI)]),
      new THREE.MeshBasicMaterial({ map: signTexture(stop.name, { width: 240 }) }));
    post.add(plate);
    place(bench, scene, { ...benchAt(stop), turn: along - Math.PI / 2, ink: "" }).castShadow = false;
  }
}
