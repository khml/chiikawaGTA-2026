// 路地を歩いて隠れた場所を見つけ、記録とお礼が残り、図鑑の中の一覧で見返せることを、キー（PC）かタッチの操作で確かめる。
import { NOOKS, PASSAGES } from "../src/areas/meadow/nooks.ts";

export default async function ({ adv, check, cmd, down, ev, go, middleOf, ok, phone, reload, shot, tap, up, wait }) {
  const touch = async (type, points) => {
    await cmd("Input.dispatchTouchEvent", { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
    await wait(60);
  };
  const press = async (selector, index) => {
    await touch("touchStart", [[7, ...(await middleOf(selector, index))]]);
    await touch("touchEnd", []);
  };
  const found = () => ev("game.features.get('nooks').book.found.size");
  const me = "game.characters[game.active]";

  /** 画面の上向きへ歩く。スマートフォンは左下のスティックを倒す。 */
  const walk = async (seconds) => {
    if (!phone) {
      await down("KeyW", "w");
      await adv(seconds);
      return up("KeyW", "w");
    }
    const [x, y] = [80, phone[1] - 120];
    await touch("touchStart", [[3, x, y]]);
    // 走りにならない浅さで倒す
    await touch("touchMove", [[3, x, y - 30]]);
    await adv(seconds);
    await touch("touchEnd", []);
  };

  await ev("game.clock.set(0);game.views.forEach(v=>v.traffic.cars.length=0);if(!game.together)document.getElementById('gather').click()");

  const lane = PASSAGES.houses;
  const x = (lane.minX + lane.maxX) / 2;
  await go(x, lane.maxZ + 1);
  await ev(`game.characters.forEach((c,i)=>i!==game.active&&c.position.set(${x}+i-2,0,${lane.maxZ + 3}));Object.assign(game.view,{yaw:0})`);
  await adv(1);
  await walk(2.5);
  await adv(0.3);
  await shot("1alley");
  await ok("路地の中で、塀に引っかからず奥へ進める", `${me}.position.z < ${lane.maxZ - 1} && Math.abs(${me}.position.x - ${x}) < 0.4`);
  await walk(6);
  await adv(1);
  check("路地を歩いて抜けると、ねこの裏庭が見つかる", (await found()) === 1, await ev("document.getElementById('toast').textContent"));
  await ok("仲間もついて来る", `game.characters.every(c=>c.position.distanceTo(${me}.position) < 4)`);
  await shot("2cats");

  for (const nook of NOOKS.slice(1, 4)) {
    await go(nook.x, nook.z);
    await adv(4);
  }
  await ok("4か所で、お礼の家具を1つもらう", "game.shop.owned.has('nook-cushion') && !game.shop.owned.has('nook-lantern')");

  if (phone) {
    await press("#menu-button");
    const index = await ev("[...document.querySelectorAll('#menu button')].findIndex(b=>b.textContent==='図鑑')");
    await press("#menu button", index);
  } else await tap("KeyB", "b");
  await adv(0.2);
  if (phone) await press("#field-guide .tabs button", 1);
  else await ev("document.querySelectorAll('#field-guide .tabs button')[1].click()");
  await ok("図鑑の中の「ひみつの場所」で、見つけた4か所の名前と、残りの手がかりが見える",
    `document.querySelectorAll('#field-guide ul.nooks li').length===12 && document.querySelectorAll('#field-guide ul.nooks li.unknown').length===8 && document.querySelector('#field-guide').textContent.includes('手がかり')`);
  await ok("一覧は画面の幅に収まり、切り替えは40px以上", `(()=>{const s=document.getElementById('field-guide');const b=s.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth+1&&s.scrollWidth<=s.clientWidth+1&&[...s.querySelectorAll('.tabs button')].every(t=>t.getBoundingClientRect().height>=40)})()`);
  await shot("3list");

  await reload();
  check("開き直しても、見つけた記録とお礼が残る", (await found()) === 4 && (await ev("game.shop.owned.has('nook-cushion')")));
}
