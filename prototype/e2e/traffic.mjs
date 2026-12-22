// 町を走る車と人。
import { inside } from "./spots.mjs";

export default async function ({ adv, ev, ok, shot, together }) {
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
}
