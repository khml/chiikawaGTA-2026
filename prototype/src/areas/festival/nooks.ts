// お祭り広場の隠れた場所。にぎわいの裏側になる観覧車のうしろと、遊歩道の外のすみに置く。座標は町の中心が原点。
import { nook, type NookTown } from "../../nook-types.ts";

export const FESTIVAL_NOOKS: NookTown = {
  id: "festival",
  name: "お祭り広場",
  places: [
    nook("festival-costume", 33, 4, "出番まちの衣装箱", "ぴかぴかの帽子が、出番を待ってる。", "観覧車の、うしろ側"),
    nook("festival-lanterns", -34, -33.5, "ちょうちんの休み場", "小さなちょうちんが、ひと休み中。", "北西のすみ、遊歩道のさらに外"),
    nook("festival-balloons", -34, 33, "風船のかくれんぼ", "迷子の風船が、なかよく集まってた。", "南西のすみ、遊歩道のさらに外"),
    nook("festival-snack", 34, -33, "ないしょのおやつ席", "ふたり分のおやつが、待っていた。", "北東のすみの、静かなところ"),
  ],
  rewards: [{ count: 4, gift: "nook-ferris" }],
};
