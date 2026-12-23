// 商店街の4軒。扉の前から入り、帳場まで歩き、買って、外へ出るまでを、キーと指で行う。昼と夜の通りも写す。
import { STOREFRONTS } from "../src/areas/meadow/shopping.ts";
import { STORES } from "../src/shop.ts";

const BUYS = { clothesShop: "赤いリボン", furnitureShop: "花びん", bakery: "くるみパン", toyShop: "おもちゃの汽車" };

export default async function ({ adv, check, cmd, draw, ev, go, middleOf, ok, phone, shot, tap, wait }) {
  const touch = async (x, y) => {
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const asPhone = async () => {
    if (!phone) return;
    await ev("dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}))");
    await adv(0.1);
  };
  const press = async () => {
    if (!phone) await tap("KeyE", "e");
    else {
      await asPhone();
      await touch(...await middleOf("#prompt"));
    }
    await adv(0.5);
  };
  const walk = async (key, seconds) => {
    const code = `Key${key.toUpperCase()}`;
    if (phone) {
      await asPhone();
      const [x, y] = await middleOf("#stick");
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ id: 1, x, y: y + (key === "w" ? -90 : 90) }] });
      await wait(80);
      await adv(seconds);
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await wait(80);
    } else {
      await cmd("Input.dispatchKeyEvent", { type: "keyDown", code, key });
      await adv(seconds);
      await cmd("Input.dispatchKeyEvent", { type: "keyUp", code, key });
    }
    await adv(0.3);
  };
  const click = async (selector) => {
    if (phone) await touch(...await middleOf(selector));
    else await ev(`document.querySelector('${selector}').click()`);
    await adv(0.2);
  };
  const look = async (x, z, distance, pitch) => {
    await go(x, z);
    await ev(`Object.assign(game.view,{yaw:0,pitch:${pitch},distance:${distance},target:null,sinceDrag:0})`);
    await adv(0.3);
    await draw();
  };

  await ev("game.board.money=5000");
  for (const { room, x, z, r } of STOREFRONTS) {
    const { name } = STORES[room];
    await go(x, z + r + 0.6);
    await adv(0.5);
    await press();
    await ok(`${name}に入れる`, `game.room==='${room}'`);
    await walk("w", 5);
    await press();
    await ok(`${name}の帳場で、店の品の画面が開く`, `!document.getElementById('shop').hidden&&document.getElementById('shop-name').textContent==='${name}'`);
    const index = await ev(`(()=>{const all=[...document.querySelectorAll('#shop-items li')];const li=all.find(l=>l.querySelector('b').textContent==='${BUYS[room]}');if(!li||li.hidden)return -1;li.scrollIntoView({block:'center'});return all.indexOf(li)})()`);
    check(`${name}に${BUYS[room]}が並ぶ`, index >= 0);
    const before = await ev("game.board.money");
    await click(`#shop-items li:nth-child(${index + 1}) button`);
    check(`${name}で買うと、お金が減る`, (await ev("game.board.money")) < before);
    await draw();
    await shot(`${room}-inside`);
    await click("#shop-close");
    await walk("s", 7);
    await press();
    await ok(`${name}から外へ出る`, "game.room===null");
  }

  await ev("document.querySelectorAll('.panel').forEach(p=>p.style.visibility='hidden')");
  await look(16.1, 34.5, phone ? 12 : 15, 0.3);
  await shot("street-day");
  console.log("drawn-street", await ev("JSON.stringify([game.drawn.calls,game.drawn.triangles])"));
  await ev("game.clock.toggle()");
  await adv(12);
  await look(16.1, 34.5, phone ? 12 : 15, 0.3);
  await shot("street-night");
}
