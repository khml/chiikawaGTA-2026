// 大通りの信号の灯りと、横断歩道を渡る住人。色は町の車と同じ時計で決まる（signals.ts）。渡り方の決まりは crossing.ts。
import { createSignalView } from "../areas/meadow/boulevard-view.js";
import { createWalkers, stepWalkers, walkerCircles } from "../crossing.ts";
import { lightsAt } from "../signals.ts";
import { VillagerView } from "../villager-view.js";
import { VILLAGER_LOOKS } from "../villagers.ts";

// 住人は骨で動く形なので、遠くでは描かない。柱と灯りも同じ距離にする
const SEEN_METERS = 45;
const LOOKS = ["plain", "ears"];

export function create(town) {
  const area = town.areas[0];
  if (!area.signals) return { id: "boulevard" };
  const view = town.views[0];
  const world = (p) => ({ ...p, x: p.x + area.center.x, z: p.z + area.center.z });
  const posts = area.outskirts.signalPosts.map(world);
  const junctions = area.signals.map((id) => area.nodes[id]);
  const walkers = createWalkers(area.nodes.north);

  // 起動を延ばさないよう、見た目は近づいてから作る
  let signals = null;
  let figures = null;

  const seen = (p) => Math.hypot(p.x - town.leader.position.x, p.z - town.leader.position.z) < SEEN_METERS;
  const vehicles = () => [
    ...view.traffic.circles, ...town.cars.flatMap((car) => car.circles), ...(town.features.get("bus")?.vehicles ?? []),
  ];

  function showWalkers(dt) {
    const near = walkers.some(seen);
    if (near) {
      figures ??= walkers.map((state, i) => {
        const figure = new VillagerView(state, town.villagerModels[VILLAGER_LOOKS.indexOf(LOOKS[i])], i, []);
        town.scene.add(figure.object);
        return figure;
      });
    }
    figures?.forEach((figure) => {
      figure.object.visible = near;
      if (near) figure.update(dt, town.night);
    });
  }

  return {
    id: "boulevard",
    walkers,
    // 町の車と住人がよける。solids には入れない。入れると、利用者の車が跳び越せずにぶつかる
    get vehicles() { return walkerCircles(walkers); },
    get moving() { return figures?.map(({ object }) => object) ?? []; },
    step(dt, { indoors, paused }) {
      if (indoors || paused) return;
      const { time } = view.traffic;
      // 町の車が動いていない間は、信号の時計も止まっている。離れたあとに描き残さないよう、見た目はいつも更新する
      if (town.near.includes(view)) stepWalkers(walkers, dt, time, vehicles, town.cars.map((car) => car.state));
      showWalkers(dt);
      const near = junctions.some(seen);
      if (near) signals ??= createSignalView(town.scene, posts);
      signals?.show(near, lightsAt(time));
    },
  };
}
