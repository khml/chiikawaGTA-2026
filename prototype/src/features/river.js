// 山のふもとから海までの川。長いので、近づいた所から少しずつ作り、離れた所は隠す。
import { InkMaterial } from "../materials.js";
import { canal } from "../areas/village/area.ts";
import { createBridge, createBrook, createJetty, createStretch } from "../props/river.js";
import { BRIDGE, LANDINGS, onRiver, RIVER } from "../river.ts";

const STRETCH = 26;
// 霧で見えなくなる手前で作る（camera.js の霧は120mで消える）
const BUILD_WITHIN = 85;
const SHOW_WITHIN = 100;

export function create(town) {
  if (!town.world.river) return { id: "river" };
  const count = Math.ceil(RIVER.length / STRETCH);
  const village = town.world.areas.find(({ id }) => id === "village");
  /** 水車の里の水路が、囲いの外へ出る所。 */
  const outlet = village && { x: village.center.x + canal.to - 0.5, z: village.center.z + canal.z };
  const nearBrook = ({ x, z }) => outlet && x > outlet.x && Math.abs(z - outlet.z) < 5;
  const nearJetty = ({ x, z }) => LANDINGS.some(({ to }) => Math.hypot(x - to.x, z - to.z) < 3);
  /** 川の区切り、橋、桟橋。make は1つずつ呼ぶ。まとめて作ると、その間は画面が止まる。 */
  const pieces = [
    { ...BRIDGE, make: createBridge },
    ...Array.from({ length: count }, (_, i) => {
      const [from, to] = [i * STRETCH, Math.min(RIVER.length, (i + 1) * STRETCH)];
      return { ...onRiver((from + to) / 2), make: () => createStretch(from, to, (p) => nearJetty(p) || nearBrook(p)) };
    }),
    ...LANDINGS.map((landing) => ({ ...landing.to, make: () => createJetty(landing) })),
    ...(outlet ? [{ ...outlet, make: () => createBrook(outlet) }] : []),
  ].map(({ x, z, make }) => ({ x, z, make, group: null }));

  /** 橋の、ふつうの絵と透けた絵の組。橋の絵は町のほかの物と分け合っているので、写しを透けさせる。 */
  let looks = null;
  const lines = [];
  let thin = false;
  const bridge = pieces[0];

  /** 橋の下をくぐる間は、乗っている舟が見えるように橋を透かす。 */
  function seeThroughBridge(on) {
    if (on === thin || !bridge.group) return;
    thin = on;
    if (!looks) {
      looks = [];
      bridge.group.traverse((o) => {
        if (!o.material) return;
        if (o.material instanceof InkMaterial) return lines.push(o);
        const clear = Object.assign(o.material.clone(), { transparent: true, opacity: 0.22, depthWrite: false });
        looks.push({ o, solid: o.material, clear });
      });
    }
    // 透けた板の向こうに輪郭だけ残ると、舟より目立つ
    for (const line of lines) line.visible = !on;
    for (const { o, solid, clear } of looks) o.material = on ? clear : solid;
  }

  return {
    id: "river",
    every: 1 / 15,
    pieces,
    step() {
      const { x, z } = town.leader.position;
      const afloat = ["boat", "ferry"].some((id) => town.features.get(id)?.riding);
      seeThroughBridge(afloat && Math.hypot(x - BRIDGE.x, z - BRIDGE.z) < BRIDGE.half + 6);
      const far = (piece) => Math.hypot(piece.x - x, piece.z - z);
      for (const piece of pieces) if (piece.group) piece.group.visible = far(piece) < SHOW_WITHIN;
      const next = pieces.filter((piece) => !piece.group && far(piece) < BUILD_WITHIN).sort((a, b) => far(a) - far(b))[0];
      if (!next) return;
      next.group = next.make();
      town.scene.add(next.group);
    },
  };
}
