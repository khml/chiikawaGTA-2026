// #bench= に測り方の名前（bench-plan.ts の PLANS）があるときだけ動く。操作なしで場面を回って速さを測り、画面写真1枚に収まる結果を出す。結果は外へ送らない。
import {
  DEADLINE_SECONDS, FOOT_PIXELS, headOf, memoryStorage, PLANS, ROW_PIXELS, Run, SCENE_SECONDS, textOf,
} from "./bench-plan.ts";
import { NIGHT_TIME } from "./daytime.ts";
import { doorOf } from "./areas/meadow/tower.ts";
import { createStartup } from "./meter.js";
import { LEVELS } from "./quality.ts";
import { openStorage, useStorage } from "./shop.ts";

const DISTANCE = 7;
const PITCH = 0.32;
const DRIVE_METERS_PER_SECOND = 7;
const DRIVE_FROM = 20;
const QUALITY_KEY = "chiikawa-town:quality";

/** 数秒ごとに町を移るので、着いた知らせなどを出すと、前の場面の町の名前が残って見える。 */
const STYLE = `
#toast { display: none; }
#bench-cover { position: fixed; inset: 0; z-index: 101; touch-action: none; }
#bench-progress { position: absolute; left: 50%; top: calc(env(safe-area-inset-top) + 4px); transform: translateX(-50%); width: max-content; max-width: 96vw; padding: 4px 10px; border-radius: 8px; font-size: 12px; line-height: 1.4; text-align: center; color: #fff; background: #000b; white-space: pre-line; }
#bench-result { position: fixed; inset: 0; z-index: 101; overflow: auto; background: #fff; color: #111; font: 12px/1.4 system-ui, sans-serif; }
#bench-page { width: max-content; margin: 0 auto; padding: 6px 8px; }
#bench-page p { margin: 0; }
#bench-tables { display: flex; gap: 16px; align-items: flex-start; margin-top: 4px; }
#bench-result table { border-collapse: collapse; font-variant-numeric: tabular-nums; }
#bench-result :is(th, td) { height: ${ROW_PIXELS}px; padding: 0 4px; border-bottom: 1px solid #ddd; text-align: right; white-space: nowrap; line-height: 1; }
#bench-result :is(th, td):first-child { text-align: left; }
#bench-foot { display: flex; align-items: center; gap: 8px; height: ${FOOT_PIXELS}px; }
#bench-foot button { font: inherit; font-weight: 700; min-height: 44px; padding: 0 16px; border: 2px solid #333; border-radius: 8px; background: #fff3b8; color: inherit; }
#bench-foot span { max-width: 220px; }
`;

const add = (tag, parent, text = "", properties = {}) => {
  const element = Object.assign(parent.appendChild(document.createElement(tag)), properties);
  if (text) element.textContent = text;
  return element;
};

/** http で配ると navigator.clipboard が無いので、古い方法も試す。 */
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const box = add("textarea", document.body, "", { value: text, readOnly: true });
    box.style.cssText = "position:fixed;top:0;opacity:0";
    box.select();
    box.setSelectionRange(0, text.length);
    const copied = document.execCommand("copy");
    box.remove();
    return copied;
  }
}

// zoom は行の高さを丸めるので、画面ちょうどを狙うと数pxはみ出す
const SPARE_PIXELS = 4;

/** 画面より大きければ、全部が1枚に写るまで縮める。transform で縮めると、元の大きさの分のスクロールが残る。 */
function fit(page) {
  page.style.zoom = "";
  const scale = Math.min(1, (innerWidth - SPARE_PIXELS) / page.offsetWidth, (innerHeight - SPARE_PIXELS) / page.offsetHeight);
  if (scale < 1) page.style.zoom = String(scale);
}

