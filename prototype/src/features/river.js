// 山のふもとから海までの川。長いので、近づいた所から少しずつ作り、離れた所は隠す。
import { createBridge, createJetty, createStretch } from "../props/river.js";
import { BRIDGE, LANDINGS, onRiver, RIVER } from "../river.ts";

const STRETCH = 26;
// 霧で見えなくなる手前で作る（camera.js の霧は120mで消える）
const BUILD_WITHIN = 85;
const SHOW_WITHIN = 100;

export function create(town) {
  if (!town.world.river) return { id: "river" };
  const count = Math.ceil(RIVER.length / STRETCH);
  const nearJetty = ({ x, z }) => LANDINGS.some(({ to }) => Math.hypot(x - to.x, z - to.z) < 3);
  /** 川の区切り、橋、桟橋。make は1つずつ呼ぶ。まとめて作ると、その間は画面が止まる。 */
  const pieces = [
    { ...BRIDGE, make: createBridge },
    ...Array.from({ length: count }, (_, i) => {
      const [from, to] = [i * STRETCH, Math.min(RIVER.length, (i + 1) * STRETCH)];
      return { ...onRiver((from + to) / 2), make: () => createStretch(from, to, nearJetty) };
    }),
    ...LANDINGS.map((landing) => ({ ...landing.to, make: () => createJetty(landing) })),
  ].map(({ x, z, make }) => ({ x, z, make, group: null }));

  return {
    id: "river",
    pieces,
    step() {
      const { x, z } = town.leader.position;
      const far = (piece) => Math.hypot(piece.x - x, piece.z - z);
      for (const piece of pieces) if (piece.group) piece.group.visible = far(piece) < SHOW_WITHIN;
      const next = pieces.filter((piece) => !piece.group && far(piece) < BUILD_WITHIN).sort((a, b) => far(a) - far(b))[0];
      if (!next) return;
      next.group = next.make();
      town.scene.add(next.group);
    },
  };
}
