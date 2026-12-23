// 町の曲。耳では確かめられないので、鳴らしている曲の名前と、予約した音の数と大きさを読む。
import { meadow } from "../src/areas/meadow/area.js";
import { NIGHT_TIME } from "../src/daytime.ts";
import { SOUNDS } from "../src/sounds.ts";

const home = meadow.landmarks.find(({ kind }) => kind === "home");
const AREAS = ["meadow", "beach", "festival", "forest", "field"];
const quietestSound = Math.min(...Object.values(SOUNDS).map(({ volume }) => volume));

export default async function ({ adv, check, cmd, ev, go, middleOf, ok, phone, reload, shot, tap, wait }) {
  const bgm = "game.features.get('bgm')";
  const now = () => ev(`${bgm}.player.current`);
  const played = () => ev(`${bgm}.player.played`);
  const running = async () => {
    for (let i = 0; i < 20; i++) {
      if (await ev("game.audio.state === 'running'")) return true;
      await wait(100);
    }
    return false;
  };
  const press = async (selector) => {
    const [x, y] = await middleOf(selector);
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const itemOf = (words) => `[...document.querySelectorAll('#menu button')].find((b) => b.textContent === '${words}')`;
  /** 「☰」の項目を、指で選ぶ。 */
  const choose = async (words) => {
    await press("#menu-button");
    await ev(`${itemOf(words)}.id = 'chosen'`);
    await shot(`menu-${words}`);
    await press("#chosen");
    await ev("document.getElementById('chosen').removeAttribute('id')");
  };
  const visit = async (id) => {
    const { x, z } = await ev(`game.areas.find((a) => a.id === '${id}').center`);
    await go(x, z);
    await adv(2);
  };
  // スマートフォンでキーを押すと、PCの画面に切り替わって「☰」が消える
  const use = () => (phone ? press("#prompt") : tap("KeyE", "e"));
  const quiet = () => ev("game.views.forEach((v) => (v.traffic.cars.length = 0))");

  await quiet();
  await adv(1);
  await ok("操作するまでは、曲を鳴らさない", `${bgm}.player.played === 0`);

  if (phone) await press("#menu-button");
  else await tap("KeyQ", "q");
  check("操作すると、音が始まる", await running());
  if (phone) await press("#menu-button");
  await adv(0.5);

  for (const [time, seconds] of [["day", 0], ["night", NIGHT_TIME]]) {
    await ev(`game.clock.set(${seconds})`);
    for (const id of AREAS) {
      const before = await played();
      await visit(id);
      // 予約は音の時計で進むので、少し待ってから数える
      await wait(400);
      await adv(0.1);
      const current = await now();
      check(`${id}の${time === "day" ? "昼" : "夜"}は、その曲が流れる`, current === `${id}-${time}` && await played() > before, `${current} ${await played() - before}`);
    }
  }
  await shot("night");
  const loudest = await ev(`${bgm}.player.loudest`);
  check("曲のどの音も、効果音より小さい", loudest > 0 && loudest < quietestSound, `${loudest}`);
  await wait(3000);
  await adv(0.1);
  await ok("入れ替えが終わると1曲だけが残り、部品はたまらない",
    `${bgm}.player.voices.length === 1 && ${bgm}.player.voices[0].level === 1 && ${bgm}.player.live < 60`);

  await ev("game.clock.set(0)");
  await visit("meadow");
  await go(home.x, home.z + home.r + 0.6);
  await adv(0.5);
  await use();
  await adv(1);
  check("部屋の中では、町の曲が止まる", await ev("game.indoors") && await now() === null, `${await now()}`);
  await use();
  await adv(1);
  check("部屋を出ると、また流れる", !(await ev("game.indoors")) && await now() === "meadow-day", `${await now()}`);

  if (phone) await choose("曲を消す");
  else await tap("KeyK", "k");
  await adv(0.2);
  await wait(500);
  await adv(0.2);
  const stopped = await played();
  await wait(1500);
  await adv(2);
  check("曲を消すと、曲の音は増えず、効果音は残る",
    !(await ev(`${bgm}.on`)) && await played() === stopped && await ev(`game.audio.on && ${bgm}.player.voices.length === 0`));
  await reload();
  await quiet();
  await ok("曲を消したことは、開き直しても残る", `!${bgm}.on && game.audio.on && !!${itemOf("曲を鳴らす")}`);
  if (phone) await choose("曲を鳴らす");
  else await tap("KeyK", "k");
  // 開き直したあとは、操作するまで音が始まらない
  await running();
  await adv(0.5);
  await wait(300);
  await adv(0.1);
  check("戻すと、また流れる", await ev(`${bgm}.on`) && await now() === "meadow-day" && await played() > 0, `${await now()}`);

  if (phone) await choose("音を消す");
  else await tap("KeyM", "m");
  await adv(0.2);
  await wait(500);
  await adv(0.2);
  const muted = await played();
  await wait(1500);
  await adv(2);
  check("「音を消す」は、曲も消す", !(await ev("game.audio.on")) && await played() === muted && await now() === null);
  await reload();
  await quiet();
  await ok("すべて消したことも、開き直しても残る", "!game.audio.on");
  if (phone) await choose("音を鳴らす");
  else await tap("KeyM", "m");
  await running();
  await adv(0.5);

  await visit("festival");
  const spot = await ev("game.board.spot.start");
  await go(spot.x, spot.z);
  await adv(0.5);
  await use();
  await adv(1);
  check("演奏会の間は、町の曲が鳴らない", await ev("game.concert.active") && await now() === null, `${await now()}`);

  if (!phone) {
    for (const id of AREAS) {
      const { result } = await cmd("Runtime.evaluate", { expression: `${bgm}.render('${id}-day')`, awaitPromise: true, returnByValue: true });
      const peak = result.value;
      check(`${id}の昼の曲を書き出すと、音割れしない`, peak > 0.02 && peak < 1, `${peak}`);
    }
  }
}