function showResult(plan, report) {
  const box = add("div", document.body, "", { id: "bench-result" });
  const page = add("div", box, "", { id: "bench-page" });
  for (const line of [...headOf(report), ...report.notes]) add("p", page, line);
  const tables = add("div", page, "", { id: "bench-tables" });
  const foot = add("div", page, "", { id: "bench-foot" });
  const button = add("button", foot, "結果を写す", { type: "button" });
  const said = add("span", foot, "画面写真1枚で送れます");
  said.setAttribute("role", "status");
  button.addEventListener("click", async () => {
    said.textContent = (await copy(textOf(plan, report))) ? "写しました。貼り付けて送れます" : "写せませんでした。画面写真を撮ってください";
  });

  const rows = plan.rowsOf(plan.scenes, report.results);
  function lay() {
    // 横に持つと縦が足りないので、表を2つに分けて並べる
    const columns = innerWidth > innerHeight ? 2 : 1;
    const size = Math.ceil(rows.length / columns);
    tables.replaceChildren();
    for (let c = 0; c < columns; c++) {
      const table = add("table", tables);
      const head = add("tr", table);
      for (const name of plan.columns) add("th", head, name);
      for (const row of rows.slice(c * size, (c + 1) * size)) {
        const line = add("tr", table);
        for (const value of row) add("td", line, value);
      }
    }
    fit(page);
  }
  lay();
  addEventListener("resize", lay);
}

/** 道の点をたどって、始まりから meters だけ進んだ所。端まで行ったら折り返す。 */
function along(points, meters) {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let left = meters % (total * 2);
  const back = left > total;
  if (back) left = total * 2 - left;
  let i = 0;
  while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
  const [a, b] = [points[i], points[i + 1]];
  const t = Math.min(1, left / lengths[i]);
  const heading = Math.atan2(b.x - a.x, b.z - a.z) + (back ? Math.PI : 0);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading };
}

/** 場面の場所、時刻、天気にする。返す関数は、運転中に車を道なりに進める。 */
function enter(scene, game, crew) {
  const mountain = game.features.get("mountain");
  mountain?.close?.();
  const tower = game.features.get("tower");
  // 上にいるまま動かすと、降りたときに視点が昇る前へ戻り、次の場面の向きが変わる
  if (tower?.aloft) tower.target(tower.ground).use();
  if (crew.driving) {
    crew.driving.state.speed = 0;
    crew.getOff();
  }
  const area = game.areas.find(({ id }) => id === scene.area);
  const road = area.roads[0].points;
  const [x, z] = scene.at ?? [road[DRIVE_FROM].x, road[DRIVE_FROM].z];
  const [tx, tz] = scene.look ?? [area.center.x, area.center.z];
  const weather = game.features.get("weather");
  // 測る日の季節で景色が変わらないようにする
  weather.choose(scene.season ?? "summer");
  weather.leaveOut(scene.bare ?? []);
  weather.set(scene.sky ?? "sunny");
  game.clock.set(scene.night ? NIGHT_TIME : 0);
  game.characters.forEach((c, i) => c.position.set(x + (i % 2) * 0.9, 0, z + (i >> 1) * 0.9));
  Object.assign(game.view, { yaw: scene.yaw ?? Math.atan2(x - tx, z - tz), pitch: PITCH, distance: DISTANCE, target: null });
  if (scene.deck) tower.target(doorOf(area.outskirts.reserved.tower)).use();
  if (scene.scope) mountain.target({ x, z, indoors: false }).use();
  if (!scene.driving) return null;

  const car = game.cars[0];
  const path = road.slice(DRIVE_FROM);
  let meters = 0;
  const drive = (seconds) => {
    meters += DRIVE_METERS_PER_SECOND * seconds;
    Object.assign(car.state, { ...along(path, meters), speed: DRIVE_METERS_PER_SECOND, steer: 0 });
  };
  drive(0);
  car.place();
  crew.getIn(car);
  game.view.yaw = car.state.heading + Math.PI;
  return drive;
}

/**
 * 起動の前に呼ぶ。進み具合の記録は、町を作る前に、その場限りの入れ物へ替える。
 * 記録を読まないのは、買った物や途中の依頼によって場面が変わったり町が止まったりしないようにするため。
 * 画質の記憶だけは読んで写す。起動と描き方を、この端末でふだん遊ぶときと同じにする。
 * kind は、場面の組。seconds は1場面の秒数を短くしたいときの指定。
 */
