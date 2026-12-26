// 車の乗り降りと運転、視点の回転。
import { door, inside, overlap } from "./spots.mjs";
import { meadow } from "../src/areas/meadow/area.ts";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.spots, paths.layout, paths.walls, paths.frames, paths.camera, paths.character, paths.build,
    paths.actions, paths.crew, paths.driving, paths.streets, paths.hud, paths.cars, paths.traffic, paths.driveFeel,
    paths.destruction, paths.damage, paths.tuning, paths.shake, paths.exit, paths.weather, paths.physics,
    paths.terrain, paths.action, paths.flying, paths.talents, paths.map, paths.sea],
  quick: true,
  suites: [{ name: "car" }],
};

const { nodes: NODES, roadside } = meadow;

export default async function ({ adv, check, down, ev, middleOf, mouse, ok, put, shot, tap, together, up }) {
  // ここで確かめるのは運転と当たり判定なので、区切りごとに傷みを直し、壊れて降りないようにする
  const repair = () => ev("game.cars[0].damage.repair()");
  const startAt = async (x, z, heading) => {
    await put(x, z, heading);
    await repair();
  };
  await together();
  await ev("game.traffic.cars.length=0");
  await adv(0.2);
  await ok("離れているときは乗る案内が出ない", "document.getElementById('prompt').hidden");
  for (const [k, g] of [
    ["KeyQ", 1],
    ["KeyR", -1],
  ]) {
    await ev("window.y0=game.view.yaw");
    await down(k);
    await adv(3);
    await up(k);
    await adv(0.5);
    await ok(
      k + "で歩行中に視点が1周以上回り、離すと止まる",
      `(game.view.yaw-y0)*${g}>6.28&&(game.view.yaw-y0)*${g}<7.4`,
    );
  }
  {
    const [x, y] = await middleOf("#turn-left");
    await ev("window.y0=game.view.yaw");
    await mouse("mousePressed", x, y);
    await adv(1);
    await mouse("mouseReleased", x, y);
    await adv(0.5);
    await ok("マウスで視点ボタンを押している間だけ回る", "Math.abs(game.view.yaw-y0-2.4)<.1");
  }
  await ev("game.view.yaw=.5");
  await shot("0turn");
  await tap("KeyE", "e");
  await ok("離れていると乗れない", "game.driving===-1");
  await ev(`game.characters[0].position.set(${door.x},0,${door.z})`);
  await adv(0.5);
  await ok(
    "近づくと案内が出る",
    "document.getElementById('prompt').textContent==='E：車に乗る'&&!document.getElementById('prompt').hidden",
  );
  await tap("KeyE", "e");
  await adv(1);
  await ok(
    "乗車して全員席に着く",
    "game.driving===0&&game.characters.every((c,i)=>c.position.distanceTo(game.cars[0].seat(i))<.01)",
  );
  const r1 = roadside("E", "F", 0.12);
  await startAt(r1.x, r1.z, r1.heading);
  await down("KeyW");
  await adv(2);
  await ok("アクセルで前進する", `game.cars[0].state.x>${r1.x}+6&&` + "game.cars[0].state.speed>7");
  await shot("3drive");
  await up("KeyW");
  await down("Space", " ");
  await adv(1);
  await up("Space", " ");
  await ok("急ブレーキで止まる", "game.cars[0].state.speed===0");
  await down("KeyS", "s");
  await adv(1);
  await up("KeyS", "s");
  await ok("Sでバックする", "game.cars[0].state.speed<-1");
  const r2 = roadside("F", "I", 0.15);
  await startAt(r2.x, r2.z, r2.heading);
  await down("KeyW");
  await adv(0.8);
  await down("KeyA", "a");
  await adv(0.8);
  await ok("走りながらAで左へ曲がる", `game.cars[0].state.heading>${r2.heading}+.2`);
  await up("KeyA", "a");
  await up("KeyW");
  await tap("Digit2", "2");
  await adv(0.1);
  await ok(
    "交代すると運転手が替わる",
    "game.active===1&&game.characters[1].position.distanceTo(game.cars[0].seat(0))<.01",
  );
  await startAt(r2.x, r2.z, r2.heading);
  await down("KeyW");
  await adv(1.5);
  await up("KeyW");
  await tap("KeyE", "e");
  await adv(0.1);
  await ok("走行中のEではすぐ降りない", "game.driving===0");
  await adv(1.5);
  await ok("止まってから降りる", "game.driving===-1&&game.characters.every(c=>c.position.y===0)");
  await ok("降りた場所が障害物や車と重ならない", "!(" + inside + ")");
  await tap("KeyE", "e");
  await adv(1);
  await startAt(-9, -1.6, Math.PI);
  await down("KeyW");
  await adv(3);
  await up("KeyW");
  await ok(
    "巨大プリンに正面から当たると止まる",
    "!(" + overlap + ")&&game.cars[0].state.speed<.3&&game.cars[0].state.z>-5.8",
  );
  await tap("KeyE", "e");
  await adv(1);
  await ok("プリンの前でも降りられて埋まらない", "game.driving===-1&&!(" + inside + ")");
  await ev("game.characters[1].position.set(game.cars[0].state.x+1.6,0,game.cars[0].state.z)");
  await adv(0.1);
  await tap("KeyE", "e");
  await adv(1);
  let bad = 0,
    lim = 0;
  for (const [k, h] of [
    ["KeyA", 0],
    ["KeyD", 1],
    ["KeyA", 2],
    ["KeyD", 3],
    ["KeyA", 4],
    ["KeyD", 5],
  ]) {
    const nd = Object.values(NODES)[h + 1];
    await startAt(nd.x, nd.z, h);
    await down("KeyW");
    for (let i = 0; i < 12; i++) {
      if (i % 3 == 0) await down(k);
      if (i % 3 == 1) await up(k);
      await adv(0.5);
      if (await ev(overlap)) bad++;
      if (await ev("!game.cars[0].circles.every(c=>game.bounds.some(b=>c.x>=b.minX&&c.x<=b.maxX&&c.z>=b.minZ&&c.z<=b.maxZ))")) lim++;
    }
    await up("KeyW");
    await up(k);
  }
  await ok("36秒を最後まで運転していた", "game.driving===0");
  check(`36秒の乱暴な運転でめり込まない`, !bad, bad);
  check("町と、となりへの通路の外へ出ない", !lim, lim);
  // 壊れ方そのものは break で確かめる。ここでは、運転から当たり判定と知らせまでのつながりを見る
  // 手前にほかの物がない茂みを選ぶ。道の位置が変わっても成り立つよう、場所は決め打ちしない
  const rush = `(()=>{const c=game.cars[0];c.state={x:bush.x,z:bush.z-bush.r-2,heading:0,speed:6,steer:0};c.place();})()`;
  await ev(`window.seen=[];window.bush=game.areas[0].obstacles.find(o=>o.kind==='bush'&&
    game.areas[0].obstacles.every(p=>p===o||!('r' in p)||[0,1,2,3,4].every(d=>Math.hypot(p.x-o.x,p.z-(o.z-d))>p.r+1.2)))`);
  await ev(`game.destruction.register(['bush'],{broke:e=>seen.push('broke '+e.id),restored:e=>seen.push('restored '+e.id)})`);
  await repair();
  await ev(rush);
  await adv(0.6);
  await ok("茂みにぶつかると壊れて知らせが届き、当たり判定から外れる",
    "seen.includes('broke '+bush.id)&&!game.obstacles.includes(bush)");
  await startAt(0, 0, 0);
  await ev("game.cars[0].state={...game.cars[0].state,x:bush.x>0?-20:20,z:bush.z>0?-20:20,speed:0}");
  await adv(61);
  await ok("離れて60秒たつと戻って知らせが届く", "seen.includes('restored '+bush.id)&&!game.destruction.isBroken(bush.id)");
  await tap("KeyE", "e");
  await adv(2);
  // 止めてある車は、物理の計算を休む。休んでいても、触れた人や車には今までと同じに応える
  const rest = roadside("E", "F", 0.5);
  await ev(`window.parked=game.cars[1];window.body=game.features.get("loose").bodies.get(parked);
    window.park=()=>{parked.damage.repair();Object.assign(parked.state,{x:${rest.x},z:${rest.z},heading:${rest.heading},speed:0});parked.place()};
    window.pose=()=>{const {x,z,heading}=parked.state;return [x,z,heading,...parked.tilt.toArray()].map((n)=>n.toFixed(3)).join()};
    game.characters.slice(1).forEach((c,i)=>c.position.set(${rest.x}+12+i,0,${rest.z}+8));park()`);
  await tap("Digit1", "1");
  const settled = async () => {
    // 置き直した車は、次の刻みで目を覚ます
    await adv(0.1);
    for (let i = 0; i < 40 && !(await ev("body.resting")); i++) await adv(0.25);
    return ev("body.resting");
  };
  check("止めておくと、休む", await settled());
  await ev(`window.still=pose();game.characters[0].position.set(${rest.x},0,${rest.z}+4);
    Object.assign(game.view,{yaw:0,pitch:.45,distance:7,target:null})`);
  await down("KeyW");
  await adv(4);
  await up("KeyW");
  const gap = await ev("parked.distanceTo(game.characters[0].position)");
  check("休んでいる車へ歩くと、手前で止まる", gap > 0 && gap < 0.6, gap);
  check("歩いて触れても、車は動かず休んだまま", await ev("body.resting&&pose()===still"));
  await tap("KeyE", "e");
  await adv(1);
  await ok("休んでいる車に乗れる", "game.driving===1");
  await down("KeyW");
  await adv(1);
  await up("KeyW");
  await ok("乗ると、すぐに走り出す", `!body.resting&&Math.hypot(parked.state.x-${rest.x},parked.state.z-(${rest.z}))>1`);
  await adv(2);
  await tap("KeyE", "e");
  await adv(2);
  await ev("park()");
  await settled();
  await ev(`window.still=pose();window.woke=false;window.lean=0;game.cars[0].damage.repair();
    Object.assign(game.cars[0].state,{x:${rest.x}-Math.sin(${rest.heading})*6,z:${rest.z}-Math.cos(${rest.heading})*6,heading:${rest.heading},speed:0});
    game.cars[0].place();game.characters[0].position.set(game.cars[0].state.x,0,game.cars[0].state.z+1.6)`);
  await adv(0.1);
  await tap("KeyE", "e");
  await adv(0.5);
  await ok("ぶつける前は、相手が休んでいる", "game.driving===0&&body.resting&&pose()===still");
  await ev("game.cars[0].state.speed=7");
  await down("KeyW");
  for (let i = 0; i < 30; i++) {
    await adv(1 / 30);
    await ev("woke||=!body.resting;lean=Math.max(lean,1-body.up)");
  }
  await up("KeyW");
  const lean = await ev("lean");
  check("車でぶつけると、休んでいた車が目を覚まして揺れる", (await ev("woke")) && lean > 0.0001, lean);
  await adv(3);
  check("揺れが収まると、傾かずにまた休む", (await settled()) && (await ev("body.up>.999")), await ev("body.up"));
  await ev("game.view.pitch=1.3;game.view.distance=30;game.characters[game.active].position.set(0,0,0)");
  await adv(1.5);
  await shot("6map");

}
