// 水車の里の隠れた場所。花畑、茶畑、粉屋の近くと南東の草はらに、方角を分けて置く。座標は町の中心が原点。
import { nook, type NookTown } from "../../nook-types.ts";

export const VILLAGE_NOOKS: NookTown = {
  id: "village",
  name: "水車の里",
  places: [
    nook("village-basket", -19, -37, "花つみのひと休み", "つんだお花が、かごにいっぱい。", "花畑の、西どなり"),
    nook("village-tea", -37, 21, "茶畑の縁台", "湯のみがふたつ、ほかほかしてた。", "茶畑より南の、はしのほう"),
    nook("village-flour", -3, -11.5, "まっ白足あとの物置", "粉の足あとが、ぽつぽつ続いてた。", "水車小屋の、うしろ側"),
    nook("village-eggs", 31, 30, "たまごのお昼寝かご", "まだら模様のたまごが、三つ。", "南東の草はらの、ベンチより東"),
  ],
  rewards: [{ count: 4, gift: "nook-teatray" }],
};
