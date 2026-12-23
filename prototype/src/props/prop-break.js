// 車がぶつかった町の小物を、倒す、飛ばす、崩す。動かし方と生え直し（元に戻る動き）は植物と同じ。
import { PROP_STYLES } from "../breaking.js";
import { PlantBreak } from "./plant-break.js";

const PASTELS = ["#ff8fa3", "#ffd65c", "#8fc9ea", "#b7a1e0", "#9ad17f"];
const WOODS = ["#c58f5e", "#a06f47"];
const STRAW = { colors: ["#e8c96a", "#d9b44e", "#f3dc93"], stretch: [2, 0.35, 1], size: 0.14 };

// 種類ごとに飛ばす粒。高さと、Debris の emit の指定
export const BURSTS = {
  table: [[1, { shape: "chunk", colors: ["#f6a83f", "#ffffff", "#f3a6b4"], count: 6, size: 0.14, speed: 3 }]],
  parasol: [[1.8, { colors: ["#fffaf0", "#f28b82"], count: 8 }]],
  castle: [[0.5, { shape: "chunk", colors: ["#f4dca8", "#ecd099"], count: 18, size: 0.11, up: 3, life: 1.3 }]],
  campfire: [
    [0.3, { shape: "chunk", colors: WOODS, count: 6, size: 0.09, stretch: [0.8, 0.8, 4], speed: 3 }],
    [0.15, { shape: "chunk", colors: ["#c9c4ba", "#b7b2a8"], count: 7, size: 0.11 }],
  ],
  tub: [[0.7, { colors: PASTELS, count: 16, size: 0.2, up: 3.5 }], [0.3, { shape: "chunk", colors: ["#a06f47"], count: 3, size: 0.1 }]],
  balloons: [[0.3, { colors: PASTELS, count: 8 }]],
  cart: [[0.8, { shape: "chunk", colors: ["#ffd65c", ...WOODS], count: 8, size: 0.13, speed: 2.5 }]],
  signboard: [[1.3, { shape: "chunk", colors: WOODS, count: 6, size: 0.1, stretch: [2.5, 0.6, 1] }]],
  desk: [[0.8, { colors: ["#fffaf0"], count: 8, size: 0.18 }], [0.7, { shape: "chunk", colors: ["#e2604f", "#8fc9ea"], count: 2 }]],
  pile: [[0.6, { ...STRAW, count: 36, radius: 0.8, up: 3.5, life: 2 }]],
  flag: [[0.9, { colors: ["#ff9a5c"], count: 5 }]],
};

export class PropBreak extends PlantBreak {
  /**
   * 倒れ方を物理に任せるときに入れる（features/loose.js）。(plant, event) を受け取り、
   * 毎コマ見た目を合わせる follow と、元に戻るときの release を返す。任せない種類には null を返す。
   * @type {(plant: any, event: any) => ({ follow: () => void, release: () => void } | null)}
   */
  toss = () => null;

  broke(event) {
    super.broke(event);
    const plant = this.plants.get(event.id);
    if (plant) plant.tossed = this.toss(plant, event);
  }

  restored(id) {
    const plant = this.plants.get(id);
    plant?.tossed?.release();
    if (plant) plant.tossed = null;
    super.restored(id);
  }

  pose(plant) {
    if (!plant.tossed) return super.pose(plant);
    plant.tossed.follow();
    return true;
  }

  get styles() {
    return PROP_STYLES;
  }

  /** views は { area, detail } の並び。小物の id にはエリアの名前を付けて、当たり判定の id とそろえる。 */
  collect(views) {
    return new Map(views.flatMap(({ area, detail }) => [
      ...[...(detail.userData.props ?? [])].map(([id, thing]) => [`${area.id}:${id}`, thing]),
      // 花の桶と風船の束は、植物と同じ並びに置かれている
      ...(detail.userData.plants ?? []),
    ]));
  }

  listen(destruction) {
    destruction.register(Object.keys(this.styles), {
      broke: (event) => this.broke(event), restored: ({ id }) => this.restored(id),
    });
  }

  scatter({ kind, straw }, { x, z }, direction) {
    const push = { x: direction.x * 2, z: direction.z * 2 };
    const emit = (height, options) => this.debris.emit({ x, y: height, z }, { push, ...options });
    for (const [height, options] of BURSTS[kind] ?? []) emit(height, options);
    if (straw && kind !== "pile") emit(0.5, { ...STRAW, count: 8 });
  }
}
