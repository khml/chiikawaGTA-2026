// 画面を1回描くごとに、たまった時間の分だけ刻みを進め、刻みの間を補って描く。
import { FarCars } from "../car-far.js";
import { createGathering } from "../herd.js";
import { createMeter } from "../meter.js";
import { hideUnseen } from "../onstage.js";
import { Settling } from "../settling.ts";
import { Between, COARSE_TICK_SECONDS, Ticker, TICK_SECONDS } from "../ticks.ts";

const CAMERA_CLEARANCE = 2.6;
// 起動した直後は、どの物も初めて描くので遅い。画質は一度下げると戻さないので、落ち着くまで測らない
const SETTLE_SECONDS = 2;
// 1コマのうち、遠く用の粗い形を作るのに使ってよい時間
const COARSE_MILLISECONDS = 4;
// 1コマのうち、遠くの建物をまとめた形を作るのに使ってよい時間
const CLUSTER_MILLISECONDS = 2;
// 車は、前の地面を照らす明かりまで含める。転がっても収まる
const CAR_REACH = 8;
const PERSON_REACH = 4;

/**
 * @param {{
 *   town: Pick<import("./build.js").BuiltTown, "renderer" | "scene" | "camera" | "sun" | "sky" | "characters" | "cars">,
 *   around: import("./surroundings.ts").Surroundings, screens: import("./screens.ts").Screens, features: import("../features.ts").Features,
 *   parcel: import("three").Object3D, step: (dt: number) => void, quality: import("../quality.ts").Quality,
 *   drawing: ReturnType<typeof import("../drawing.js").createDrawing>, later: import("../piecemeal.ts").Later, measuring: boolean,
 *   bench: ReturnType<typeof import("../bench.js").createBench> | null,
 * }} parts
 */
