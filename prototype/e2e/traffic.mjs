// 町を走る車と人。
import { inside } from "./spots.mjs";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.spots, paths.layout, paths.walls, paths.frames, paths.build, paths.driving, paths.streets, paths.cars,
    paths.traffic, paths.villagers, paths.destruction, paths.borrow, paths.tuning, paths.sight, paths.boulevard],
  suites: [{ name: "traffic" }],
};

export default async function ({ adv, down, ev, ok, put, shot, tap, together, up }) {
  await together();

  await ev(
    "(()=>{const c=game.traffic.cars.find(c=>c.route[0].kind==='lane'&&c.travelled<6)||game.traffic.cars[0];window.tc=c;const f=5;game.characters[game.active].position.set(c.x+Math.sin(c.heading)*f,0,c.z+Math.cos(c.heading)*f)})()",
  );
  await adv(4);
  await ok(
    "走る車は人の手前で止まる",
    "tc.speed===0&&Math.hypot(tc.x-game.characters[game.active].position.x,tc.z-game.characters[game.active].position.z)<6",
  );
  await shot("6traffic");
  await ok(
    "人が車にめり込まない",
    "!" +
      inside.replace(
        "...game.cars.flatMap(k=>k.circles)",
        "...game.cars.flatMap(k=>k.circles),...game.traffic.circles",
      ),
  );
  await adv(120);
  await ok(
    "2分後も走る車どうしが重ならない",
    "game.traffic.cars.every((a,i)=>game.traffic.cars.every((b,j)=>i>=j||Math.hypot(a.x-b.x,a.z-b.z)>1.6))",
  );

  // 町の車の後ろから、自分の車で突き飛ばす
  await put(0, 0, 0);
  await ev("game.characters[game.active].position.set(game.cars[0].state.x+1.5,0,game.cars[0].state.z)");
  await adv(0.1);
  await tap("KeyE", "e");
  await adv(1);
  await ev(
    "(()=>{const t=game.traffic.cars.find(c=>c.route[0].kind==='lane')||game.traffic.cars[0];window.hit=t;window.from={x:t.x,z:t.z};const f={x:Math.sin(t.heading),z:Math.cos(t.heading)};Object.assign(game.cars[0].state,{x:t.x-f.x*3.2,z:t.z-f.z*3.2,heading:t.heading,speed:8,steer:0});game.view.yaw=t.heading+Math.PI})()",
  );
  await down("KeyW");
  await adv(0.3);
  await up("KeyW");
  await ok(
    "ぶつけた町の車は押しのけられ、自分の車は走り続ける",
    "hit.push&&Math.hypot(hit.x-from.x,hit.z-from.z)>0.5&&game.cars[0].state.speed>3",
  );
  await down("Space", " ");
  await adv(0.5);
  await shot("7shove");
  await up("Space", " ");
  await ev("Object.assign(game.cars[0].state,{x:game.cars[0].state.x+25,speed:0})");
  await adv(15);
  await ok("押しのけた町の車は、線へ戻る", "!hit.push");
}
