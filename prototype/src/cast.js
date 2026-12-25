// 登場するキャラクターと住人。
import { VILLAGER_LOOKS } from "./villagers.ts";
import { ARMOR_VOICE, RESIDENT_VOICES } from "./voices.ts";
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

// top は頭の上に荷物を載せる高さ、mood は自由行動の性格（party.ts の Stroll を参照）
export const CAST = [
  { name: "ちいかわ", data: chiikawa, x: 0, z: 0, top: 1.25, mood: { rest: 5, run: 0.1, hop: 0.05 } },
  { name: "ハチワレ", data: hachiware, x: -1.1, z: -0.3, top: 1.25, mood: { rest: 3.5, run: 0.3, hop: 0.12 } },
  { name: "うさぎ", data: usagi, x: 1.1, z: -0.3, top: 1.55, mood: { rest: 1.5, run: 0.8, hop: 0.6 } },
  { name: "モモンガ", data: momonga, x: -2.1, z: -0.6, top: 1.4, mood: { rest: 3, run: 0.5, hop: 0.25 } },
];

// bubbleHeight は吹き出しの高さ。丸い住人より背が高い姿だけ指定する
const LOOKS = {
  ears: { data: villagerEars },
  gourmet: { data: villagerGourmet, voice: RESIDENT_VOICES.gourmet },
  armor: { data: villagerArmor, bubbleHeight: 1.78, voice: ARMOR_VOICE },
  cook: { data: villagerCook, bubbleHeight: 1.55, voice: RESIDENT_VOICES.cook },
  horn: { data: villagerHorn },
  explorer: { data: villagerExplorer, voice: RESIDENT_VOICES.explorer },
  pajama: { data: villagerPajama },
  bookseller: { data: villagerBookseller, bubbleHeight: 1.5, voice: RESIDENT_VOICES.bookseller },
  plain: { data: villagerPlain },
  // 形は歩く住人と同じで、帽子の色で見分ける
  innkeeper: { data: villagerEars, voice: RESIDENT_VOICES.innkeeper, hat: "#5d8fd6" },
  bellkeeper: { data: villagerPlain, voice: RESIDENT_VOICES.bellkeeper, hat: "#e0604c" },
  hutkeeper: { data: villagerHorn, voice: RESIDENT_VOICES.hutkeeper, hat: "#4f8a5c" },
  grower: { data: villagerPlain, voice: RESIDENT_VOICES.grower, hat: "#f28cb1" },
  miller: { data: villagerPlain, voice: RESIDENT_VOICES.miller, hat: "#f1ead8" },
  shipwright: { data: villagerHorn, voice: RESIDENT_VOICES.shipwright, hat: "#2f6f86" },
  farmer: { data: villagerEars, voice: RESIDENT_VOICES.farmer, hat: "#8fbf5a" },
};

export const VILLAGERS = VILLAGER_LOOKS.map((name) => LOOKS[name]);
