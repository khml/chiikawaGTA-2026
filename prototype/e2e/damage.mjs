// 車の傷み。見た目の段階、壊れて降りる、直る、依頼の続行と、壊れた案内が出た画面の重なり。
import { door, inside } from "./spots.mjs";
import { meadow } from "../src/areas/meadow/area.ts";
import { paths } from "./paths.mjs";
import { PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.spots, paths.actions, paths.driving, paths.streets, paths.hud, paths.cars, paths.damage, paths.tuning,
    paths.shake, paths.exit, paths.repair],
  suites: [
    { name: "damage" },
    ...PHONES.map((phone) => ({ name: `damage-${phone.join("x")}`, file: "damage", phone })),
  ],
};

const { roadside, missions: [mission] } = meadow;
const TIMES = [["day", 0], ["night", 300]];

export default async function ({ adv, check, ev, go, ok, phone, press, put, shot, tap, together }) {
  await together();
  await ev("game.traffic.cars.length=0");
  const board = async () => {
    await tap("KeyE", "e");
    await adv(1);
  };
  const road = roadside("E", "F", 0.3);

  // 依頼を受けてから車に乗る
  await go(mission.start.x, mission.start.z);
  await adv(0.2);
  await go(door.x, door.z);
  await adv(0.2);
  await board();
  await ok("依頼を受けて車に乗る", "game.board.active&&game.driving===0");

  await put(road.x, road.z, road.heading);
  if (!phone) {
    for (const [time, clock] of TIMES) {
      await ev(`game.clock.set(${clock})`);
      for (const amount of [0, 25, 50, 75]) {
        await ev(`game.cars[0].damage.amount=${amount}`);
        for (const [side, turn] of [["back", Math.PI], ["front", Math.PI + 2.5]]) {
          await ev(`Object.assign(game.view,{yaw:${road.heading + turn},pitch:.35,distance:3.4,target:null})`);
          await adv(1.5);
          await shot(`damage-${time}-${amount}-${side}`);
        }
      }
    }
    await ev("game.clock.set(0)");
  }

  // 壁の代わりに別の車へ正面からぶつけて、最後の傷みを与える
  await ev(`(()=>{const [a,,]=game.cars;const t=game.cars[1].state;window.parkedAt={...t};
    const f={x:Math.sin(a.state.heading),z:Math.cos(a.state.heading)};
    Object.assign(t,{x:a.state.x+f.x*3.2,z:a.state.z+f.z*3.2,heading:a.state.heading});game.cars[1].place();
    a.damage.amount=95;a.state.speed=8})()`);
  await adv(0.3);
  await ok("ぶつかると傷みきる", "game.cars[0].damage.wrecked");
  // 知らせは数秒で消えるので、降りた直後に調べて撮る
  for (let i = 0; i < 40 && (await ev("game.driving>=0")); i++) await adv(0.25);
  await ok(
    "傷みきった車は止まり、全員が降りる",
    "game.driving===-1&&game.cars[0].state.speed===0&&game.characters.every(c=>!c.riding)",
  );
  await ok("降りたキャラは物や車に埋まらない", `!${inside}`);
  await ok("車が壊れたと知らせる", "document.getElementById('toast').textContent==='車がこわれた！'&&!document.getElementById('toast').hidden");
  // キーを押すとPCの並びに切り替わるので、画面に触れて戻してから測る
  if (phone) {
    await press([phone[0] / 2, phone[1] / 3]);
    await ok("スマホの並びで測る", "document.body.classList.contains('touch')");
  }
  const bad = await ev(`(()=>{const boxes=["mission","side","characters","toast","turn","prompt","help","stick","jump"]
    .map(i=>document.getElementById(i)).filter(e=>e&&e.getClientRects().length&&getComputedStyle(e).visibility!=="hidden"&&getComputedStyle(e).opacity!=="0")
    .map(e=>[e.id,e.getBoundingClientRect()]);const bad=[];for(const [a,r] of boxes){if(r.left<0||r.top<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5)bad.push(a+" はみ出し");
    for(const [b,q] of boxes)if(a<b&&r.left<q.right&&q.left<r.right&&r.top<q.bottom&&q.top<r.bottom)bad.push(a+" と "+b)}return bad.join("、")})()`);
  check("壊れた案内がほかの部品と重ならない", !bad, bad);
  await shot("damage-wrecked");

  await adv(1);
  await ev("game.characters[game.active].position.set(game.cars[0].state.x+1.4,0,game.cars[0].state.z)");
  await adv(0.2);
  await board();
  await ok("壊れた車には乗れない", "game.driving!==0");
  if (!phone) {
    await ev("Object.assign(game.view,{pitch:.4,distance:4,target:null})");
    for (const [time, clock] of TIMES) {
      await ev(`game.clock.set(${clock})`);
      await adv(1.5);
      await shot(`damage-${time}-100`);
    }
    await ev("game.clock.set(0)");
  }

  // 依頼は、ほかの車に乗り換えて続ける
  await ev("if(game.driving>=0)throw new Error('車に乗ったまま');Object.assign(game.cars[2].state,{x:game.cars[0].state.x+12,z:game.cars[0].state.z,speed:0});game.cars[2].place();game.characters[game.active].position.set(game.cars[2].state.x+1.3,0,game.cars[2].state.z)");
  await adv(0.3);
  await board();
  await ok("ほかの車へ乗り換えられる", "game.driving===2&&game.board.active");
  await ev("window.money=game.board.money;window.left=game.board.targets.length;window.text=game.board.text;const g=game.board.targets[0];Object.assign(game.cars[2].state,{x:g.x,z:g.z,speed:0})");
  await adv(0.2);
  await ok("乗り換えた車で依頼が進む", "game.board.money>window.money||(game.board.active&&(game.board.targets.length<window.left||game.board.text!==window.text))");
  await tap("KeyE", "e");
  await adv(1);

  await adv(30);
  await ok("傷みきった車は30秒で直る", "game.cars[0].damage.amount===0");
  await ev("game.characters[game.active].position.set(game.cars[0].state.x+1.4,0,game.cars[0].state.z)");
  await adv(0.3);
  await board();
  await ok("直った車にまた乗れる", "game.driving===0");
}