export function startFrames({ town, around, screens, features, parcel, step, quality, drawing, later, measuring, bench }) {
  const { renderer, scene, camera, sun, sky, characters, cars } = town;
  const rendererName = /** @type {{ isWebGPUBackend?: boolean }} */ (renderer.backend).isWebGPUBackend ? "webgpu" : "webgl";
  const drawn = { get calls() { return renderer.info.render.drawCalls; }, get triangles() { return renderer.info.render.triangles; } };
  const meter = bench ? bench.meter(rendererName, drawn, quality) : measuring ? createMeter(rendererName, drawn, quality) : () => {};
  const gather = createGathering(camera, sun);
  const farCars = new FarCars((object) => drawing.join(object));
  scene.add(farCars.glows);
  const ticker = new Ticker();
  const between = new Between();
  const movingObjects = () => [camera, sun, sun.target, sky, parcel, ...characters.map(({ object }) => object), ...cars.map(({ object }) => object),
    ...around.near.flatMap((v) => [...v.cars, ...v.people].map(({ object }) => object)), ...features.moving];

  function takeTicks(elapsed, most) {
    ticker.seconds = quality.coarse && self.without !== "coarse" ? COARSE_TICK_SECONDS : TICK_SECONDS;
    if (elapsed > 0) {
      for (let ticks = ticker.take(elapsed, most); ticks > 0; ticks--) {
        between.remember(movingObjects());
        step(ticker.seconds);
      }
    } else {
      // 時間を止めて描く確認では、置き直したキャラにカメラを合わせるだけにする
      between.forget();
      step(0);
    }
  }

  /** お店やもようがえの画面に隠れない場所へ、キャラを寄せる。 */
  function makeRoom() {
    const panel = [screens.shop, screens.decor, screens.ramen, screens.notice, features.panel].find((o) => o?.open);
    if (panel) {
      const { left, top } = panel.box;
      const below = left < innerWidth * 0.2;
      camera.setViewOffset(innerWidth, innerHeight,
        below ? 0 : (innerWidth - left) / 2, below ? (innerHeight - top) / 2 : 0, innerWidth, innerHeight);
    } else if (camera.view?.enabled) camera.clearViewOffset();
  }

  const settling = new Settling();
  let previous;
  /** 前のコマで、後回しにした支度に使った秒数。 */
  let extra = 0;
  /** 次の1コマを描き終えるのを待っている人への知らせ。 */
  let waiting = [];
  let prepared = false;
  /** 1コマの内訳のミリ秒。 */
  const spent = { steps: 0, prepare: 0, draw: 0 };
  renderer.setAnimationLoop((now) => {
    const elapsed = (now - (previous ?? now)) / 1000;
    // 支度が終われば速くなるので、その分は描画の遅さに数えない
    if (settling.past(now / 1000, SETTLE_SECONDS)) quality.frame(elapsed - extra, spent.steps / 1000);
    previous = now;
    const share = settling.share(now / 1000, elapsed, later.works.length > 0);
    const started = performance.now();
    if (self.without !== "steps") takeTicks(elapsed, share.ticks);
    between.show(ticker.progress);
    // 走る車がカメラの目の前を通ると画面全体がふさがるので、その間だけ隠す
    for (const { object } of around.near.flatMap((v) => v.cars)) {
      object.visible = Math.hypot(object.position.x - camera.position.x, object.position.z - camera.position.z) > CAMERA_CLEARANCE;
    }
    const began = performance.now();
    spent.steps = began - started;
    // 顔の絵は画面に描くので、町を描く前に行う
    if (share.later) later.run(share.later);
    if (share.coarse || prepared) for (const view of around.near) view.nearby.look(camera.position, prepared ? Infinity : COARSE_MILLISECONDS);
    extra = (performance.now() - began) / 1000;
    makeRoom();
    let unseen = [];
    if (!screens.indoors.active) {
      farCars.look(camera, [cars, ...around.near.map((view) => view.cars)], prepared ? Infinity : undefined);
      const until = performance.now() + (prepared ? Infinity : share.coarse ? CLUSTER_MILLISECONDS : 0);
      for (const { clusters } of around.near) clusters.look(until);
      const { view, shade } = gather([...around.near, ...features.herded]);
      const bodies = (list) => list.map(({ object }) => object);
      unseen = [
        ...hideUnseen(bodies([...cars, ...around.near.flatMap((v) => v.cars)]), CAR_REACH, view, shade),
        ...hideUnseen(bodies(around.near.flatMap((v) => v.people)), PERSON_REACH, view, shade),
      ];
    }
    const ready = performance.now();
    spent.prepare = ready - began;
    drawing.draw(screens.indoors.active ? screens.indoors.scene : scene);
    // 後回しにした支度が残る間は、物がまだ増えるうえ、1コマの仕事も多い
    if (!later.works.length && !screens.indoors.active) drawing.ahead(now / 1000);
    for (const object of unseen) object.visible = true;
    spent.draw = performance.now() - ready;
    between.restore();
    meter(elapsed);
    waiting.splice(0).forEach((tell) => tell());
  });

  const self = {
    drawn, rendererName, spent,
    /** @type {import("../bench-plan.ts").Without | undefined} 速さを測る道具が、1つずつ抜いて比べる仕事。 */
    without: undefined,
    /**
     * 後回しにした支度を、すべて終える。確認の道具が、町のそろった姿を調べるのに使う。
     * 確認では数コマしか描かないので、遠く用の粗い形と遠い車の形も、このあとは待たずにそろえる。
     */
    prepareAll() {
      later.finish();
      prepared = true;
    },
    next: () => /** @type {Promise<void>} */ (new Promise((resolve) => waiting.push(resolve))),
    stop: () => renderer.setAnimationLoop(null),
    /** 描画の速さに左右されずに検査できるよう、時間だけを進める。 */
    advance(seconds) {
      for (let t = 0; t < seconds; t += TICK_SECONDS) {
        if (t + TICK_SECONDS >= seconds) features.hurry();
        step(TICK_SECONDS);
      }
      between.forget();
    },
  };
  return self;
}
