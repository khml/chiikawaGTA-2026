// モモンガと住人。
import { meadow } from "../src/areas/index.js";
import { door, inside } from "./spots.mjs";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.spots, paths.layout, paths.walls, paths.frames, paths.cast, paths.character, paths.build, paths.streets,
    paths.cars, paths.traffic, paths.villagers, paths.weather, paths.models],
  suites: [{ name: "villagers" }],
};

export default async function ({ adv, down, ev, go, ok, shot, tap, together, up }) {
  await together();

  await ok("4体と、草原で決めた人数の住人がいる", `game.characters.length===4&&game.villagers.list.length===${meadow.villagers}`);
  await adv(1);
  await tap("Digit4", "4");
  await ok("4でモモンガに替わる", "game.active===3&&game.characters[3].name==='モモンガ'");
  await down("KeyW", "w");
  await down("ShiftLeft", "Shift");
  await adv(1.5);
  await up("KeyW", "w");
  await up("ShiftLeft", "Shift");
  await adv(2.5);
  await ok(
    "仲間3体がついて来て、重ならない",
    "(()=>{const c=game.characters.map(c=>c.position);return c.every((a,i)=>c.every((b,j)=>i>=j||(Math.hypot(a.x-b.x,a.z-b.z)>.5&&Math.hypot(a.x-b.x,a.z-b.z)<4.5)))})()",
  );
  await ev("game.view.yaw=game.characters[3].object.rotation.y+.4");
  await adv(0.5);
  await shot("2momonga");
  await ev("game.view.yaw+=2.4");
  await adv(0.3);
  await ev(
    "(()=>{window.v=game.villagers.list.find(v=>!v.post&&v.x<0&&v.z>0);const f=[Math.sin(v.heading),Math.cos(v.heading)];game.characters[3].position.set(v.x+f[0]*.95,0,v.z+f[1]*.95);game.view.yaw=v.heading+.9})()",
  );
  await adv(1);
  await ok("住人に近づくと立ち止まって話す", "v.talking&&!v.moving");
  await shot("4talk");
  await go(-4, -20);
  await adv(1.5);
  await ok("離れるとまた歩く", "v.moving||v.greeting>0");
  await ev(
    "window.met=0;for(let i=0;i<40&&!met;i++){game.advance(1);const g=game.villagers.list.find(v=>v.greeting>1);if(g){met=1;game.characters[3].position.set(g.x+2.6*Math.sign(g.x),0,g.z+.1);game.view.yaw=Math.PI/2*Math.sign(g.x);game.advance(.3)}}",
  );
  await ok("住人どうしが出会うとあいさつする", "met===1");
  await go(door.x, door.z);
  await adv(0.3);
  await tap("KeyE", "e");
  await adv(1);
  await ok(
    "4体とも別々の席に乗る",
    "(()=>{const c=game.characters.map(c=>c.position);return game.driving===0&&c.every((a,i)=>c.every((b,j)=>i>=j||Math.hypot(a.x-b.x,a.z-b.z)>.7))})()",
  );
  await ev("game.view.yaw=game.cars[0].state.heading+2.5");
  await adv(0.1);
  await shot("6car");
  // 車がまっすぐ走れる場所に住人が来るまで待つ。その時にいるとは限らない
  await ev(
    "(()=>{window.drop=0;window.stp=()=>{const a=game.cars[0].state.speed;game.advance(1/60);const d=a-game.cars[0].state.speed;drop=Math.max(drop,d)};const gap=(x,z)=>Math.min(...[...game.obstacles,...game.cars.slice(1).flatMap(c=>c.circles)].map(o=>'r' in o?Math.hypot(x-o.x,z-o.z)-o.r:Math.hypot(Math.max(o.minX-x,0,x-o.maxX),Math.max(o.minZ-z,0,z-o.maxZ))));let v,H;for(let t=0;t<60&&!v;t++){for(const q of game.villagers.list)for(let h=0;h<6.28&&!v;h+=.2){let ok=q.greeting<=0;for(let d=-5;d<=8;d+=.4)ok&&=gap(q.x+Math.sin(h)*d,q.z+Math.cos(h)*d)>1.1;if(ok){v=q;H=h}}if(!v)game.advance(.5)}window.hv=v;Object.assign(game.cars[0].state,{x:v.x-Math.sin(H)*4,z:v.z-Math.cos(H)*4,heading:H,speed:7,steer:0});game.view.yaw=H+2.4;game.view.sinceDrag=0;game.traffic.cars.length=0;for(let i=0;i<40&&hv.height<1.3;i++)stp()})()",
  );
  await ok("車が迫ると住人が跳んでよける", "hv.height>=1.3");
  await shot("7hop");
  await ev("for(let i=0;i<60;i++)stp()");
  await ok(
    "車は急に減速せず、住人の位置を通り過ぎる",
    "(()=>{const c=game.cars[0].state;return drop<.15&&(c.x-hv.x)*Math.sin(c.heading)+(c.z-hv.z)*Math.cos(c.heading)>0})()",
  );
  await down("Space", " ");
  await adv(1.2);
  await up("Space", " ");
  await tap("KeyE", "e");
  await adv(1);
  await ok("4体とも降りて、障害物に埋まらない", "game.driving===-1&&!" + inside);
  await adv(60);
  await ok(
    "1分後も住人がめり込まない",
    "game.villagers.list.every(v=>[...game.obstacles,...game.cars.flatMap(c=>c.circles),...game.traffic.circles].every(o=>'r' in o?Math.hypot(v.x-o.x,v.z-o.z)>o.r+.3:!(v.x>o.minX&&v.x<o.maxX&&v.z>o.minZ&&v.z<o.maxZ)))",
  );
}