export function createBench(kind, seconds) {
  const plan = PLANS[kind];
  const { scenes } = plan;
  const real = openStorage();
  let remembered = null;
  try {
    remembered = real?.getItem(QUALITY_KEY) ?? null;
  } catch {}
  useStorage(memoryStorage({ [QUALITY_KEY]: remembered }));

  /** 画面を隠していた時刻の控え。 */
  let hiddenAt = document.hidden ? performance.now() : null;
  let hidden = document.hidden ? 1 : 0;
  let away = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      hiddenAt ??= performance.now();
      hidden++;
    } else if (hiddenAt !== null) {
      away += (performance.now() - hiddenAt) / 1000;
      hiddenAt = null;
    }
  });

  let onFrame = (/** @type {number} */ elapsed) => {};
  let startup;
  let renderer;
  let drawn;
  let quality;

  return {
    /** meter.js の createMeter と同じく、描き方が決まったら呼び、返る関数へ1コマの秒数を渡す。 */
    meter(name, counts, level) {
      [renderer, drawn, quality] = [name === "webgpu" ? "WebGPU" : "WebGL", counts, level];
      startup = createStartup();
      return (elapsed) => {
        startup.frame();
        onFrame(elapsed);
      };
    },

    /** 遊び始められるようになったら呼ぶ。 */
    async run(game, crew, frames) {
      const { level: startLevel, coarse } = quality;
      const startupTimes = startup.read();
      const hiddenAtBoot = hidden;
      add("style", document.head, STYLE);
      const cover = add("div", document.body, "", { id: "bench-cover" });
      const progress = add("output", cover, "支度しています…\n画面は消さずに、そのままお待ちください", { id: "bench-progress" });
      // 支度は一度に行うと長く止まるので、先に案内を出す
      await frames.next();
      await frames.next();
      // 町を少しずつ作る途中の重さを、場面の速さに混ぜない
      frames.prepareAll();

      const now = () => performance.now() / 1000;
      const run = new Run(scenes.length, now(), { deadline: DEADLINE_SECONDS + away, most: seconds || SCENE_SECONDS });
      let drive = null;
      let seen = away;
      let shown = "";

      /**
       * 画質は下がるだけなので、前の場面で下げた段階を持ち越すと、後の場面ほど軽く測れてしまう。
       * 場面ごとに、始めの段階へ戻す。
       */
      function begin() {
        if (!quality.pinned) quality.restore({ level: startLevel, coarse });
        quality.reset();
        const scene = scenes[run.index];
        if (!plan.adapts) leaveOut(scene);
        if (scene.draws) quality.apply(scene.draws);
        drive = enter(scene, game, crew);
      }

      /** 比べる間に画質が変わると、抜いた仕事の分か画質の分か分からないので、段階を固定する。 */
      function leaveOut({ without, level = LEVELS.length - 1, coarse }) {
        quality.pin(level, coarse);
        frames.without = without;
      }

      const measuring = new Promise((done, failed) => {
        begin();
        const step = (elapsed) => {
          if (document.hidden) return;
          if (away !== seen) {
            run.redo(now(), away - seen);
            seen = away;
            return begin();
          }
          drive?.(Math.min(elapsed, 0.1));
          const moved = run.frame(now(), { seconds: elapsed, calls: drawn.calls, triangles: drawn.triangles, level: quality.level, spent: { ...frames.spent } });
          if (run.done) {
            onFrame = () => {};
            return done(undefined);
          }
          if (moved) begin();
          // 移った直後の重いコマは、画質の判断に入れない
          if (run.phase === "settle") quality.reset();
          const text = `測っています ${run.index + 1}/${scenes.length} ${scenes[run.index].name}　残り約${Math.ceil(run.remaining(now()))}秒\n画面は消さずに、そのままお待ちください`;
          if (text !== shown) progress.textContent = shown = text;
        };
        onFrame = (elapsed) => {
          try {
            step(elapsed);
          } catch (error) {
            onFrame = () => {};
            failed(error);
          }
        };
      });
      try {
        await measuring;
      } catch (error) {
        // 起動の画面はもう消えているので、ここで知らせないと「測っています」のまま待たせる
        progress.textContent = `測れませんでした。画面写真を撮ってください\n${error.message}`;
        throw error;
      }

      // 結果を読む間、端末を熱くしない
      frames.stop();
      cover.remove();
      const notes = [];
      if (hiddenAtBoot) notes.push("※起動の途中で画面が隠れたので、起動の時間は参考");
      if (hidden > hiddenAtBoot) {
        const names = [...run.redone].map((i) => scenes[i].name).join("、");
        notes.push(`※画面が隠れたので測り直した：${names}`);
      }
      showResult(plan, {
        taken: new Date().toLocaleString("ja-JP", { dateStyle: "short", timeStyle: "short" }),
        screen: `${innerWidth}×${innerHeight}・${devicePixelRatio}倍`,
        renderer, startLevel, startup: startupTimes, seconds: now(), results: run.results, notes,
      });
    },
  };
}
