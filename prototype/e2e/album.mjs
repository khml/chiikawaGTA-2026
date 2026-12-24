// 絵柄を人が見比べるための写真を、版ごとに、同じ場所と向きで撮る。合否は決めない。
//   node e2e/album.mjs <prototype のフォルダー> <写真の置き場所> [名前の正規表現]
// 古い版も撮れるよう、操作の道具は撮る版のものを使い、その版に無いエリアや仕組みは飛ばす。先にその版をビルドしておくこと。
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , dir = ".", shots = "album", only = ""] = process.argv;
const root = resolve(dir);
const from = (path) => import(pathToFileURL(resolve(root, path)));
/** 撮る版の計算のファイル。古い版では、同じ物が .js で書いてある。 */
const source = (path) => from(`src/${path}.ts`).catch(() => from(`src/${path}.js`));

const AREAS = ["meadow", "field", "festival", "beach", "forest", "mountain", "village"];
/** 草原の外側の地区。立つ所と、見る先。 */
const DISTRICTS = {
  住宅地: [[34, -21], [16, -31]], 公園: [[-28, -13], [-37, -29]], 大通り: [[-20, -44], [20, -46]],
  商店街: [[8, 44], [22, 30]], 水辺: [[-34, 30], [-46, 40]], 畑: [[40, 24], [50, 36]],
};
const VIEWS = { 北: Math.PI, 東: Math.PI / 2, 南: 0, 西: -Math.PI / 2 };
const NIGHT = 300;
// にじみは、町が止まらないよう数十コマかけて付く。早く撮ると、付く前の絵になる
const SETTLING_FRAMES = 60;
// 出入りの暗転は、ゲームの時計ではなく実際の時間で明ける
const FADE_MS = 1500;

const dayAndNight = (name, scene) => [{ name: `${name}-昼`, ...scene }, { name: `${name}-夜`, night: true, ...scene }];
const SCENES = [
  ...AREAS.flatMap((area) => [
    ...dayAndNight(area, { area }),
    ...dayAndNight(`${area}-雪`, { area, sky: "snow", season: "winter" }),
    ...dayAndNight(`${area}-画質3`, { area, level: 3 }),
  ]),
  ...Object.entries(DISTRICTS).flatMap(([name, [at, look]]) => dayAndNight(`外側-${name}`, { area: "meadow", at, look })),
  ...["cloudy", "rain"].map((sky) => ({ name: `meadow-${sky}`, area: "meadow", sky })),
  ...["spring", "autumn"].map((season) => ({ name: `meadow-${season}`, area: "meadow", season })),
].filter(({ name }) => new RegExp(only).test(name));

const { runSuite } = await from("e2e/browser.mjs");
mkdirSync(shots, { recursive: true });

const { results } = await runSuite(async ({ adv, cmd, draw, ev, wait }) => {
  const shoot = async (name, night) => {
    for (let i = 0; i < (night ? SETTLING_FRAMES : 4); i++) await draw();
    const { data } = await cmd("Page.captureScreenshot");
    writeFileSync(`${shots}/${name}.png`, Buffer.from(data, "base64"));
  };
  const known = await ev("game.areas.map((o)=>o.id)");
  for (const scene of SCENES) {
    if (!known.includes(scene.area)) continue;
    await ev(`(()=>{const s=${JSON.stringify(scene)},a=game.areas.find((o)=>o.id===s.area),road=a.roads[0].points;
      const weather=game.features?.get?.("weather");
      const [x,z]=s.at??[road[8].x,road[8].z],[tx,tz]=s.look??[a.center.x,a.center.z];
      game.quality?.pin?.(s.level??0);weather?.choose?.(s.season??"summer");weather?.set?.(s.sky??"sunny");
      game.clock.set(s.night?${NIGHT}:0);
      game.characters.forEach((c,i)=>c.position.set(x+(i%2)*.9,0,z+(i>>1)*.9));
      Object.assign(game.view,{yaw:Math.atan2(x-tx,z-tz),pitch:.3,distance:9,target:null});
      game.advance(s.sky==="snow"?20:1);game.prepareAll?.()})()`);
    await shoot(scene.name, scene.night);
  }
  const wanted = new RegExp(only);
  if (wanted.test("おうち")) {
    const { meadow } = await source("areas/meadow/area");
    const { x, z, r } = meadow.landmarks.find(({ kind }) => kind === "home");
    for (const [when, clock] of [["昼", 0], ["夜", NIGHT]]) {
      await ev(`game.features?.get?.("weather")?.choose?.("summer");game.features?.get?.("weather")?.set?.("sunny");game.quality?.pin?.(0);
        game.clock.set(${clock});game.characters[game.active].position.set(${x},0,${z + r + 0.6})`);
      await adv(0.3);
      await ev("document.getElementById('prompt').click()");
      await adv(1);
      await wait(FADE_MS);
      await shoot(`おうち-${when}`, clock);
      // 出口は、入った所のすぐ後ろにある
      await ev("document.getElementById('prompt').click()");
      await adv(1);
    }
  }
  const towerAt = await source("areas/meadow/outskirts").then(async ({ RESERVED }) =>
    (await source("areas/meadow/tower")).doorOf(RESERVED.tower)).catch(() => null);
  if (!towerAt || !wanted.test("展望台")) return;
  await ev(`game.features.get("weather").choose("summer");game.features.get("weather").set("sunny");game.quality.pin(0);
    game.characters[game.active].position.set(${towerAt.x},0,${towerAt.z})`);
  await adv(0.3);
  await ev("document.getElementById('prompt').click()");
  await adv(1);
  for (const [when, clock] of [["昼", 0], ["夜", NIGHT]]) {
    for (const [name, yaw] of Object.entries(VIEWS)) {
      await ev(`game.clock.set(${clock});Object.assign(game.view,{yaw:${yaw + Math.PI},pitch:.22,target:null})`);
      await adv(0.3);
      await shoot(`展望台-${name}-${when}`, clock);
    }
  }
}, { page: `${pathToFileURL(resolve(root, "dist/index.html"))}#day=2026-12-24`, phone: [390, 844] });

const failed = results.filter(({ passed }) => !passed);
for (const { name, detail } of failed) console.error(name, detail);
process.exitCode = failed.length ? 1 : 0;
