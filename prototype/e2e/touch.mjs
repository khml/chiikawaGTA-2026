// スマートフォンの画面と、指での操作。
import { door } from "./spots.mjs";
import { meadow } from "../src/areas/meadow/area.ts";
import { paths } from "./paths.mjs";
import { PHONES, SCREENS } from "./screens.mjs";

export const checks = {
  files: [paths.spots, paths.areas, paths.walls, paths.frames, paths.camera, paths.cast, paths.character, paths.actions,
    paths.crew, paths.daylight, paths.driving, paths.hud, paths.cars, paths.shop, paths.walkFeel, paths.driveFeel,
    paths.touch, paths.faces, paths.quality],
  quick: ({ name }) => name === "touch-390x844",
  suites: [...PHONES, ...SCREENS].map((phone) => ({ name: `touch-${phone.join("x")}`, file: "touch", phone })),
};

const { roadside, shop: SHOP } = meadow;

export default async function ({ adv, check, down, ev, middleOf, ok, phone, press, shot, together, touch, up, wait }) {
  await together();
  const [W, H] = phone;

  const mid = (id) => middleOf(`#${id}`);
  /** 重なったり、画面からはみ出したりしている部品。 */
  const collisions = (ids) =>
    ev(
      `(()=>{const boxes=${JSON.stringify(ids)}.map(i=>[i,document.getElementById(i).getBoundingClientRect()]);const bad=[];for(const [a,r] of boxes){if(!r.width||r.left<0||r.top<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5)bad.push(a+" はみ出し");for(const [b,q] of boxes)if(a<b&&r.left<q.right&&q.left<r.right&&r.top<q.bottom&&q.top<r.bottom)bad.push(a+" と "+b)}return bad.join("、")})()`,
    );
  const over = await collisions(["mission", "side", "who-button", "menu-button", "stick", "jump", "guide"]);
  await ok(
    "スマホの画面と分かり、キーの案内が消える",
    "document.body.classList.contains('touch')&&getComputedStyle(document.querySelector('#characters .key')).display==='none'",
  );
  check("部品が重ならず画面に収まる", !over, over);
  await shot("1start");
  await ev(
    "game.traffic.cars.length=0;game.villagers.list.forEach(v=>Object.assign(v,{greeting:1e9,friend:{x:v.x,z:v.z+1}}))",
  );
  const [sx, sy] = await mid("stick");
  await ev(
    "window.p0=game.characters[0].position.clone();window.fwd=[-Math.sin(game.view.yaw),-Math.cos(game.view.yaw)]",
  );
  await touch("touchStart", [[1, sx, sy]]);
  await touch("touchMove", [[1, sx, sy - 28]]);
  await adv(1);
  await ok(
    "少し倒すと、その向きへ歩く",
    "(()=>{const c=game.characters[0],d=(c.position.x-p0.x)*fwd[0]+(c.position.z-p0.z)*fwd[1];return c.clip==='Walk'&&d>.5&&d<1.1})()",
  );
  await touch("touchMove", [[1, sx, sy - 90]]);
  await adv(0.6);
  await ok("大きく倒すと走る", "game.characters[0].clip==='Run'");
  const [jx, jy] = await mid("jump");
  await touch("touchStart", [
    [1, sx, sy - 90],
    [2, jx, jy],
  ]);
  await adv(0.15);
  await ok("走りながらジャンプできる", "game.characters[0].position.y>.1&&!!game.held.stick");
  await touch("touchEnd", [[1, sx, sy - 90]]);
  const lx = W * 0.75,
    ly = H * 0.5;
  await ev("window.y0=game.view.yaw");
  await touch("touchStart", [
    [1, sx, sy - 90],
    [3, lx, ly],
  ]);
  await touch("touchMove", [
    [1, sx, sy - 90],
    [3, lx - 60, ly],
  ]);
  await adv(0.05);
  await ok("走りながら見回せる", "Math.abs(game.view.yaw-y0-.36)<.02&&!!game.held.stick");
  await touch("touchEnd", [[1, sx, sy - 90]]);
  await touch("touchEnd", []);
  await adv(0.6);
  await ok("指を離すと止まる", "game.held.stick===null&&game.characters[0].clip==='Idle'");
  // 地図を広げずに、click が届いたことだけを数える
  await ev("window.taps=0;document.getElementById('map').addEventListener('click',(e)=>{e.stopImmediatePropagation();taps++},{capture:true,once:true})");
  const [mx, my] = await mid("map");
  await touch("touchStart", [[1, sx, sy]]);
  for (const dy of [15, 30, 45, 60]) await touch("touchMove", [[1, sx, sy - dy]]);
  await touch("touchEnd", []);
  await touch("touchStart", [[1, mx, my]]);
  await touch("touchEnd", []);
  await wait(300);
  await ok("スティックを離した直後のタップも届く", "taps===1");
  await ev("window.d0=game.view.distance;window.y0=game.view.yaw");
  const cy = H * 0.5;
  await touch("touchStart", [
    [4, W * 0.6, cy],
    [5, W * 0.75, cy],
  ]);
  await touch("touchMove", [
    [4, W * 0.55, cy],
    [5, W * 0.85, cy],
  ]);
  await ok("2本指を広げると近づき、向きは変わらない", "game.view.distance<d0*.7&&game.view.yaw===y0");
  await touch("touchEnd", []);
  await ev("game.view.distance=d0");
  {
    await press(await mid("who-button"));
    await press(await middleOf("#who-list button", 1));
    await adv(0.1);
    await ok("キャラを交代できる", "game.active===1");
  }
  await ev(`game.characters[1].position.set(${door.x},0,${door.z})`);
  await adv(0.4);
  await ok("乗る案内からキー名が消える", "document.getElementById('prompt').textContent==='車に乗る'");
  await press(await mid("prompt"));
  await adv(1);
  await ok("案内を押すと1回だけ反応して車に乗る", "game.driving===0");
  const o2 = await collisions(["mission", "side", "who-button", "menu-button", "stick", "gas", "pedal", "prompt", "speed"]);
  check("運転中も部品が重ならない", !o2, o2);
  const rr = roadside("E", "F", 0.12);
  await ev(
    `(()=>{Object.assign(game.cars[0].state,{x:${rr.x},z:${rr.z},heading:${rr.heading},speed:0,steer:0});game.view.yaw=${rr.heading}+Math.PI})()`,
  );
  const [gx, gy] = await mid("gas"),
    [bx, by] = await mid("pedal");
  await touch("touchStart", [[1, gx, gy]]);
  await adv(1.2);
  await ok("アクセルで進む", "game.cars[0].state.speed>4");
  await shot("2drive");
  await touch("touchStart", [
    [1, gx, gy],
    [2, sx, sy],
  ]);
  await touch("touchMove", [
    [1, gx, gy],
    [2, sx - 50, sy],
  ]);
  await ev("window.h0=game.cars[0].state.heading");
  await adv(0.4);
  await ok("アクセルを踏みながら左へ曲がる", "game.cars[0].state.heading-h0>.1");
  await touch("touchEnd", []);
  await touch("touchStart", [[3, bx, by]]);
  await adv(2.2);
  await ok("ブレーキで止まり、踏み続けるとバックする", "game.cars[0].state.speed<0");
  await touch("touchEnd", []);
  {
    /** 車を道の端へ戻して speed で走らせ、スティックを倒す。 */
    const tiltFrom = async (speed, dx, dy) => {
      await ev(`Object.assign(game.cars[0].state,{x:${rr.x},z:${rr.z},heading:${rr.heading},speed:${speed},steer:0})`);
      await touch("touchStart", [[1, sx, sy]]);
      await touch("touchMove", [[1, sx + dx, sy + dy]]);
    };
    await tiltFrom(0, 0, -50);
    await adv(1);
    await ok("アクセルを押さず、スティックを上へ倒すと進む", "!game.held.gas&&game.cars[0].state.speed>3");
    await touch("touchEnd", []);
    await adv(4);
    await ok("スティックを離すと止まる", "game.cars[0].state.speed===0");
    for (const [name, dx] of [["左", -50], ["右", 50]]) {
      await tiltFrom(0, dx, 0);
      await adv(0.8);
      await ok(`スティックを${name}へ倒すと、進みながら${name}へ曲がる`,
        `game.cars[0].state.speed>2&&(game.cars[0].state.heading-(${rr.heading}))*${-Math.sign(dx)}>.1`);
      await touch("touchEnd", []);
    }
    await tiltFrom(6, 0, 50);
    await adv(0.3);
    await ok("スティックを下へ倒すと減速する", "game.cars[0].state.speed>0&&game.cars[0].state.speed<4");
    await adv(1.2);
    await ok("止まったあとも下へ倒し続けると、後退する", "game.cars[0].state.speed<0");
    await touch("touchEnd", []);
    await tiltFrom(6, 0, -50);
    await touch("touchStart", [
      [1, sx, sy - 50],
      [2, bx, by],
    ]);
    await adv(0.3);
    await ok("スティックを前へ倒したままでも、ブレーキで減速する", "game.held.stick.y<-.5&&game.cars[0].state.speed<4");
    await touch("touchEnd", []);
    await tiltFrom(4, 0, -50);
    const [x, y] = await mid("prompt");
    await touch("touchStart", [
      [1, sx, sy - 50],
      [2, x, y],
    ]);
    await ev("window.s0=game.driving");
    await adv(0.8);
    await ok("スティックを倒したままでも、止まって降りられる",
      "s0===0&&game.held.stick.y<-.5&&game.driving===-1&&game.cars[0].state.speed===0");
    await touch("touchEnd", []);
    await ev("(()=>{const [p]=game.cars[0].exits();game.characters[1].position.set(p.x,0,p.z)})()");
    await adv(0.4);
    await press(await mid("prompt"));
    await adv(1);
    await ok("もう一度乗れる", "game.driving===0");
  }
  await adv(1.8);
  await touch("touchStart", [[1, gx, gy]]);
  await adv(0.3);
  {
    const [x, y] = await mid("prompt");
    await touch("touchStart", [
      [1, gx, gy],
      [2, x, y],
    ]);
    await adv(2);
  }
  await ok(
    "アクセルを踏んだままでも降りられ、勝手に歩き出さない",
    "game.driving===-1&&game.characters[1].clip==='Idle'",
  );
  await touch("touchEnd", []);
  await ok("踏みっぱなしが残らない", "!game.held.gas&&!game.held.stick");
  await ev(`game.board.money=700;game.characters[1].position.set(${SHOP.x},0,${SHOP.z})`);
  await adv(1);
  await press(await mid("prompt"));
  await adv(1.5);
  await ok(
    "お店が開き、操作ボタンが消える",
    "!document.getElementById('shop').hidden&&!document.getElementById('jump').offsetWidth",
  );
  await shot("3shop");
  {
    const [x, y] = await middleOf('#shop-items button[aria-label^="赤いリボン"]');
    await press([x, y]);
    await wait(300);
  }
  await ok("指で買い物ができる", "game.characters[1].hatId==='ribbon'&&game.board.money===550");
  await ok(
    "お店の商品を最後まで見られる",
    "(()=>{const s=document.getElementById('shop');s.scrollTop=1e4;const r=[...document.querySelectorAll('#shop-items li:not([hidden])')].pop().getBoundingClientRect();s.scrollTop=0;return r.bottom<=innerHeight+1&&r.top>0})()",
  );
  await press(await mid("shop-close"));
  await wait(300);
  await ok(
    "閉じると操作ボタンが戻る",
    "document.getElementById('shop').hidden&&document.getElementById('jump').offsetWidth>0",
  );
  await ev("game.view.yaw=.5");
  await adv(6);
  await ok("操作説明は少しすると消える", "!document.getElementById('guide').offsetWidth");
  await down("KeyW", "w");
  await up("KeyW", "w");
  await ok("キーを押すとPC用の表示に戻る", "!document.body.classList.contains('touch')");
}
