// くさはらグランプリの入口。町のゲームとは別のページにして、町の読み込みの重さを持ち込まない。
import * as THREE from "three";
import { WebGPURenderer } from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import chiikawa from "../../../assets/models/chiikawa.glb";
import usagi from "../../../assets/models/usagi.glb";
import hachiware from "../../../assets/models/hachiware.glb";
import momonga from "../../../assets/models/momonga.glb";
import { shadeUnlit } from "../materials.js";
import { Car } from "../car.js";
import { plainStyle } from "../car-types.ts";
import { Character } from "../character.js";
import { applyPose } from "../pose.js";
import { COURSES, createCourse } from "./course.ts";
import { driftLevel } from "./drive.ts";
import { createRace, lapOf, LAPS, rankOf, ranking, stepRace } from "./race.ts";
import { rivalInput, TEMPERS } from "./rival.ts";
import { buildScenery, LOOKS } from "./scenery.js";
import { createControls } from "./controls.js";
import { createItems, stepItems } from "./items.ts";
import { confetti, createItemViews, createSparks, createUmbrellas, snowfall, SPARK } from "./fx.js";
import { createSound } from "./sound.ts";
import { measureFrames, titleTime } from "./bench.ts";
import { showReport } from "./bench-report.js";
import { titleShown } from "./android.ts";
import { assist, easeSteer, viewYaw } from "./feel.ts";
import { LESSONS, itemsActive, lessonOf, startLessons, stepLessons } from "./tutorial.ts";

const STEP = 1 / 60;
const ITEM_NAMES = { acorn: "どんぐり", umbrella: "かさ" };
const MESSAGES = { hit: "いたっ！", blocked: "ふせいだ！" };
const ANDROID = location.origin === "https://appassets.androidplatform.net";
/** Androidではキーボードを接続していても画面の操作を残す。 */
const TOUCH = ANDROID || matchMedia("(pointer: coarse)").matches;
const LEARNED = "race:learned";
const HELP = "race:assist";
const read = (key) => {
  try {
    return storage?.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    storage?.setItem(key, value);
  } catch {
    // 残せなくても、開いている間は選んだとおりにする
  }
};
/** 相手が道具を持ってから使うまでの秒数。すぐ使うと、人が持っていることに気づけない。 */
const RIVAL_HOLD = 1.5;
/** 先頭が人の車。町のモデルをそのまま使う。 */
const ENTRIES = [
  { name: "ちいかわ", model: chiikawa, color: "#f7a8b8", type: "standard" },
  { name: "うさぎ", model: usagi, color: "#f9d977", type: "mame" },
  { name: "ハチワレ", model: hachiware, color: "#8cc6ee", type: "hayate" },
  { name: "モモンガ", model: momonga, color: "#c7aee8", type: "nohara" },
];

async function loadEntry(loader, { model, color, type }) {
  const data = /** @type {Uint8Array} */ (/** @type {unknown} */ (model));
  const gltf = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), "");
  const car = new Car(color, 0, 0, 0, false);
  car.setStyle({ ...plainStyle(), type });
  car.model.wheel.position.x = 0;
  const driver = new Character(type, gltf, 0, 0);
  driver.mixer.update(0);
  driver.object.position.set(0, 0.56, 0.05);
  car.object.add(driver.object);
  return { car, driver, lean: 0 };
}

const element = (id) => document.getElementById(id);
/** 保存を使えない設定では、触れた時点で例外になる。 */
const storage = (() => {
  try {
    return localStorage;
  } catch {
    return null;
  }
})();

