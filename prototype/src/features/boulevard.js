// 大通りの信号の灯りと、横断歩道を渡る住人。色は町の車と同じ時計で決まる（signals.ts）。渡り方の決まりは crossing.ts。
// タイムトライアル（time-trial.ts）の時間合わせと最高記録も受け持つ。
import { createSignalView } from "../areas/meadow/boulevard-view.js";
import { TIME_TRIAL } from "../areas/meadow/time-trial.ts";
import { createWalkers, stepWalkers, walkerCircles } from "../crossing.ts";
import { openDrawer } from "../drawer.ts";
import { lightsAt } from "../signals.ts";
import { VillagerView } from "../villager-view.js";
import { VILLAGER_LOOKS } from "../villagers.ts";

// 住人は骨で動く形なので、遠くでは描かない。柱と灯りも同じ距離にする
const SEEN_METERS = 45;
// plain、ears、horn はモデルが灰色一色で、路面の上では昼でも影に見えるので使わない
const LOOKS = ["pajama", "armor"];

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
    ...view.traffic.circles, ...town.cars.flatMap((car) => car.circles), ...["bus", "tour-bus"].flatMap((id) => town.features.get(id)?.vehicles ?? []),
  ];

  const drawer = openDrawer(town.storage, "boulevard");
  const saved = drawer.read()?.best;
  let best = Number.isFinite(saved) && saved > 0 ? saved : null;
  let trial = null;

  function keepRecord() {
    const board = town.boards[0];
    if (board.mission.title === TIME_TRIAL.title && board.play) {
      trial = board.play;
      trial.best = best;
      // バスに乗っている間は遊びが進まず、途中からの再開では0から数え直すので、残り時間から出す
      trial.elapsed = board.seconds - board.timeLeft;
    }
    if (!trial?.time) return;
    if (best === null || trial.time < best) {
      best = trial.time;
      drawer.write({ best });
    }
    trial = null;
  }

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
    get every() { return walkers.some(seen) || junctions.some(seen) ? 0 : 1 / 15; },
    walkers,
    // 町の車と住人がよける。solids には入れない。入れると、利用者の車が跳び越せずにぶつかる
    get vehicles() { return walkerCircles(walkers); },
    get moving() { return figures?.map(({ object }) => object) ?? []; },
    step(dt, { indoors, paused }) {
      if (indoors || paused) return;
      keepRecord();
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
