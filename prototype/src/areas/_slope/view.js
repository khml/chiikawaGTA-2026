// 試しの坂の見た目。高さは area-view.js が付けるので、平らなエリアと同じに書く。
import { growGrass, paths } from "../../props/ground.js";
import { plantAll } from "../../props/plants.js";

export function build(area, scene) {
  paths(area, { trail: "#e2e6b8", parking: "#e4d0a6", edge: "#c9a679", road: "#efdcb8" }, scene);
  growGrass(area, scene);
  return plantAll(area.plants, scene);
}
