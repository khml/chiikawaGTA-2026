// 服と着ぐるみを、お店のボタンだけで試着し、買い、着替える。4体と6点のすべての組み合わせを写真に残す。
import { meadow } from "../src/areas/meadow/area.js";
import { ITEMS } from "../src/shop.js";

const WEAR = ITEMS.filter(({ kind }) => kind === "clothes");

export default async function ({ adv, check, draw, ev, go, ok, phone, reload, shot, tap, cmd, wait, middleOf }) {
  const { shop: SHOP } = meadow;
  const press = async (selector, index) => {
    const [x, y] = await middleOf(selector, index);
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 7, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const click = async (selector, index) => {
    if (phone) return press(selector, index);
    await ev(`document.querySelectorAll('${selector}')[${index}].click()`);
  };
  const push = async (start) => {
    const index = await ev(`(()=>{const all=[...document.querySelectorAll('#shop-items button')];const i=all.findIndex(b=>b.getAttribute('aria-label').startsWith('${start}'));all[i].scrollIntoView({block:'center'});return i})()`);
    await click("#shop-items button", index);
    await adv(0.1);
  };
  const worn = () => ev("game.characters[game.active].clothesId");
  const open = async () => {
    await go(SHOP.x, SHOP.z);
    await adv(1);
    if (phone) await press("#prompt");
    else await tap("KeyE", "e");
    await adv(1);
  };

  await open();
  await ok("お店が開き、着る物の棚から始まる", "!document.getElementById('shop').hidden&&document.querySelector('#shop-shelves [aria-pressed=true]').textContent==='着る物'");
  await push("試着：恐竜");
  check("お金がなくても、試着した姿を見られる", (await worn()) === "dino");
  await shot("1try");
  await ok("試着では、お金が減らず、持ち物にもならない", "game.board.money===0&&!game.shop.owned.has('dino')&&game.shop.clothes.every(c=>!c)");
  await push("試着：恐竜");
  check("試着をやめると、元の姿に戻る", (await worn()) === null);

  const total = WEAR.reduce((sum, { price }) => sum + price, 0);
  await ev(`game.board.money=${total + 150}`);
  await click("#shop-shelves button", 1);
  await click("#shop-shelves button", 0);
  await adv(0.1);
  await push("赤いリボン");
  const failed = [];
  for (const { id, name } of WEAR) {
    await push(name);
    if ((await worn()) !== id) failed.push(name);
  }
  check("6点すべてを買うと、その場で着る", !failed.length, failed.join());
  await ok("合計の値段どおりに減る", "game.board.money===0");
  await ok("着ぐるみの間は、帽子が隠れる", "game.characters[game.active].hatId==='ribbon'&&!game.characters[game.active].hat.visible");
  await push(WEAR.at(-1).name);
  await ok("脱ぐと、着る前の帽子が戻る", "game.characters[game.active].clothesId===null&&game.characters[game.active].hat.visible");
  await push("マント");
  check("別の服に着替えられる", (await worn()) === "cape");
  // 送った行は固定した見出しの下に入るので、先頭に戻してから測る
  await ev("document.getElementById('shop').scrollTop=0");
  const over = await ev(`(()=>{const shown=[...document.querySelectorAll('#shop button')].filter(b=>b.offsetWidth);const box=document.getElementById('shop').getBoundingClientRect();
    const rects=shown.map(b=>[b.getAttribute('aria-label')||b.textContent,b.getBoundingClientRect()]);
    return [...rects.filter(([,r])=>r.left<box.left||r.right>box.right+1).map(([n])=>n+'がはみ出す'),
      ...rects.flatMap(([n,a],i)=>rects.slice(i+1).filter(([,b])=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1).map(([m])=>n+'と'+m))].join()})()`);
  check("お店のボタンが、はみ出さず、重ならない", !over, over);
  await shot("2shop");
  await click("#shop-close", 0);
  await reload();
  await ok("開き直しても、服と帽子が残る", "game.characters[0].clothesId==='cape'&&game.characters[0].hatId==='ribbon'");
  if (phone) return;

  await ev("document.querySelectorAll('.panel').forEach(p=>p.style.visibility='hidden')");
  const [x, z] = [SHOP.x, SHOP.z + 2];
  for (const { id } of WEAR) {
    await ev(`game.characters.forEach(c=>c.wear({clothes:'${id}'}))`);
    for (const [side, turn] of [["a", 0.35], ["b", Math.PI + 0.7]]) {
      const line = () => ev(`game.characters.forEach((c,i)=>{c.position.set(${x}+[0.55,-0.55,1.65,-1.65][i],0,${z});c.object.rotation.y=${turn}});Object.assign(game.view,{yaw:0,pitch:0.14,distance:3.4,target:null,sinceDrag:0})`);
      await line();
      await adv(0.05);
      await line();
      await draw();
      await shot(`${id}-${side}`);
    }
  }
}
