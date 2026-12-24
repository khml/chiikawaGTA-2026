// 隠れた場所のある町の一覧。町を足すときは、その町の nooks.ts をここに1行足し、形を nook-views.js に足す。
import { BEACH_NOOKS } from "./areas/beach/nooks.ts";
import { FESTIVAL_NOOKS } from "./areas/festival/nooks.ts";
import { FIELD_NOOKS } from "./areas/field/nooks.ts";
import { FOREST_NOOKS } from "./areas/forest/nooks.ts";
import { MEADOW_NOOKS } from "./areas/meadow/nooks.ts";
import { VILLAGE_NOOKS } from "./areas/village/nooks.ts";
import type { NookTown } from "./nook-types.ts";

/** 図鑑に並べる順。 */
export const NOOK_TOWNS: NookTown[] = [MEADOW_NOOKS, BEACH_NOOKS, FESTIVAL_NOOKS, FIELD_NOOKS, FOREST_NOOKS, VILLAGE_NOOKS];
