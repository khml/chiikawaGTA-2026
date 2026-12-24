// 海辺の隠れた場所。岬の先と砂丘、道から遠い北の草はらに、方角を分けて置く。座標は町の中心が原点。
import { nook, type NookTown } from "../../nook-types.ts";

export const BEACH_NOOKS: NookTown = {
  id: "beach",
  name: "海辺",
  places: [
    nook("beach-shells", -47, 40, "岬の貝がら屋さん", "貝がらが、お店みたいに並んでる。", "とうだいより西、岬の先っぽ"),
    nook("beach-hammock", -39.5, -37, "木かげのハンモック", "ゆらゆら、お昼寝の順番待ち。", "北西の草はら、道からずっと奥"),
    nook("beach-letter", 34, -46, "流木のお手紙屋", "小びんの手紙が、そっと眠ってる。", "北東の草はらの、いちばん奥のほう"),
    nook("beach-crab", 48, 4, "砂丘のかにのお家", "小さなかにが、お留守番していた。", "東の浜の、小舟より北の砂の上"),
  ],
  rewards: [{ count: 4, gift: "nook-bottleboat" }],
};
