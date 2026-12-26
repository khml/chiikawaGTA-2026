// 天気と季節。決まりは weather.js、形は props/weather.js。昼夜の色の上に天気の色を重ねる。
import * as THREE from "three";
import { openDrawer } from "../drawer.ts";
import { createBurial, createFalling, createFootprints, createPainter, createPuddles, createScatter, createTracks, createUmbrella, hangLights } from "../props/weather.js";
import { createSheet, element } from "../sheet.js";
import { RoofMap, setSnowCover } from "../snowy-ground.js";
import { remarksFor } from "../voices.ts";
import {
  dropCount, gripOf, SEASON_NAMES, seasonOfDate, SEASONS, skyLook, WEATHER_NAMES, WeatherCycle,
} from "../weather.ts";

const MOST_DROPS = dropCount(0, 1);
const RAIN = { width: 0.02, height: 0.42, color: "#7f9fc6", opacity: 0.65, fall: { width: 18, height: 9, speed: 11, sway: 0 } };
const SNOW = { width: 0.05, height: 0.05, turn: Math.PI / 4, color: "#ffffff", fall: { width: 18, height: 8, speed: 0.9, sway: 0.35 } };
const GREY = { day: new THREE.Color("#b7c2cd"), night: new THREE.Color("#27304c") };
// 森は描く三角形に余裕がないので、飾りを足さない
const UNDECORATED = new Set(["forest"]);
// 積もり方を塗り直す段階の数。毎コマ塗ると重い
const COVER_STEPS = 4;
const CHOICES = [...SEASONS.map((season) => [season, SEASON_NAMES[season]]), [null, "きょうの日付に合わせる"]];

// これより雪が少ないと、地面が見えているので跡を残さない
const PRINTS_FROM = 0.4;

