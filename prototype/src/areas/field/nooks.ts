// 草むしりの野原の隠れた場所。牧場、迷路、林のかげに、四すみの方角へ分けて置く。座標は町の中心が原点。
import { nook, type NookTown } from "../../nook-types.ts";

export const FIELD_NOOKS: NookTown = {
  id: "field",
  name: "草むしりの野原",
  places: [
    nook("field-acorns", -34, -33, "どんぐりの集会所", "どんぐりが、輪になって相談中。", "北西の、大きな木のもっと奥"),
    nook("field-milk", 34, -15, "牧場のミルク置き場", "ミルクの缶が、ぴかぴか並んでる。", "牧場の柵の、北側"),
    nook("field-crown", 30, 31, "花かんむりの切り株", "編みかけのかんむりが、置いてあった。", "迷路の、東どなり"),
    nook("field-straw", -37, 28, "草あみの小さなお家", "ちいさな屋根の下は、いいにおい。", "南西の草はらの、ずっと奥"),
  ],
  rewards: [{ count: 4, gift: "nook-hayseat" }],
};
