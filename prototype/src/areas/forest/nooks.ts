// 大きな森の隠れた場所。木の上の家、光るきのこの谷、泉の近くと北東の奥に、方角を分けて置く。座標は町の中心が原点。
import { nook, type NookTown } from "../../nook-types.ts";

export const FOREST_NOOKS: NookTown = {
  id: "forest",
  name: "大きな森",
  places: [
    nook("forest-post", -45, -25.5, "葉っぱのゆうびん箱", "葉っぱのお便りが、届いていた。", "木の上の家の、北のほう"),
    nook("forest-moss", -38.5, 30, "こけのおふとん", "ふかふかの苔が、だれかを待ってる。", "光るきのこの谷の、北がわ"),
    nook("forest-dew", 45.5, 20, "しずくの水飲み場", "どんぐりのコップが、並んでる。", "泉の北の、木のあいだ"),
    nook("forest-swing", 33, -38.5, "つるのぶらんこ", "風にゆれて、きいと鳴った。", "北東の大きな木と木のあいだ"),
  ],
  rewards: [{ count: 4, gift: "nook-stumplamp" }],
};