async function start() {
  const asked = new URLSearchParams(location.hash.slice(1));
  let measuring = asked.has("bench");
  const renderer = new WebGPURenderer({ antialias: true });
  await renderer.init();
  shadeUnlit(renderer);
  renderer.shadowMap.enabled = true;
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 500);
  function frameTitle() {
    if (element("title").hidden) {
      camera.zoom = 1;
      camera.clearViewOffset();
      return;
    }
    const top = element("title").querySelector("h1").getBoundingClientRect().bottom;
    const bottom = element("howto").getBoundingClientRect().top;
    // 正面から見た4台の範囲は画面の高さに対して幅約0.7、高さ約0.4。説明と題字の間に余白を残す。
    const scale = Math.max(1, Math.min(innerHeight, innerWidth / 0.8, (bottom - top) / 0.45));
    camera.zoom = scale / innerHeight;
    const centerX = scale * 0.15;
    const centerY = innerHeight / 2 + scale * 0.14;
    camera.setViewOffset(innerWidth, innerHeight, centerX, centerY - (top + bottom) / 2, innerWidth, innerHeight);
  }

  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    frameTitle();
  };
  addEventListener("resize", resize);
  resize();
  const sun = new THREE.DirectionalLight("#fff2d8", 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, far: 90 });
  scene.add(new THREE.HemisphereLight("#ffffff", "#9a8c70", 1.7), sun, sun.target);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const entries = await Promise.all(ENTRIES.map((entry) => loadEntry(loader, entry)));
  for (const { car } of entries) scene.add(car.object);
  const umbrellas = createUmbrellas(entries.map(({ car }) => car));
  const sparks = createSparks(scene);
  const party = confetti(scene);
  const snow = snowfall(scene);
  const sound = createSound(storage);
  document.body.className = TOUCH ? "touch" : "keyed";
  let paused = false;
  let cancelled = false;
  const controls = createControls(() => !paused && !measuring && screen === "race" && element("result").hidden);
  const holding = ENTRIES.map(() => 0);
  const player = () => race.racers[0];
  let course, race, items, views, world, message, clock;
  /** title と select の間は、レースを進めない。 */
  let screen = "title";
  let autopilot = false;
  let lessons = null;
  let yaw = 0;
  let steer = 0;
  let helping = read(HELP) !== "off";

  function load(id, count = ENTRIES.length) {
    course = createCourse(COURSES.find((def) => def.id === id) ?? COURSES[0]);
    const look = LOOKS[course.id];
    scene.background = new THREE.Color(look.sky);
    scene.fog = new THREE.Fog(look.sky, 70, 280);
    if (world) scene.remove(world);
    world = new THREE.Group();
    world.add(buildScenery(course));
    scene.add(world);
    race = createRace(course, count);
    items = createItems(course, count);
    views = createItemViews(world, items, umbrellas);
    holding.fill(0);
    message = { text: "", left: 0 };
    clock = 0;
    yaw = player().kart.heading;
    steer = 0;
    lessons = null;
  }

  function show(next) {
    // 練習の1台やゴール後の順位を表題に持ち込まない
    if (next === "title") load(COURSES[0].id);
    screen = next;
    element("pause").hidden = !ANDROID || measuring || next !== "race";
    element("ui").hidden = next !== "race";
    element("title").hidden = next !== "title";
    element("select").hidden = next !== "select";
    frameTitle();
    element("result").hidden = true;
    element("keys").hidden = false;
    element("notice").textContent = "";
    element("lines").hidden = true;
    // 表題の後ろで、門の看板が題字に重ならないようにする
    world.getObjectByName("gate").visible = next === "race";
    element("coach").hidden = true;
    // 走っている間に Space や Enter が、前に押したボタンへ届かないようにする
    if (next === "race") /** @type {HTMLElement} */ (document.activeElement)?.blur();
    else element(next === "title" ? "begin" : "courses").closest("div").querySelector("button")?.focus();
  }

  function begin(id) {
    load(id);
    show("race");
    sound.play("count");
  }

  /** 練習は1人で走り、合図を待たせない。 */
  function practice() {
    load(COURSES[0].id, 1);
    show("race");
    race = { ...race, countdown: 0 };
    lessons = startLessons();
    // ダッシュした場所が包みの真上でも、説明を読む時間を取れるようにする
    for (const parcel of items.parcels) parcel.wait = 2;
    element("coach").hidden = false;
    lesson();
  }

  function lesson() {
    const now = lessonOf(lessons);
    element("step").textContent = now ? `れんしゅう ${lessons.index + 1}/${LESSONS.length}` : "できた！";
    element("lesson").textContent = now ? (TOUCH ? now.touch : now.keys) : "これで準備はばっちり。レースに出よう";
    element("leave").textContent = now ? (TOUCH ? "とばす" : "とばす（Esc）") : "コースを選ぶ";
    if (!now) {
      write(LEARNED, "yes");
      element("leave").focus();
    }
  }

  /** 進む前と後を比べて、人の車に起きた音を鳴らす。 */
  function cues(before, mine) {
    if (before.countdown > 0 && Math.ceil(race.countdown) < Math.ceil(before.countdown)) sound.play(race.countdown > 0 ? "count" : "go");
    if (mine.kart.boost === 0 && player().kart.boost > 0) sound.play("dash");
    if (mine.finished === null && player().finished !== null) sound.play("goal");
  }

  function update(dt, raw) {
    const mine = player();
    const before = race;
    steer = easeSteer(steer, raw.steer, dt);
    const eased = { ...raw, steer };
    const input = helping && race.countdown === 0 ? assist(eased, mine.kart, course) : eased;
    race = stepRace(race, race.racers.map((racer, i) => {
      // ゴールしたあとは、自分の車も相手と同じ操作で走り続ける
      if (i === 0 && racer.finished === null) return autopilot ? rivalInput(racer.kart, course, { lane: 0, pace: 0.95 }) : input;
      return rivalInput(racer.kart, course, TEMPERS[(i + TEMPERS.length - 1) % TEMPERS.length], racer.distance - mine.distance);
    }), dt);
    cues(before, mine);
    yaw = viewYaw(yaw, player().kart, course, dt);
    // 練習は何周でも走れるように、進んだ距離をためない
    if (lessons) race.racers[0].distance = Math.min(race.racers[0].distance, course.length);
    clock += dt;
    message.left -= dt;
    if (race.countdown > 0) return;
    if (!lessons || itemsActive(lessons)) updateItems(dt, input.item);
    if (!lessons || !lessonOf(lessons)) return;
    const { kart } = player();
    const at = lessons.index;
    lessons = stepLessons(lessons, { steer: eased.steer, drifting: kart.drift !== 0, level: driftLevel(kart.charge), boost: kart.boost, held: items.held[0] !== null }, dt);
    if (lessons.index !== at) {
      sound.play("item");
      lesson();
    }
  }

  function updateItems(dt, useItem) {
    const use = holding.map((_, i) => {
      holding[i] = items.held[i] ? holding[i] + dt : 0;
      return i === 0 && player().finished === null ? Boolean(useItem) : holding[i] > RIVAL_HOLD;
    });
    const stepped = stepItems(items, race.racers.map(({ kart }) => kart), use, course, dt, Math.random);
    items = stepped.items;
    race = { ...race, racers: race.racers.map((racer, i) => ({ ...racer, kart: stepped.karts[i] })) };
    for (const { kind, racer } of stepped.events) {
      if (racer !== 0) continue;
      if (MESSAGES[kind]) message = { text: MESSAGES[kind], left: 1.2 };
      if (kind === "hit" || kind === "blocked") sound.play("hit");
      if (kind === "got" || kind === "opened" || kind === "threw") sound.play("item");
    }
  }

  function hud() {
    const mine = player();
    element("rank").textContent = `${rankOf(race, 0)}位`;
    element("lap").textContent = `${lapOf(race, mine)}/${LAPS}しゅう`;
    element("time").textContent = (mine.finished ?? race.time).toFixed(2);
    const dashing = mine.kart.boost > 0;
    element("notice").textContent = race.countdown > 0 ? String(Math.ceil(race.countdown))
      : mine.finished !== null ? "" : race.time < 0.8 && !lessons ? "スタート！" : message.left > 0 ? message.text : mine.kart.y > 0 ? "ジャンプ！" : dashing ? "ダッシュ！" : "";
    element("lines").hidden = !dashing;
    element("item").textContent = `${ITEM_NAMES[items.held[0]] ?? "―"}${TOUCH ? "" : "（E）"}`;
    element("place-lap").hidden = Boolean(lessons);
    const result = element("result");
    if (mine.finished === null || !result.hidden) return;
    result.hidden = false;
    element("pause").hidden = true;
    element("keys").hidden = true;
    element("again").focus();
    element("place").textContent = `${rankOf(race, 0)}位でゴール！`;
    element("order").replaceChildren(...ranking(race).map((i) => {
      const { finished } = race.racers[i];
      return Object.assign(document.createElement("li"), { textContent: `${ENTRIES[i].name}${finished === null ? "" : `　${finished.toFixed(2)}秒`}` });
    }));
  }

  function draw(dt) {
    entries.forEach((entry, i) => {
      const { car, driver } = entry;
      car.object.visible = i < race.racers.length;
      if (!car.object.visible) return;
      const { kart, finished } = race.racers[i];
      entry.lean += (kart.drift * 0.45 - entry.lean) * Math.min(1, dt * 10);
      car.object.position.set(kart.x, kart.y, kart.z);
      car.object.rotation.set(0, kart.heading + entry.lean, 0);
      for (const { pivot, spinner, steers } of car.model.wheels) {
        spinner.rotation.x += (kart.speed / 0.27) * dt;
        if (steers) pivot.rotation.y = -entry.lean * 0.6;
      }
      applyPose(driver, finished !== null && rankOf(race, i) === 1 ? "cheer" : "sit", clock);
    });
    views(items, clock);
    const { kart } = player();
    sparks(kart, driftLevel(kart.charge));
    const [sin, cos] = [Math.sin(kart.heading), Math.cos(kart.heading)];
    const won = player().finished !== null && rankOf(race, 0) === 1;
    if (won) {
      // 喜ぶ姿が見えるように、前へ回る
      camera.position.lerp(new THREE.Vector3(kart.x + sin * 6, 2.6, kart.z + cos * 6), Math.min(1, dt * 4));
      camera.lookAt(kart.x, 2, kart.z);
    } else if (screen === "race") {
      const [vs, vc] = [Math.sin(yaw), Math.cos(yaw)];
      camera.position.set(kart.x - vs * 7.6, 4 + kart.y * 0.5, kart.z - vc * 7.6);
      camera.lookAt(kart.x + vs * 5, 1 + kart.y * 0.5, kart.z + vc * 5);
    } else {
      // 表題では、並んだ4台を前から映す
      camera.position.set(kart.x + sin * 12 + cos * 3, 4.2, kart.z + cos * 12 - sin * 3);
      camera.lookAt(kart.x + sin * 1.5, 1.2, kart.z + cos * 1.5);
    }
    party(won ? kart : null, performance.now() / 1000);
    snow(course.id === "snow" ? kart : null, performance.now() / 1000);
    const fov = kart.boost ? 64 : 58;
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
    sun.position.set(kart.x - 15, 30, kart.z + 12);
    sun.target.position.set(kart.x, 0, kart.z);
    if (screen === "race") hud();
    sound.step(screen === "race" && player().finished === null);
    renderer.render(scene, camera);
  }

  let last = performance.now();
  let rest = 0;
  let waiting = false;
  function setPaused(value) {
    if (paused === value) return;
    paused = value;
    sound.pause(value);
    controls.clear();
    waiting = false;
    rest = steer = 0;
    last = performance.now();
    // 復帰時に指を離した扱いでダッシュしないようにする。
    player().kart.drift = player().kart.charge = 0;
    element("paused").hidden = !value;
    element("ui").inert = value;
    element("sound").inert = value;
    if (value) element("continue").focus();
    else element("continue").blur();
  }

  if (ANDROID) {
    document.body.classList.add("android");
    element("measure").hidden = measuring;
    element("measure").onclick = () => location.replace("bench.html");
    element("retry").onclick = () => location.reload();
    const interrupt = () => {
      if (measuring && screen !== "bench") {
        cancelled = true;
        autopilot = false;
        screen = "bench";
        for (const id of ["title", "ui", "bench-progress", "notice"]) element(id).hidden = true;
        element("cancelled").hidden = false;
        element("retry").focus();
      }
      if (!measuring && screen === "race" && element("result").hidden) setPaused(true);
    };
    globalThis.raceHost = {
      interrupt,
      back() {
        if (measuring) location.replace("?play");
        else if (screen === "title") return false;
        else if (screen === "select") show("title");
        else if (!element("result").hidden) show("select");
        else interrupt();
        return true;
      },
    };
    document.addEventListener("visibilitychange", () => { if (document.hidden) interrupt(); });
    element("pause").onclick = interrupt;
    element("continue").onclick = () => setPaused(false);
    element("quit").onclick = () => {
      if (lessons) write(LEARNED, "yes");
      setPaused(false);
      show("select");
    };
  }

  const loop = (now) => {
    if (paused || cancelled) {
      requestAnimationFrame(loop);
      return;
    }
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    rest += dt;
    const input = controls.read();
    waiting = !measuring && screen === "race" && (waiting || input.item);
    // 計算の刻みを描く速さから切り離し、遅い機器でも走りが変わらないようにする
    for (; screen === "race" && rest >= STEP; rest -= STEP) {
      update(STEP, { ...input, item: waiting });
      // 押した1回を、刻みの数だけ繰り返して使わない
      waiting = false;
    }
    if (screen !== "race") rest = 0;
    draw(dt);
    requestAnimationFrame(loop);
  };
  const soundLabel = () => (element("sound").textContent = sound.on ? "音あり" : "音なし");
  soundLabel();
  element("sound").addEventListener("click", () => {
    sound.toggle();
    soundLabel();
  });
  // ブラウザは、触れるかキーを押すまで音を鳴らさせない
  const choosePlay = () => {
    // 起動を記録する瞬間にも表題の操作を受け付ける。操作されたら自動走行へ切り替えない。
    if (!ANDROID || !measuring || screen !== "title") return;
    measuring = false;
    element("sound").hidden = false;
    element("measure").hidden = false;
  };
  if (ANDROID) element("title").addEventListener("click", choosePlay, true);
  for (const type of ["pointerdown", "keydown"]) addEventListener(type, (event) => {
    if (event.target instanceof Element && event.target.closest("#title button")) choosePlay();
    if (!measuring) sound.start();
  }, true);
  document.addEventListener("visibilitychange", () => sound.showHidden());
  const helpLabel = () => (element("help-toggle").textContent = helping ? "ハンドルの手助け：入" : "ハンドルの手助け：切");
  helpLabel();
  element("help-toggle").addEventListener("click", () => {
    helping = !helping;
    write(HELP, helping ? "on" : "off");
    helpLabel();
  });
  element("practice").addEventListener("click", practice);
  element("leave").addEventListener("click", () => {
    write(LEARNED, "yes");
    show("select");
  });
  addEventListener("keydown", (event) => {
    if (measuring || paused || event.repeat) return;
    if (event.code === "KeyM") element("sound").click();
    if (event.code === "Escape" && screen !== "title" && screen !== "bench") {
      if (lessons) write(LEARNED, "yes");
      show(screen === "select" ? "title" : "select");
    }
    if (!event.code.startsWith("Arrow") || (screen === "race" && element("result").hidden)) return;
    const buttons = [...document.querySelectorAll("button")].filter((button) => button.offsetParent && !["sound", "item", "drift"].includes(button.id));
    if (!buttons.length) return;
    const at = buttons.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    const step = event.code === "ArrowRight" || event.code === "ArrowDown" ? 1 : -1;
    buttons[at < 0 ? 0 : (at + step + buttons.length) % buttons.length].focus();
    event.preventDefault();
  });
  element("courses").replaceChildren(...COURSES.map(({ id, name }) => {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: name });
    button.addEventListener("click", () => begin(id));
    return button;
  }));
  // 初めての人は、何を押せばよいか分からないので、練習から始める
  element("begin").addEventListener("click", () => (read(LEARNED) ? show("select") : practice()));
  element("again").addEventListener("click", () => begin(course.id));
  element("choose").addEventListener("click", () => show("select"));

  if (asked.has("course") && !measuring) begin(asked.get("course"));
  else show("title");
  requestAnimationFrame(loop);
  if (measuring) {
    element("title").inert = !ANDROID;
    element("sound").hidden = true;
    if (ANDROID && document.hidden) globalThis.raceHost.interrupt();
  }
  if (ANDROID || measuring) {
    const seconds = ANDROID ? 8 : Number(asked.get("bench"));
    bench(Number.isFinite(seconds) && seconds > 0 ? seconds : 8).catch((error) => {
      if (!cancelled) {
        element("notice").textContent = "測定を始められません";
        console.error(error);
      }
    });
  }

  /** Androidでは通常起動でも表題の表示を通知する。自動走行は測定を選んだときだけ行う。 */
  async function bench(seconds) {
    /** @returns {Promise<number>} */
    const frame = async () => {
      const time = await new Promise((done) => requestAnimationFrame(done));
      if (cancelled) throw new Error("測定を中断しました");
      return time;
    };
    const title = await titleTime(frame);
    if (screen !== "title") return;
    const startup = ANDROID ? await titleShown() : null;
    if (!measuring || cancelled) return;
    if (startup?.interrupted) {
      globalThis.raceHost.interrupt();
      return;
    }
    const gpu = /** @type {{ isWebGPUBackend?: boolean }} */ (renderer.backend).isWebGPUBackend;
    const info = ANDROID ? {
      version: "取得不可", android: "不明", model: "", webView: "不明",
      ...startup, renderer: gpu ? "WebGPU" : "WebGL 2",
    } : null;
    element("ui").inert = true;
    const samples = [];
    const progress = element("bench-progress");
    progress.hidden = false;
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    for (const { id, name } of COURSES) {
      progress.querySelector("span").textContent = `測定中 ${samples.length + 1}/${COURSES.length}　${name}`;
      begin(id);
      autopilot = true;
      for (let t = 0; t < 4; t += STEP) update(STEP, { steer: 0 });
      await wait(500);
      const { mean, slow } = await measureFrames(frame, seconds);
      samples.push({ name, mean, slow });
    }
    autopilot = false;
    progress.hidden = true;
    element("ui").hidden = true;
    element("notice").textContent = "";
    element("lines").hidden = true;
    screen = "bench";
    showReport(title, samples, info);
  }

  // 画面なしの確認が、時間を進めて状態を読むための入口
  globalThis.race = {
    get kart() { return { ...player().kart, level: driftLevel(player().kart.charge) }; },
    get karts() { return race.racers.map(({ kart }) => ({ ...kart })); },
    get state() {
      return {
        countdown: race.countdown, time: race.time, rank: rankOf(race, 0), lap: lapOf(race, player()), finished: player().finished,
        won: player().finished !== null && rankOf(race, 0) === 1, held: items.held[0], acorns: items.acorns.length, shield: items.shield[0], spark: player().kart.drift ? SPARK[driftLevel(player().kart.charge)] : null,
      };
    },
    get course() {
      return course;
    },
    get screen() {
      return screen;
    },
    get yaw() {
      return yaw;
    },
    get lesson() {
      return lessons && (lessonOf(lessons)?.id ?? "done");
    },
    sound,
    give(item) {
      items.held[0] = item;
    },
    /** auto にすると、人の車も相手と同じ操作で走らせる。数を渡すと、その割合の速さになる。 */
    advance(seconds, input = { steer: 0 }, auto = false) {
      for (let t = 0; t < seconds; t += STEP) update(STEP, auto ? rivalInput(player().kart, course, { lane: 0, pace: Number(auto) }) : input);
      draw(STEP);
    },
  };
}

start().catch((error) => {
  element("notice").textContent = `始められません: ${error.message}`;
  console.error(error);
});
