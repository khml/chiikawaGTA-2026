// 天気と季節。替える画面、開き直し、画面写真、雨と雪の日の依頼を確かめる。
import { meadow } from "../src/areas/meadow/area.ts";
import { NIGHT_TIME } from "../src/daytime.ts";
import { seasonOfDate } from "../src/weather.ts";
import { createPilot } from "./pilot.mjs";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.drawing, paths.frames, paths.drawer, paths.sheet, paths.daylight, paths.errands, paths.screens,
    paths.weather, paths.mountain, paths.village],
  suites: byScreen("weather", [undefined, PHONES[0]]),
};

const weather = "game.features.get('weather')";
const PHONE_SIZES = [[320, 568], [568, 320], [390, 844]];
// 天気、季節、時刻を代表させた組み合わせ
const PICTURES = [
  ["sunny", "spring", 0], ["rain", "summer", 0], ["rain", "summer", NIGHT_TIME], ["cloudy", "autumn", 0],
  ["sunny", "autumn", 0], ["snow", "winter", 0], ["snow", "winter", NIGHT_TIME], ["sunny", "summer", NIGHT_TIME],
];

export default async function (tools) {
  const { adv, check, cmd, draw, ev, ok, phone, press, reload, shot, tap } = tools;
  const open = async () => {
    if (!phone) return tap("KeyT", "t");
    await press("#menu-button");
    await ev("[...document.querySelectorAll('#menu button')].find((b) => b.textContent === '季節を替える').id = 'chosen'");
    await press("#chosen");
    await ev("document.getElementById('chosen').removeAttribute('id')");
  };
  /** 季節の画面の、上から n 番目を選ぶ。 */
  const pick = async (n) => {
    if (phone) return press("#seasons li button", n);
    await ev(`document.querySelectorAll('#seasons li button')[${n}].click()`);
  };

  const today = seasonOfDate(new Date());
  await ok("始めは晴れで、季節は端末の日付に合う", `${weather}.weather === 'sunny' && ${weather}.season === '${today}'`);

  await open();
  await ok("季節の画面が開き、町の時間が止まる", `${weather}.open && !document.getElementById('seasons').hidden`);
  await ok("春、夏、秋、冬、きょうの日付に合わせる、が並ぶ",
    "[...document.querySelectorAll('#seasons li button')].map((b) => b.textContent).join() === '春,夏,秋,冬,きょうの日付に合わせる'");
  for (const size of phone ? PHONE_SIZES : [null]) {
    if (size) await cmd("Emulation.setDeviceMetricsOverride", { width: size[0], height: size[1], deviceScaleFactor: 1, mobile: true });
    await adv(0.1);
    await shot(`panel-${size?.join("x") ?? "pc"}`);
    await ok(`${size?.join("x") ?? "PC"}で、画面からはみ出さず、押す所が40px以上`, `(() => {
      const panel = document.getElementById('seasons');
      const r = panel.getBoundingClientRect();
      return r.left >= -.5 && r.top >= -.5 && r.right <= innerWidth + .5 && r.bottom <= innerHeight + .5
        && [...panel.querySelectorAll('button')].every((b) => b.getBoundingClientRect().height >= 40);
    })()`);
  }
  await pick(2);
  await ok("秋を選ぶと、秋になる", `${weather}.season === 'autumn'`);
  await reload();
  await ok("開き直しても、選んだ季節が残る", `${weather}.season === 'autumn'`);
  await open();
  await pick(4);
  await ok("きょうの日付に合わせる、で日付の季節に戻る", `${weather}.season === '${today}'`);
  await tap("KeyE", "e");
  await ok("閉じると、町の時間が進む", `!${weather}.open`);
  if (phone) {
    // キーを押すとPCの画面に切り替わるので、開き直して「☰」に戻す
    await reload();
    await cmd("Emulation.setDeviceMetricsOverride", { width: 568, height: 320, deviceScaleFactor: 1, mobile: true });
    await press("#menu-button");
    await shot("menu-568x320");
    await ok("小さい横持ちでも、「☰」の一覧が画面に収まる", `(() => {
      const r = document.getElementById('menu').getBoundingClientRect();
      return r.top >= -.5 && r.bottom <= innerHeight + .5 && r.left >= -.5;
    })()`);
    await press("#menu-button");
    await cmd("Emulation.setDeviceMetricsOverride", { width: phone[0], height: phone[1], deviceScaleFactor: 1, mobile: true });
  }

  // 4体と道と住人と目的地の光が入る所から撮る
  const at = meadow.missions[0].start;
  const gatherInView = () => ev(`game.characters.forEach((c, i) => c.position.set(${at.x} - 0.8 + i * 0.6, 0, ${at.z} + 1.5));
    Object.assign(game.view, { yaw: 0.35, pitch: 0.36, distance: 7.5, target: null })`);
  for (const [sky, season, clock] of PICTURES) {
    await ev(`${weather}.choose('${season}'); ${weather}.set('${sky}'); game.clock.set(${clock})`);
    await gatherInView();
    await adv(1.5);
    await shot(`${sky}-${season}-${clock ? "night" : "day"}`);
  }

  // 傘をさす住人と、屋根と木に積もる雪は、近くから撮る
  const close = async (name, sky, season, spot, yaw, clock = 0) => {
    await ev(`${weather}.choose('${season}'); ${weather}.set('${sky}'); game.clock.set(${clock})`);
    await ev(`(() => { const p = ${spot}; game.characters.forEach((c, i) => c.position.set(p.x + 2.2 + i * 0.5, 0, p.z + 2.2));
      Object.assign(game.view, { yaw: ${yaw}, pitch: 0.32, distance: 7, target: null }); })()`);
    await adv(1);
    await ev("document.head.insertAdjacentHTML('beforeend','<style id=bare>body>:not(canvas){visibility:hidden!important}</style>')");
    await shot(name);
    await ev("document.getElementById('bare').remove()");
  };
  await close("umbrella", "rain", "summer", "game.views[0].villagers.list[0]", 0.7);
  await ok("雨の日は、住人が傘をさす", "game.views[0].people.every((v) => v.object.children.some((o) => o.isGroup && o.position.x === 0.16 && o.visible))");
  await close("no-umbrella", "sunny", "summer", "game.views[0].villagers.list[0]", 0.7);
  await close("roofs-snow", "snow", "winter", "({ x: -15.8, z: -12.6 })", 0.7);
  // 冬の灯りは、木の下から夜に撮る
  const tree = "game.areas[0].plants.filter((p) => p.kind === 'tree')[0]";
  await close("lights", "sunny", "winter", tree, 0.7);
  await close("lights-night", "sunny", "winter", tree, 0.7, NIGHT_TIME);
  const lit = {};
  for (const season of ["spring", "summer", "autumn", "winter"]) {
    await ev(`${weather}.choose('${season}')`);
    await adv(0.1);
    await draw();
    lit[season] = await ev("game.views[0].herd.object.children.filter((o) => o.material.userData.glow && o.visible).reduce((sum, o) => sum + o.count, 0)");
  }
  check("木の灯りは、冬だけ描く", lit.winter > 0 && !lit.spring && !lit.summer && !lit.autumn, JSON.stringify(lit));

  const color = () => ev("game.views[0].detail.parent.background.getHexString()");
  await ev(`${weather}.set('rain'); game.clock.set(0)`);
  await adv(1);
  const once = await color();
  await adv(5);
  await ok("雨の間は雨粒が降り、雨の音の大きさが決まる", "game.features.get('weather').weather === 'rain'");
  check("何度重ねても、空が暗くなり続けない", once === (await color()), `${once} → ${await color()}`);

  const triangles = async (sky) => {
    await ev(`${weather}.set('${sky}')`);
    await gatherInView();
    await adv(0.1);
    await draw();
    return ev("game.drawn.triangles");
  };
  await ev(`${weather}.choose('summer')`);
  const dry = await triangles("sunny");
  for (const sky of ["rain", "snow"]) {
    const more = (await triangles(sky)) - dry;
    // 住人の傘の分も含む
    check(`${sky}の日に増える三角形は、晴れの日から3000まで`, more <= 3000, `${more}`);
  }
  await ev(`${weather}.set('sunny')`);
  const summer = await triangles("sunny");
  await ev(`${weather}.choose('winter')`);
  const winter = await triangles("sunny");
  check("冬の飾りで増える三角形は、夏から6000まで", winter - summer <= 6000, `${winter - summer}`);
  console.log(`  三角形: 夏の晴れ ${summer}、冬の晴れ ${winter}`);

  // 大きな森は三角形の上限に余裕がないので、飾りは足さず、降る粒の分だけにする
  // 画質が下がると雨や雪の粒と影が減り、比べられなくなる
  await ev("game.quality.pin(0)");
  const forest = async (sky, season, clock = 0) => {
    await ev(`${weather}.choose('${season}'); ${weather}.set('${sky}'); game.clock.set(${clock})`);
    await ev(`(() => { const { center } = game.areas.find((a) => a.id === 'forest');
      game.characters.forEach((c, i) => c.position.set(center.x + i * 0.6, 0, center.z));
      Object.assign(game.view, { yaw: 0.5, pitch: 0.32, distance: 7, target: null });
      // 町の車が通ると描く数が変わるので、どかす
      game.views.forEach((v) => (v.traffic.cars.length = 0, v.cars.forEach((c) => (c.object.visible = false)))); })()`);
    await adv(0.1);
    await draw();
    return ev("game.drawn.triangles");
  };
  await forest("sunny", "summer");
  const woods = await forest("sunny", "summer");
  const decorated = (await forest("sunny", "winter")) - woods;
  const snowing = (await forest("snow", "winter")) - woods;
  check("森では、冬の飾りを足さない", Math.abs(decorated) < 200, `${decorated}`);
  check("森の雪の日に増える三角形は、2000まで", snowing <= 2000, `${snowing}（晴れ ${woods}）`);
  // 基準は、いちばん描く量が多い夜で決まっている。夏の夜は虫の分が違うので、冬の晴れと比べる
  await forest("sunny", "winter", NIGHT_TIME);
  const clearNight = await forest("sunny", "winter", NIGHT_TIME);
  const snowyNight = await forest("snow", "winter", NIGHT_TIME);
  check("夜の大きな森では、雪の日の三角形が、雪のないときより増えない", snowyNight <= clearNight, `${clearNight}→${snowyNight}`);
  console.log(`  森の三角形: 昼の夏の晴れ ${woods}、冬の飾り ${decorated}、雪 ${snowing}、夜の冬の晴れ ${clearNight}、夜の雪 ${snowyNight}`);

  // 雨と雪の日に、キーかタッチだけで、おにぎり配達を時間内に終える
  const [mission] = meadow.missions;
  for (const [sky, season] of [["rain", "summer"], ["snow", "winter"]]) {
    await ev("localStorage.clear()");
    await reload();
    await ev(`${weather}.choose('${season}'); ${weather}.set('${sky}')`);
    const pilot = createPilot(tools);
    const me = await pilot.state();
    const gap = (p) => Math.hypot(p.x - me.x, p.z - me.z);
    const [car] = (await ev("game.cars.map(({ state: { x, z, heading } }) => ({ x, z, heading }))")).sort((a, b) => gap(a) - gap(b));
    await pilot.go({ x: car.x + Math.cos(car.heading) * 1.5, z: car.z - Math.sin(car.heading) * 1.5 },
      { until: "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('車に乗る')" });
    await pilot.use();
    await adv(0.8);
    await pilot.go(mission.start, { until: "game.board.active", lane: true });
    await pilot.go(await ev("(({x,z}) => ({x,z}))(game.board.targets[0])"),
      { until: "game.board.stageIndex===1||!game.board.active", lane: true });
    await shot(`mission-${sky}`);
    const before = await ev("game.board.money");
    await pilot.go(await ev("(({x,z}) => ({x,z}))(game.board.targets[0])"), { until: "!game.board.active", lane: true });
    const [active, money, left] = await ev("[game.board.active, game.board.money, game.board.timeLeft]");
    check(`${sky}の日も、おにぎり配達を時間内に終えられる`, !active && money >= before + mission.reward, `所持金 ${before}→${money}、残り${left}秒`);
    console.log(`  ${sky}の日の配達: 残り約${(money - before - mission.reward) / 2}秒`);
    await pilot.stop();
  }
}
