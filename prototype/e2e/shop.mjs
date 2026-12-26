// 買い物と、その効果、保存。
import { door, overlap } from "./spots.mjs";
import { meadow } from "../src/areas/meadow/area.ts";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.spots, paths.character, paths.drawer, paths.actions, paths.screens, paths.shopping, paths.streets,
    paths.hud, paths.shop, paths.meal, paths.notice, paths.repair, paths.models],
  suites: [{ name: "shop" }],
};

const { roadside, shop: SHOP } = meadow;

export default async function ({ adv, down, ev, go, ok, put, reload, shot, tap, together, up }) {
  await together();

  const buy = async (n) =>
    ev(
      `(()=>{const b=[...document.querySelectorAll('#shop-items button')].find(b=>b.getAttribute('aria-label').startsWith('${n}'));if(b.disabled)return false;b.click();return true})()`,
    );
  await go(SHOP.x, SHOP.z);
  await adv(1);
  await ok("お店の前で案内が出る", "document.getElementById('prompt').textContent.includes('お店')");
  await tap("KeyE", "e");
  await adv(1.5);
  await ok(
    "Eで開き、0円では何も買えない",
    "!document.getElementById('shop').hidden&&[...document.querySelectorAll('#shop-items button:not(.try)')].every(b=>b.disabled)",
  );
  await ok(
    "保存できる環境では、消えるという案内を出さない",
    "document.getElementById('shop-unsaved').getClientRects().length===0",
  );
  await tap("Escape", "Escape");
  await adv(0.1);
  await ok("Escで閉じる", "document.getElementById('shop').hidden");
  await ev("game.board.money=3100");
  await tap("KeyE", "e");
  await adv(0.1);
  await buy("赤いリボン");
  await tap("Digit2", "2");
  await adv(0.5);
  await buy("麦わら帽子");
  await tap("Digit3", "3");
  await adv(0.5);
  await buy("王冠");
  await adv(1.5);
  await ok(
    "3体が別々の帽子をかぶる",
    "game.characters.map(c=>c.hatId).slice(0,3).join()==='ribbon,straw,crown'&&game.board.money===1450",
  );
  await shot("2usagi");
  await tap("Digit2", "2");
  await adv(2);
  await shot("3hachi");
  await tap("Digit1", "1");
  await adv(2);
  await shot("4chii");
  await buy("ターボ");
  await buy("金色");
  await buy("プリン");
  await ok("合計どおりに減る", "game.board.money===100");
  await ev("window.t0=JSON.stringify(game.traffic.cars.map(c=>c.x))");
  await adv(1);
  await ok(
    "買い物中は町の時間が止まる",
    "t0===JSON.stringify(game.traffic.cars.map(c=>c.x))&&game.shop.snackLeft===60",
  );
  await tap("KeyE", "e");
  await adv(0.1);
  await ok("Eで閉じる", "document.getElementById('shop').hidden");
  await ev("game.traffic.cars.length=0");
  await go(4.6, -1);
  await ev("game.view.yaw=0;window.z0=game.characters[0].position.z");
  await adv(0.3);
  await ev("z0=game.characters[0].position.z");
  await down("ShiftLeft", "Shift");
  await down("KeyW", "w");
  await adv(2);
  await up("KeyW", "w");
  await up("ShiftLeft", "Shift");
  await ok("プリンで走る速さが上がる", "Math.abs(game.characters[0].position.z-z0)/2>3");
  await go(door.x, door.z);
  await adv(0.3);
  await tap("KeyE", "e");
  await adv(1);
  await ev("game.traffic.cars.length=0");
  const rt = roadside("G", "H", 0.06);
  await put(rt.x, rt.z, rt.heading);
  await down("KeyW", "w");
  await adv(2.2);
  await ok("ターボで時速36kmを超える", "game.cars[0].state.speed*3.6>36");
  await up("KeyW", "w");
  await ok("最高速でも障害物にめり込まない", "!" + overlap);
  await reload();
  await adv(0.2);
  await ok(
    "開き直しても、お金と買った物が残る",
    "game.board.money===100&&game.characters.map(c=>c.hatId).slice(0,3).join()==='ribbon,straw,crown'&&game.cars[0].color==='#ffc21a'&&document.getElementById('money').textContent==='100円'",
  );
}
