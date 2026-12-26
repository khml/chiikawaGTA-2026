import * as AREAS from "../src/areas/index.js";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

const { PAGE = "index" } = process.env;
const extra = PAGE === "index" ? [] : Object.values(await import(`../src/areas/${PAGE}/index.js`));
export const townAreas = Object.values(AREAS);
export const allAreas = [...townAreas, ...extra];

// 景色や町の置き方を変えるときは、常設の各エリアをパソコンで1度ずつ見る。
export const landscape = [paths.areas, paths.areaSizes, paths.layout, paths.walls, paths.drawing, paths.settling, paths.build];

export function areaChecks(id) {
  return {
    files: [paths.pilot, paths.missions, paths.mountain, paths.village, paths.sled, paths.fieldPlay, paths.fieldPlan,
      paths.notice, paths.farm, paths.sea],
    pcFiles: townAreas.some((area) => area.id === id) ? landscape : [],
    long: true,
    suites: byScreen(`../src/areas/${id}/e2e`, [undefined, ...PHONES], { prefix: `area-${id}`, hash: `#area=${id}` }),
  };
}
