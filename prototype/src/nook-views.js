// 町ごとの隠れた場所の飾り。草原は塀と一緒に areas/meadow/outskirts-view.js が置くので、ここには無い。
import { NOOK_DECOR as beach } from "./areas/beach/nooks-view.js";
import { NOOK_DECOR as festival } from "./areas/festival/nooks-view.js";
import { NOOK_DECOR as field } from "./areas/field/nooks-view.js";
import { NOOK_DECOR as forest } from "./areas/forest/nooks-view.js";
import { NOOK_DECOR as village } from "./areas/village/nooks-view.js";
import { NOOK_TOWNS } from "./nook-towns.ts";
import { placeNooks } from "./props/nook-kit.js";

const DECOR = { beach, festival, field, forest, village };

/** 町 id の隠れた場所を、その町の景色 scene に置く。 */
export function buildTownNooks(id, scene) {
  if (DECOR[id]) placeNooks(scene, NOOK_TOWNS.find((town) => town.id === id).places, DECOR[id], { merged: true });
}
