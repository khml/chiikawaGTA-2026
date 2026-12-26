// 車の傾きと横転。坂で跳び、ひっくり返り、起こして走り出す。
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.walls, paths.frames, paths.driving, paths.streets, paths.physics],
  suites: byScreen("tumble", [undefined, PHONES[0]], { hash: "#area=field" }),
};

export default async function ({ adv, check, down, ev, put, shot, tap, up }) {
  await ev("game.traffic.cars.length=0");
  await ev(`window.things=game.features.get("loose");window.car=game.cars[0];window.body=()=>things.bodies.get(car);
    game.characters.slice(1).forEach((c,i)=>c.position.set(car.state.x+3+i,0,car.state.z+3))`);
  const ride = async (x, z, heading) => {
    await put(x, z, heading);
    await ev("car.damage.repair();Object.assign(game.characters[game.active].position,{x:car.state.x+Math.cos(car.state.heading)*1.6,z:car.state.z-Math.sin(car.state.heading)*1.6})");
    await adv(0.1);
    await tap("KeyE", "e");
    await adv(1);
  };
  const ramp = await ev("things.ramps.map(({x,z,heading})=>({x,z,heading}))[2]");
  const back = (d) => [ramp.x - Math.sin(ramp.heading) * d, ramp.z - Math.cos(ramp.heading) * d, ramp.heading];

  await ride(...back(7));
  check("車に乗っている", await ev("game.driving===0"));
  await ev("Object.assign(game.view,{yaw:car.state.heading+2.2,pitch:.25,distance:6,target:null})");
  await down("KeyW");
  let highest = 0;
  let steepest = 1;
  for (let i = 0; i < 40; i++) {
    await adv(0.05);
    const [y, tip] = await ev("[car.shift.y,body().up]");
    if (y > highest + 0.15 && highest < 0.35) await shot("1jump");
    highest = Math.max(highest, y);
    steepest = Math.min(steepest, tip);
  }
  await up("KeyW");
  check(`坂に乗ると、車体が浮いて傾く（高さ${highest.toFixed(2)}m、上向き${steepest.toFixed(2)}）`, highest > 0.4 && steepest < 0.99);
  await adv(3);
  check("着地したら、また運転できる", await ev("!car.tumbling&&body().up>.95&&game.driving===0"));
  check("乗っているキャラが、車体と一緒に動く", await ev("game.characters[game.active].position.distanceTo(car.object.position)<1"));

  await ev("body().jolt({x:Math.cos(car.state.heading),z:-Math.sin(car.state.heading)},10)");
  await adv(0.35);
  await shot("2roll");
  await adv(4);
  await shot("3over");
  check("横から強く当てられると、ひっくり返る", await ev("car.tumbling&&body().up<.5"));
  check("ひっくり返ると、起こす案内が出る", await ev("document.getElementById('prompt').textContent.includes('車を起こす')"));
  await tap("KeyE", "e");
  await adv(1);
  check("起こすと、車輪が地面に着く", await ev("!car.tumbling&&body().up>.95"));
  check("起こしても、乗ったまま", await ev("game.driving===0"));
  const from = await ev("[car.state.x,car.state.z]");
  await down("KeyW");
  await adv(1.2);
  await up("KeyW");
  await shot("4again");
  check("起こした車で、また走り出せる", await ev(`Math.hypot(car.state.x-(${from[0]}),car.state.z-(${from[1]}))>.8`));
  check("車は、町の中にある", await ev("things.physics.isInside(body().body.translation())"));
}
