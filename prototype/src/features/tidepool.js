// 岬の潮だまりで遊ぶ。歩いて近づいて、じっとすると生き物が見つかり、図鑑に残る。決まりは areas/beach/tidepool.ts。
import { POOLS } from "../areas/beach/cape.ts";
import { poolCreatures, tideModel } from "../areas/beach/cape-view.js";
import { tideOf, TidePools } from "../areas/beach/tidepool.ts";

const SHOW_SECONDS = 1.8;
const SUNK = -0.35;

export function create(town) {
  const beach = town.world.areas.find(({ id }) => id === "beach");
  if (!beach) return { id: "tidepool" };
  const { center } = beach;
  const pools = POOLS.map((pool) => ({ ...pool, x: pool.x + center.x, z: pool.z + center.z }));
  const rules = new TidePools(pools);
  const groups = pools.map((pool) => {
    const group = poolCreatures(pool);
    group.position.set(pool.x, 0, pool.z);
    town.scene.add(group);
    return group;
  });
  // 見つけるたびに作ると、捨てた形が GPU に残り続けるので、種類ごとに1つを使い回す
  const models = new Map();
  /** 頭の上に見せている { model, who, left }。 */
  let shown = null;
  let time = 0;

  function modelOf(id) {
    if (!models.has(id)) {
      const model = tideModel(id);
      model.scale.setScalar(1.4);
      models.set(id, model);
    }
    return models.get(id);
  }

  function find(id) {
    const isNew = town.features.get("field-guide").record(id);
    if (shown) town.scene.remove(shown.model);
    shown = { model: modelOf(id), who: town.leader, left: SHOW_SECONDS };
    town.scene.add(shown.model);
    town.listener.emit("pick");
    town.say(`「${tideOf(id).name}」を見つけた！${isNew ? " 図鑑に増えたよ" : ""}`);
  }

  return {
    id: "tidepool",
    rules,
    step(dt, { indoors, paused }) {
      if (paused || indoors) return;
      time += dt;
      const { leader } = town;
      const { x, z } = leader.position;
      const watcher = { x, z, speed: leader.speed, driving: Boolean(town.driving), flying: leader.flying };
      const event = rules.update(dt, watcher, town.night, town.features.get("field-guide").guide.found);
      if (event?.type === "found") find(event.id);
      // 車の中からは池が見えないので、知らせない
      if (event?.type === "hidden" && !town.driving) town.say("かくれちゃった。そっと歩こう");

      groups.forEach((group, i) => {
        const goal = rules.isHidden(i) ? SUNK : 0;
        group.position.y += (goal - group.position.y) * (1 - Math.exp(-12 * dt));
        group.visible = group.position.y > SUNK * 0.9;
      });
      if (!shown) return;
      shown.left -= dt;
      const at = shown.who.position;
      shown.model.position.set(at.x, at.y + 1.25 + 0.05 * Math.sin(time * 6), at.z);
      shown.model.rotation.y = time * 3;
      if (shown.left > 0) return;
      town.scene.remove(shown.model);
      shown = null;
    },
  };
}