export function create(town) {
  const drawer = openDrawer(town.storage, "weather");
  const saved = drawer.read()?.season;
  let chosen = SEASONS.includes(saved) ? saved : null;
  const season = () => chosen ?? seasonOfDate(new Date());
  const cycle = new WeatherCycle();
  const hemi = town.scene.children.find((o) => o.isHemisphereLight);
  const grey = new THREE.Color();

  const rain = createFalling(town.scene, RAIN, MOST_DROPS);
  const snow = createFalling(town.scene, SNOW, MOST_DROPS);
  const footprints = createFootprints(town.scene);
  const tracks = createTracks(town.scene);
  const roofMap = new RoofMap(town.views);
  const bury = createBurial([]);
  const paint = createPainter([]);
  const puddles = [];
  const scatters = [];
  const lights = [];
  const people = town.views.flatMap(({ villagers, people }) => people.map((view, i) => {
    const umbrella = createUmbrella(i, view.bubble.sprite.position.y);
    view.object.add(umbrella);
    return { state: villagers.list[i], umbrella };
  }));

  const sheet = createSheet({ id: "seasons", title: "季節" });
  const now = element("small", "", sheet.body);
  const list = element("ul", "", sheet.body);
  const buttons = CHOICES.map(([value, label]) => {
    const item = element("li", "", list);
    item.style.margin = "6px 0";
    const button = element("button", label, item, { type: "button" });
    button.style.width = "100%";
    button.addEventListener("click", () => choose(value));
    return button;
  });
  function show() {
    now.textContent = `いま：${SEASON_NAMES[season()]}、${WEATHER_NAMES[cycle.weather]}`;
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", CHOICES[i][0] === chosen));
  }
  function choose(value) {
    chosen = value;
    drawer.write({ season: chosen });
    dress();
    show();
  }
  function toggle() {
    if (sheet.open) return sheet.hide();
    if (town.occupied) return;
    show();
    sheet.show();
  }
  town.addMenu("季節を替える", toggle);
  town.addKey("KeyT", toggle);

  let painted;
  /** 季節と積もり方に合わせて、町の色と飾りを替える。 */
  function dress() {
    const step = Math.ceil(cycle.cover * COVER_STEPS);
    const key = `${season()} ${step}`;
    if (key === painted) return;
    painted = key;
    paint(season(), step / COVER_STEPS);
    decorate();
  }
  function decorate() {
    scatters.forEach((scatter) => scatter(season()));
    lights.forEach((mesh) => (mesh.visible = season() === "winter"));
  }

  /** town/daylight.js が塗った昼夜の色に重ねる。塗り直してから重ねるので、何度呼んでも暗くなり続けない。 */
  function tint() {
    const night = town.night;
    town.daylight(night);
    town.sky.userData.night(night);
    const look = skyLook(cycle, night);
    grey.copy(GREY.day).lerp(GREY.night, night);
    town.scene.background.lerp(grey, look.grey);
    town.scene.fog.color.copy(town.scene.background);
    Object.assign(town.scene.fog, { near: look.near, far: look.far });
    hemi.intensity *= look.light;
    town.sun.intensity *= look.sun;
    // 山と雲は、光ではなく素材の色で暗くしている
    for (const mesh of town.sky.children) if (mesh.isMesh) mesh.material.color.multiplyScalar(1 - 0.15 * cycle.cloud);
  }

  /** @type {import("../bench-plan.ts").RainPart[]} */
  let left = [];
  let time = 0;
  for (const view of town.views) {
    view.whenBuilt(({ area, detail, herd }) => {
      bury.add(detail);
      // 飾りは元の色のまま見せるので、足す前に塗る
      paint.add(detail);
      if (UNDECORATED.has(area.id)) return;
      puddles.push(createPuddles(area.local, detail, area.center));
      scatters.push(createScatter(area.local, detail, area.center));
      const hung = area.local.plants.filter(({ kind }) => kind === "tree").map(({ id }) => hangLights(detail.userData.plants.get(id).mesh));
      herd.hang(hung);
      lights.push(...hung);
      decorate();
    });
    view.whenWhole(paint.add);
  }
  dress();

  return {
    id: "weather",
    get weather() { return cycle.weather; },
    get season() { return season(); },
    /** 天気をすぐに決めて、そのままにする。null で、ひとりでに変わる状態へ戻す。確認にも使う。 */
    set(weather) {
      cycle.set(weather);
      this.step(0, { indoors: town.indoors.active, paused: false });
    },
    /** 速さを測る道具が、雨の日の重さを比べるために、描かない物を決める。空にすると元に戻る。 */
    leaveOut(parts) { left = parts; },
    choose,
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: () => sheet.hide(),
    step(dt, { indoors, paused }) {
      if (!paused) {
        cycle.update(dt, season());
        time += dt;
      }
      dress();
      town.audio.rain(indoors || town.concert ? 0 : cycle.rain);
      const grip = gripOf(cycle);
      for (const car of town.cars) car.grip = grip;
      if (indoors) return;

      tint();
      rain.update(time, town.camera, left.includes("drops") ? 0 : dropCount(town.quality.level, cycle.rain));
      snow.update(time, town.camera, dropCount(town.quality.level, cycle.snow));
      puddles.forEach((puddle) => puddle(cycle.wet));
      setSnowCover(cycle.cover);
      bury(cycle.cover);
      if (cycle.cover > 0) roofMap.drawNext();
      for (const { mesh } of [footprints, tracks]) mesh.material.opacity = Math.min(1, (cycle.cover - PRINTS_FROM) * 3);
      if (cycle.cover < PRINTS_FROM) {
        footprints.clear();
        tracks.clear();
      } else {
        town.characters.forEach((c, i) => {
          if (c.object.visible && !c.riding && !c.flying && !c.depth) footprints.walk(i, c.position);
        });
        const driven = [...town.cars.map(({ object }) => object), ...town.near.flatMap(({ cars }) => cars.map(({ object }) => object))];
        for (const object of driven) if (object.visible) tracks.roll(object, object.position);
      }
      const remarks = { weather: cycle.weather, season: season() };
      for (const { state, umbrella } of people) {
        umbrella.visible = cycle.rain > 0.4 && !town.concert && !left.includes("umbrellas");
        state.remarks = remarksFor(state.who, remarks);
      }
    },
  };
}
