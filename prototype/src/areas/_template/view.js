// ひな型の見た目。scene の原点は、エリアの中心。
import { forest } from "../../props/backdrop.js";
import { growGrass, patches, paths } from "../../props/ground.js";
import { plantAll } from "../../props/plants.js";
import { placeThings } from "../../props/residents.js";
import { house } from "../../props/things.js";
import { place } from "../../style.js";

/** キャラクターを隠したら半透明にする物を返す。area は出口を開けたあとの情報。 */
export function build(area, scene) {
  patches(["#bfd894", "#d8e8b4"], scene);
  paths(area, { trail: "#e2e6b8", parking: "#e4d0a6", edge: "#c9a679", road: "#efdcb8" }, scene);
  growGrass(area, scene);
  forest(area, scene);
  return [
    ...plantAll(area.plants, scene),
    ...area.landmarks.map((mark) => place(house(mark), scene, { x: mark.x, z: mark.z, turn: mark.face })),
    ...placeThings(area, scene),
  ];
}
