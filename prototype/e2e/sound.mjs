// 効果音。耳では確かめられないので、鳴らした音の名前の記録を読む。
import { meadow } from "../src/areas/meadow/area.ts";
import { door } from "./spots.mjs";

const { missions: [delivery, , weeding], shop: SHOP } = meadow;
const home = meadow.landmarks.find(({ kind }) => kind === "home");
const WAIT_TRIES = 20;

export default async function ({ adv, check, cmd, down, ev, go, middleOf, ok, phone, reload, tap, up, wait }) {
  const touch = async (selector) => {
    const [x, y] = await middleOf(selector);
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const click = async (selector) => {
    const [x, y] = await middleOf(selector);
    for (const type of ["mousePressed", "mouseReleased"]) {
      await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
  };
  const running = async () => {
    for (let i = 0; i < WAIT_TRIES; i++) {
      if (await ev("game.audio.state === 'running'")) return true;
      await wait(100);
    }
    return false;
  };
  /** 前に読んでから鳴った音。 */
  const heard = () => ev("game.audio.log.splice(0).map(({ name }) => name)");
  const count = (names, name) => names.filter((n) => n === name).length;
  const once = (label, names, name) => check(label, count(names, name) === 1, names.join());
  /** 住人や仲間との出会いで、確かめたい音以外が混ざるのを防ぐ。 */
  const quiet = () => ev(`game.views.forEach((v) => (v.traffic.cars.length = 0));
    game.villagers.list.forEach((v) => Object.assign(v, { greeting: 1e9, friend: { x: v.x, z: v.z + 1 } }))`);
  const setHidden = (hidden) => ev(`Object.defineProperty(document, "hidden", { configurable: true, get: () => ${hidden} });
    document.dispatchEvent(new Event("visibilitychange"))`);

  await quiet();
  await adv(1);
  await ok("操作するまでは、音を始めない", "game.audio.state === 'waiting' && game.audio.log.length === 0");

  if (phone) {
    await touch("#menu-button");
    check("画面に触れると、音が始まる", await running());
    await adv(0.5);
    await heard();
    await touch("#menu-button");
    await adv(0.1);
    once("ボタンに触れると、1回だけ鳴る", await heard(), "tap");
    await touch("#menu-button");
    await ev("[...document.querySelectorAll('#menu button')].find((b)=>b.textContent==='音を消す').id='sound-item'");
    await ok("「☰」に「音を消す」がある", "[...document.querySelectorAll('#menu button')].some((b) => b.textContent === '音を消す')");
    await touch("#sound-item");
    await adv(0.5);
    await heard();
    await touch("#jump");
    await adv(2);
    const silent = await heard();
    check("「☰」で消すと、鳴らない", !(await ev("game.audio.on")) && silent.length === 0, silent.join());
    await touch("#menu-button");
    await touch("#sound-item");
    await adv(0.5);
    await heard();
    await touch("#jump");
    await adv(2);
    once("「☰」で戻すと、また鳴る", await heard(), "jump");
    return;
  }

  await tap("KeyQ", "q");
  check("キーを押すと、音が始まる", await running());
  await go(-0.5, 5.6);
  await adv(0.5);
  await heard();
  const steps = async () => {
    await down("KeyW", "w");
    await adv(1.5);
    await up("KeyW", "w");
    await adv(0.5);
    return count(await heard(), "step");
  };
  const walked = await steps();
  await go(-0.5, 5.6);
  await adv(0.2);
  await heard();
  await down("ShiftLeft", "Shift");
  const ran = await steps();
  await up("ShiftLeft", "Shift");
  check("歩くと足音が鳴り、走ると増える", walked >= 2 && ran > walked, `歩く${walked} 走る${ran}`);
  await adv(1);
  check("立ち止まると、何も鳴らない", (await heard()).length === 0);

  await tap("Space", " ");
  await adv(2);
  const jumped = await heard();
  check("跳ぶ音と着地の音が、1回ずつ鳴る", jumped.join() === "jump,land", jumped.join());

  await go(delivery.start.x, delivery.start.z);
  await adv(0.2);
  once("依頼が始まると鳴る", await heard(), "start");
  const [parcel] = delivery.stages[0].targets;
  await go(parcel.x, parcel.z);
  await adv(0.2);
  once("荷物を拾うと鳴る", await heard(), "pick");
  await go(-3, 3);
  await adv(delivery.seconds + 1);
  once("時間切れで鳴る", await heard(), "failed");

  // 草を1本ずつ抜く子にする。ちいかわは2本まとめて抜くので、鳴る回数が本数と合わない
  await tap("Digit2", "2");
  await ev("game.board.index = 2; game.board.wait()");
  // 開始地点の外にいたことを、先に1コマ見せないと始まらない
  await adv(0.1);
  await go(weeding.start.x, weeding.start.z);
  await adv(0.5);
  await heard();
  for (const { x, z } of weeding.stages[0].targets) {
    await go(x, z);
    await adv(0.5);
  }
  const weeded = await heard();
  check("草は最後の1本まで鳴り、完了とお金の音も1回ずつ鳴る",
    count(weeded, "pluck") === 8 && count(weeded, "success") === 1 && count(weeded, "coin") === 1, weeded.join());

  await ev("(() => { const v = game.villagers.list[0]; v.greeting = 0; window.v = v; game.characters[game.active].position.set(v.x + 0.9, 0, v.z); })()");
  await adv(0.5);
  once("住人が話し始めると鳴る", await heard(), "talk");

  await go(SHOP.x, SHOP.z);
  await adv(0.5);
  await ev("game.board.money = 3000");
  await tap("KeyE", "e");
  await adv(0.5);
  await heard();
  await click("#shop-items li:not([hidden]) button:not(:disabled):not(.try)");
  await adv(0.5);
  const bought = await heard();
  check("買い物では、ボタンとお金の音が1回ずつ鳴る", bought.join() === "tap,coin", bought.join());
  await tap("Escape", "Escape");

  await go(door.x, door.z);
  await adv(0.5);
  await heard();
  await tap("KeyE", "e");
  await adv(1);
  const entered = await heard();
  check("車に乗ると、扉の音だけが鳴る", entered.join() === "door", entered.join());
  const idle = await ev("game.audio.enginePitch");
  await down("KeyW", "w");
  await adv(1);
  await up("KeyW", "w");
  await ok("エンジンの音が鳴り、速いほど高い", `game.audio.engineLevel > 0 && game.audio.enginePitch > ${idle}`);
  await down("Space", " ");
  await adv(2);
  await up("Space", " ");
  await heard();
  await tap("KeyE", "e");
  await adv(1);
  // 降りた所に住人がいると、話しかけられて声が鳴る
  const left = (await heard()).filter((name) => name !== "talk");
  check("降りると、扉の音が1回だけ鳴り、エンジンの音は消える",
    left.join() === "door" && await ev("game.audio.engineLevel === 0"), left.join());

  await go(home.x, home.z + home.r + 0.6);
  await adv(0.5);
  await heard();
  await tap("KeyE", "e");
  await adv(0.3);
  const switching = await heard();
  check("部屋へ入る暗転の間は、鳴らない", await ev("game.indoors") && switching.length === 0, switching.join());
  await adv(0.5);
  await tap("Space", " ");
  await adv(2);
  const indoors = await heard();
  check("部屋の中でも鳴る", indoors.join() === "jump,land", indoors.join());

  await tap("KeyM", "m");
  await tap("Space", " ");
  await adv(2);
  const muted = await heard();
  check("Mキーで消すと、鳴らない", !(await ev("game.audio.on")) && muted.length === 0, muted.join());
  await reload();
  await ok("消したことは、開き直しても残る", "!game.audio.on && document.getElementById('sound').getAttribute('aria-label').startsWith('音を鳴らす')");
  await click("#sound");
  check("画面のボタンで戻せる", await ev("game.audio.on") && await running());

  await adv(0.5);
  await heard();
  await setHidden(true);
  await tap("Space", " ");
  await adv(2);
  const away = await heard();
  await wait(300);
  check("ページが隠れると止まる", away.length === 0 && await ev("game.audio.state === 'suspended'"), away.join());
  await setHidden(false);
  check("ページへ戻ると、また鳴らせる", await running());

  await cmd("Page.addScriptToEvaluateOnNewDocument", { source: "delete window.AudioContext; delete window.webkitAudioContext;" });
  await reload();
  await tap("Space", " ");
  await adv(2);
  await ok("音の機能がなくても、遊べる", "typeof AudioContext === 'undefined' && game.audio.state === 'none' && game.audio.log.length === 0");
}
