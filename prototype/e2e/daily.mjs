// 日替わりの依頼を、掲示板で受けて5つの型すべて終える。同じ日の報酬が1回だけになることも見る。
import * as AREAS from "../src/areas/index.js";
import { dailiesFor, TYPES } from "../src/daily.ts";
import { createWorld } from "../src/world.js";
import { createPilot } from "./pilot.mjs";

/** 5つの型がそろうまでの、日付と型の組。 */
function schedule() {
  const world = createWorld(Object.values(AREAS));
  const picked = new Map();
  // 今日に当たる日付を使うと、竿を持つ前に決まった依頼が出て、釣りが選ばれない
  for (let day = 1; picked.size < TYPES.length && day < 90; day++) {
    const date = new Date(Date.UTC(2100, 0, day)).toISOString().slice(0, 10);
    for (const { type } of dailiesFor(date, world, { rod: true })) if (!picked.has(type)) picked.set(type, date);
  }
  return [...picked].map(([type, date]) => ({ type, date }));
}

export default async function (tools) {
  const { adv, check, cmd, ev, go, middleOf, ok, phone, reload, shot, tap } = tools;
  const pilot = createPilot(tools);
  const me = "game.characters[game.active].position";
  const money = () => ev("game.shop.wallet.money");
  const active = () => ev("game.board.active");

  async function press(selector, index = 0) {
    await ev(`document.querySelectorAll(${JSON.stringify(selector)})[${index}].scrollIntoView({ block: 'nearest' })`);
    const [x, y] = await middleOf(selector, index);
    if (phone) {
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await adv(0.2);
  }
  const menu = async (label) => {
    await press("#menu-button");
    await press("#menu button", await ev(`[...document.querySelectorAll('#menu button')].findIndex(b => b.textContent === '${label}')`));
  };
  const act = () => (phone ? press("#prompt") : tap("KeyE", "e"));

  async function openNotice() {
    if (phone) return menu("依頼の掲示板");
    const spot = await ev("game.areas.find(a => a.notice).notice");
    await go(spot.x, spot.z);
    await adv(0.3);
    await act();
    await adv(0.2);
  }

  /** 少し手前に置いて、最後は歩いて着く。 */
  async function walkTo(target, until) {
    await ev(`${me}.set(${target.x}, 0, ${target.z - 2.4}); game.view.target = null`);
    await adv(0.1);
    await pilot.go(target, { until });
    await pilot.stop();
  }

  const PLAY = {
    async deliver() {
      const target = () => ev("(({ x, z }) => ({ x, z }))(game.board.targets[0])");
      await walkTo(await target(), "game.board.stageIndex === 1");
      await walkTo(await target(), "!game.board.active");
    },
    async collect() {
      while (await ev("game.board.active && game.board.targets.length > 2")) {
        const { x, z } = await ev("(({ x, z }) => ({ x, z }))(game.board.targets[0])");
        await go(x, z);
        await adv(0.3);
      }
      while (await active()) await walkTo(await ev("(({ x, z }) => ({ x, z }))(game.board.targets[0])"), `!game.board.active || game.board.targets.length < ${await ev("game.board.targets.length")}`);
    },
    async find() {
      await shot("2find");
      await walkTo(await ev("(({ x, z }) => ({ x, z }))(game.board.targets.find(t => t.hidden))"), "!game.board.active");
    },
    async photo() {
      await walkTo(await ev("(({ x, z }) => ({ x, z }))(game.board.targets[0])"), "true");
      if (phone) await menu("写真を撮る");
      else await tap("KeyP", "p");
      await adv(0.3);
      await press("#photo-shoot");
      await adv(0.3);
      await press("#photo-close");
    },
    async fish() {
      const { x, z } = await ev("(({ x, z }) => ({ x, z }))(game.board.targets[0])");
      await go(x, z);
      await adv(0.3);
      await act();
      await ok("依頼の途中でも、竿を出せる", "game.features.get('fishing').phase === 'waiting'");
      await shot("3fish");
      for (let i = 0; i < 80 && await ev("game.features.get('fishing').phase") !== "bite"; i++) await adv(0.1);
      if (phone) await press("#jump");
      else await tap("Space", " ");
      await adv(1);
    },
  };

  if (phone) await ev("dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' }))");
  await ev("game.shop.receive('rod'); game.shop.save()");
  for (const [i, { type, date }] of schedule().entries()) {
    await ev(`location.hash = 'day=${date}'`);
    await adv(0.3);
    await openNotice();
    const row = `#notice li[data-daily=${type}]`;
    await ok(`${type}: 掲示板に今日の3つが出て、押す所は40px以上`, `(() => {
      const buttons = [...document.querySelectorAll('#notice li.daily-row button')];
      const panel = document.getElementById('notice').getBoundingClientRect();
      return buttons.length === 3 && panel.right <= innerWidth + .5 && buttons.every(b => b.getBoundingClientRect().height >= 39.5) })()`);
    if (!i) await shot("1notice");
    const reward = await ev(`Number(document.querySelector('${row}').textContent.match(/報酬 (\\d+)円/)?.[1])`);
    const before = await money();
    await press(`${row} button`);
    await adv(0.3);
    await ok(`${type}: 受けると始まる`, `game.board.active && game.board.current.title.startsWith('日替わり')`);
    await PLAY[type]();
    await adv(0.3);
    const earned = (await money()) - before;
    check(`${type}: 終えると、書かれた報酬をもらえる`, !(await active()) && earned === reward, `${earned} / ${reward} ${await ev("document.getElementById('toast').textContent")}`);
    await reload();
    if (phone) await ev("dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' }))");
    await adv(0.3);
    await openNotice();
    await ok(`${type}: 開き直しても、同じ日には受け直せない`, `document.querySelector('${row} button').disabled`);
    await press("#notice-close");
  }
}
