// 草原の見た目。
import * as THREE from "three";
import { inSteps } from "../../piecemeal.ts";
import { forest } from "../../props/backdrop.js";
import { distanceToLine } from "../../layout.js";
import { growGrass, patches, paths, pondWater } from "../../props/ground.js";
import { roundHome } from "../../props/homes.js";
import { glowDisc, litPane } from "../../props/night.js";
import { breakable } from "../../props/breakable.js";
import { bookshop, entrance, shopWindow } from "../../props/entrance.js";
import { plantAll } from "../../props/plants.js";
import { placeThings } from "../../props/residents.js";
import { ball, box, DARK_WOOD, lathe, WOOD } from "../../props/shapes.js";
import { arch, house, houseLights, log, stall, starGeometry, table } from "../../props/things.js";
import { place, Sculpture } from "../../style.js";
import { buildOutskirts } from "./outskirts-view.js";

function pudding() {
  const s = new Sculpture();
  const [bottom, top, height] = [3, 1.95, 3.9];
  s.add(lathe([
    [2.7, 0], [2.95, 0.08], [bottom, 0.3], [2.62, 1.6], [2.2, 3.1], [top + 0.06, 3.6], [top - 0.25, height], [0, height + 0.05],
  ], 48), "#f6a83f");
  // 上のふちに垂れるカラメル
  s.add(lathe([[top + 0.12, 3.35], [top + 0.13, 3.62], [top - 0.22, height + 0.05], [0, height + 0.1]], 48), "#e27f2b");
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    s.add(ball, "#e27f2b", [Math.cos(a) * 2.12, 3.3 - 0.12 * (i % 2), Math.sin(a) * 2.12], { scale: [0.36, 0.42, 0.2], rotate: [0, Math.PI / 2 - a, 0] });
  }
  const slope = Math.atan((bottom - top) / 3.3);
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628 + (i % 2) * 0.1;
    const y = i % 2 ? 2.25 : 1.05;
    const r = bottom - (y - 0.3) * 0.285;
    s.add(starGeometry(0.44), "#ffe27a", [Math.sin(a) * r, y, Math.cos(a) * r], { rotate: [-slope * Math.cos(a), a, slope * Math.sin(a) * 0.2] });
  }
  return s.geometry();
}

/** お店の小屋。店は-Z側を向く。 */
function hut() {
  const s = new Sculpture();
  s.add(box(3.4, 2, 2), "#f6e3bf", [0, 1, 0]);
  for (const x of [-1.62, 1.62]) s.add(box(0.2, 2.1, 0.2), WOOD, [x, 1.05, -1]);
  s.add(box(1.9, 0.85, 0.1), "#8a6242", [-0.45, 1.25, -1]);
  s.add(box(2.1, 0.12, 0.45), WOOD, [-0.45, 0.8, -1.15]);
  s.add(box(0.8, 1.5, 0.1), DARK_WOOD, [1.05, 0.75, -1]);
  for (let i = 0; i < 9; i++) {
    s.add(box(0.42, 0.06, 1), i % 2 ? "#ffffff" : "#62c5d3", [(i - 4) * 0.42, 2.08, -1.25], { rotate: [-0.35, 0, 0] });
  }
  s.add(box(3.8, 0.16, 2.5), "#e98a7a", [0, 2.35, 0.2]);
  /** @type {const} */ ([["#ff8fa3", -1.05], ["#ffd65c", -0.45], ["#9ad17f", 0.15]]).forEach(([c, x]) =>
    s.add(ball, c, [x, 0.98, -1.2], { scale: [0.13, 0.13, 0.13] }));
  return s.geometry();
}

function taiyaki() {
  const fish = new THREE.Shape();
  fish.moveTo(-1.35, 0.1);
  fish.bezierCurveTo(-1.2, 1.0, 0.2, 1.05, 0.85, 0.3);
  fish.bezierCurveTo(1.0, 0.75, 1.45, 0.95, 1.6, 0.7);
  fish.bezierCurveTo(1.4, 0.35, 1.4, -0.25, 1.6, -0.6);
  fish.bezierCurveTo(1.4, -0.85, 1.0, -0.6, 0.85, -0.2);
  fish.bezierCurveTo(0.2, -0.95, -1.2, -0.85, -1.35, 0.1);
  const s = new Sculpture();
  s.add(new THREE.ExtrudeGeometry(fish, { depth: 0.4, bevelEnabled: true, bevelSize: 0.13, bevelThickness: 0.16, bevelSegments: 4, curveSegments: 14 }), "#e3ab5e", [0, 1.05, -0.2]);
  for (const side of [-1, 1]) {
    const z = side * 0.37;
    s.add(ball, "#4b3527", [-0.85, 1.35, z], { scale: [0.09, 0.09, 0.04] });
    for (const [x, y] of [[-0.25, 1.35], [-0.25, 0.85], [0.15, 1.1], [0.5, 1.25], [0.5, 0.9]]) {
      s.add(new THREE.TorusGeometry(0.17, 0.028, 5, 12, Math.PI), "#b97d38", [x, y, z], { rotate: [0, 0, Math.PI / 2] });
    }
  }
  return s.geometry();
}

/** 家の窓と、お店の明かり。 */
function lightUp(mark, mesh, scene) {
  if (mark.kind === "house") mesh.add(houseLights());
  if (mark.room) mesh.add(...(mark.kind === "bookshop" ? [shopWindow()] : entrance(mark.room)));
  if (mark.kind !== "hut") return;
  const counter = litPane(new THREE.PlaneGeometry(1.75, 0.72).rotateY(Math.PI), "#ffcf70", "#8a6242");
  counter.position.set(-0.45, 1.25, -1.062);
  mesh.add(counter);
  const spill = glowDisc(2.4, 1.6);
  spill.position.set(mark.x - 0.3, 0.05, mark.z - 2.1);
  scene.add(spill);
}

/** scene に草原を作り、キャラクターを隠したら半透明にする物を返す。 */
export const build = inSteps(function* (meadow, scene) {
  patches(["#bfd894", "#d8e8b4"], scene);
  yield;
  paths(meadow, { trail: "#e2e6b8", parking: "#e4d0a6", edge: "#c9a679", road: "#efdcb8" }, scene);
  meadow.ponds.forEach((pond) => pondWater(pond, scene));
  yield;
  growGrass(meadow, scene);
  yield;
  // 広げた草原では、通路の両脇の景色（outskirts-view.js）が森に埋もれないよう、森を道から離す
  forest(meadow, scene, (p) => !meadow.outskirts || meadow.passages.every((line) => distanceToLine(p, line) > 14));
  yield;
  place(log(meadow.log), scene, { x: meadow.log.x, z: meadow.log.z, turn: meadow.log.heading });

  const builders = { pudding, house, hut, stall, table, taiyaki, bookshop };
  const tall = plantAll(meadow.plants, scene);
  yield;
  // 商店街の店は、buildOutskirts がまとめて作る
  for (const mark of meadow.landmarks.filter(({ kind }) => kind !== "storefront")) {
    if (mark.kind === "home") tall.push(roundHome(mark, scene));
    else {
      const mesh = place(builders[mark.kind](mark), scene, { x: mark.x, z: mark.z, turn: mark.face ?? 0 });
      lightUp(mark, mesh, scene);
      tall.push(breakable(scene, mark.id, mesh));
    }
    yield;
  }
  tall.push(arch(meadow.arch, "ちいかわタウン", scene), ...placeThings(meadow, scene));
  yield;
  if (meadow.outskirts) tall.push(...(yield* buildOutskirts(meadow, scene)));
  return tall;
});
