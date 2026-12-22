// 登場するキャラクターと住人。
import { ARMOR_VOICE } from "./voices.js";
import chiikawa from "../../assets/models/chiikawa.glb";
import hachiware from "../../assets/models/hachiware.glb";
import momonga from "../../assets/models/momonga.glb";
import usagi from "../../assets/models/usagi.glb";
import villagerArmor from "../../assets/models/villager_armor.glb";
import villagerBookseller from "../../assets/models/villager_bookseller.glb";
import villagerCook from "../../assets/models/villager_cook.glb";
import villagerEars from "../../assets/models/villager_ears.glb";
import villagerExplorer from "../../assets/models/villager_explorer.glb";
import villagerGourmet from "../../assets/models/villager_gourmet.glb";
import villagerHorn from "../../assets/models/villager_horn.glb";
import villagerPajama from "../../assets/models/villager_pajama.glb";
import villagerPlain from "../../assets/models/villager_plain.glb";

// top は頭の上に荷物を載せる高さ、mood は自由行動の性格（party.js の Stroll を参照）
export const CAST = [
  { name: "ちいかわ", data: chiikawa, x: 0, z: 0, top: 1.25, mood: { rest: 5, run: 0.1, hop: 0.05 } },
  { name: "ハチワレ", data: hachiware, x: -1.1, z: -0.3, top: 1.25, mood: { rest: 3.5, run: 0.3, hop: 0.12 } },
  { name: "うさぎ", data: usagi, x: 1.1, z: -0.3, top: 1.55, mood: { rest: 1.5, run: 0.8, hop: 0.6 } },
  { name: "モモンガ", data: momonga, x: -2.1, z: -0.6, top: 1.4, mood: { rest: 3, run: 0.5, hop: 0.25 } },
];

// 並び順は villagers.js の villagerLooks が使う。先頭の8つが草原に出る。
// bubbleHeight は吹き出しの高さ。丸い住人より背が高い姿だけ指定する
export const VILLAGERS = [
  { data: villagerEars },
  { data: villagerGourmet },
  { data: villagerArmor, bubbleHeight: 1.78, voice: ARMOR_VOICE },
  { data: villagerCook, bubbleHeight: 1.55 },
  { data: villagerHorn },
  { data: villagerExplorer },
  { data: villagerPajama },
  { data: villagerBookseller, bubbleHeight: 1.5 },
  { data: villagerPlain },
];
