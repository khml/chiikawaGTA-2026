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
import { createItemViews, createSparks, SPARK } from "./fx.js";

const STEP = 1 / 60;
const ITEM_NAMES = { acorn: "どんぐり", umbrella: "かさ" };
const MESSAGES = { hit: "いたっ！", blocked: "ふせいだ！" };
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

async function start() {
  const renderer = new WebGPURenderer({ antialias: true });
  await renderer.init();
  shadeUnlit(renderer);
  renderer.shadowMap.enabled = true;
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 500);
  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener("resize", resize);
  resize();
  const sun = new THREE.DirectionalLight("#fff2d8", 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, far: 90 });
  scene.add(new THREE.HemisphereLight("#ffffff", "#9a8c70", 1.7), sun, sun.target);

  const course = createCourse(COURSES[0]);
  const look = LOOKS[course.id];
  scene.background = new THREE.Color(look.sky);
  scene.fog = new THREE.Fog(look.sky, 70, 280);
  scene.add(buildScenery(course));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const entries = await Promise.all(ENTRIES.map((entry) => loadEntry(loader, entry)));
  for (const { car } of entries) scene.add(car.object);

  const controls = createControls();
  let race = createRace(course, ENTRIES.length);
  let items = createItems(course, ENTRIES.length);
  const sparks = createSparks(scene);
  const views = createItemViews(scene, items, entries.map(({ car }) => car));
  const holding = ENTRIES.map(() => 0);
  let message = { text: "", left: 0 };
  let clock = 0;
  const player = () => race.racers[0];

  function update(dt, input) {
    const mine = player();
    race = stepRace(race, race.racers.map((racer, i) => {
      // ゴールしたあとは、自分の車も相手と同じ操作で走り続ける
      if (i === 0 && racer.finished === null) return input;
      return rivalInput(racer.kart, course, TEMPERS[(i + TEMPERS.length - 1) % TEMPERS.length], racer.distance - mine.distance);
    }), dt);
    clock += dt;
    message.left -= dt;
    if (race.countdown > 0) return;
    const use = holding.map((_, i) => {
      holding[i] = items.held[i] ? holding[i] + dt : 0;
      return i === 0 && player().finished === null ? Boolean(input.item) : holding[i] > RIVAL_HOLD;
    });
    const stepped = stepItems(items, race.racers.map(({ kart }) => kart), use, course, dt, Math.random);
    items = stepped.items;
    race = { ...race, racers: race.racers.map((racer, i) => ({ ...racer, kart: stepped.karts[i] })) };
    for (const { kind, racer } of stepped.events) {
      if (racer === 0 && MESSAGES[kind]) message = { text: MESSAGES[kind], left: 1.2 };
    }
  }

  function hud() {
    const mine = player();
    element("rank").textContent = `${rankOf(race, 0)}位`;
    element("lap").textContent = `${lapOf(race, mine)}/${LAPS}しゅう`;
    element("time").textContent = (mine.finished ?? race.time).toFixed(2);
    const dashing = mine.kart.boost > 0;
    element("notice").textContent = race.countdown > 0 ? String(Math.ceil(race.countdown))
      : race.time < 0.8 ? "スタート！" : message.left > 0 ? message.text : dashing ? "ダッシュ！" : "";
    element("lines").hidden = !dashing;
    element("item").textContent = ITEM_NAMES[items.held[0]] ?? "―";
    const result = element("result");
    if (mine.finished === null || !result.hidden) return;
    result.hidden = false;
    element("place").textContent = `${rankOf(race, 0)}位でゴール！`;
    element("order").replaceChildren(...ranking(race).map((i) => {
      const { finished } = race.racers[i];
      return Object.assign(document.createElement("li"), { textContent: `${ENTRIES[i].name}${finished === null ? "" : `　${finished.toFixed(2)}秒`}` });
    }));
  }

  function draw(dt) {
    entries.forEach((entry, i) => {
      const { kart, finished } = race.racers[i];
      const { car, driver } = entry;
      entry.lean += (kart.drift * 0.45 - entry.lean) * Math.min(1, dt * 10);
      car.object.position.set(kart.x, 0, kart.z);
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
    camera.position.lerp(new THREE.Vector3(kart.x - sin * 7.2, 3.6, kart.z - cos * 7.2), Math.min(1, dt * 8));
    camera.lookAt(kart.x + sin * 5, 1.1, kart.z + cos * 5);
    const fov = kart.boost ? 72 : 58;
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
    sun.position.set(kart.x - 15, 30, kart.z + 12);
    sun.target.position.set(kart.x, 0, kart.z);
    hud();
    renderer.render(scene, camera);
  }

  const first = player().kart;
  camera.position.set(first.x - Math.sin(first.heading) * 7.2, 3.6, first.z - Math.cos(first.heading) * 7.2);
  let last = performance.now();
  let rest = 0;
  let waiting = false;
  const loop = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    rest += dt;
    const input = controls.read();
    waiting ||= input.item;
    // 計算の刻みを描く速さから切り離し、遅い機器でも走りが変わらないようにする
    for (; rest >= STEP; rest -= STEP) {
      update(STEP, { ...input, item: waiting });
      // 押した1回を、刻みの数だけ繰り返して使わない
      waiting = false;
    }
    draw(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // 画面なしの確認が、時間を進めて状態を読むための入口
  globalThis.race = {
    get kart() { return { ...player().kart, level: driftLevel(player().kart.charge) }; },
    get state() {
      return {
        countdown: race.countdown, time: race.time, rank: rankOf(race, 0), lap: lapOf(race, player()), finished: player().finished,
        held: items.held[0], acorns: items.acorns.length, shield: items.shield[0], spark: player().kart.drift ? SPARK[driftLevel(player().kart.charge)] : null,
      };
    },
    course,
    give(item) {
      items.held[0] = item;
    },
    /** auto にすると、人の車も相手と同じ操作で走らせる。 */
    advance(seconds, input = { steer: 0 }, auto = false) {
      for (let t = 0; t < seconds; t += STEP) update(STEP, auto ? rivalInput(player().kart, course, { lane: 0, pace: 1 }) : input);
      draw(STEP);
    },
  };
}

start().catch((error) => {
  element("notice").textContent = `始められません: ${error.message}`;
  console.error(error);
});
