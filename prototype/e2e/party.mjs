// 仲間の自由行動と集合。
import { door, inside } from "./spots.mjs";
import { meadow } from "../src/areas/meadow/area.ts";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.spots, paths.walls, paths.frames, paths.camera, paths.cast, paths.character, paths.build, paths.actions,
    paths.crew, paths.onFoot, paths.water, paths.hud, paths.party, paths.walkFeel, paths.touch, paths.exit,
    paths.flying, paths.talents, paths.sea, paths.models],
  suites: [{ name: "party" }],
};

const { roadside } = meadow;

export default async function ({ adv, down, ev, ok, shot, tap, up }) {
  await ok(
    "最初は自由行動で、呼ぶボタンが出ている",
    "!game.together&&document.getElementById('gather').textContent==='みんなを呼ぶ（F）'",
  );
  await ev(
    "window.home=game.characters.map(c=>c.position.clone());window.far=[0,0,0,0];window.bad=0;window.trk=n=>{for(let i=0;i<n;i++){game.advance(.25);game.characters.forEach((c,i)=>{far[i]=Math.max(far[i],Math.hypot(c.position.x-home[i].x,c.position.z-home[i].z));if(game.obstacles.some(o=>'r' in o&&Math.hypot(c.position.x-o.x,c.position.z-o.z)<o.r))bad++})}}",
  );
  // 行き先も休む長さも乱数なので、決まった時間でなく、3体とも離れるまで待つ
  await ev("trk(240)");
  for (let i = 0; i < 8 && !(await ev("far.slice(1).every(d=>d>4)")); i++) await ev("trk(120)");
  await ok("操作していない3体が、それぞれ別の場所へ歩いて行く", "far[0]===0&&far.slice(1).every(d=>d>4)");
  await ok("歩き回っても木や家にめり込まない", "bad===0");
  await ok(
    "仲間どうしが重ならない",
    "game.characters.every((a,i)=>game.characters.every((b,j)=>i>=j||Math.hypot(a.position.x-b.position.x,a.position.z-b.position.z)>.6))",
  );
  await shot("1free");
  await ev("game.characters[2].position.set(12,0,-12.5)");
  await tap("Digit3", "3");
  await adv(0.1);
  await ok(
    "遠くの仲間に交代すると、カメラがすぐそこへ切り替わる",
    "game.active===2&&Math.hypot(game.view.target.x-game.characters[2].position.x,game.view.target.z-game.characters[2].position.z)<.3",
  );
  await tap("Digit1", "1");
  await adv(0.1);
  await ev(`game.characters[0].position.set(${door.x},0,${door.z});game.characters[3].position.set(-3,0,3)`);
  await adv(0.2);
  await tap("KeyE", "e");
  await adv(1);
  await ok(
    "自由行動中は、操作しているキャラだけが車に乗る",
    "game.driving===0&&game.characters.filter(c=>c.riding).length===1",
  );
  await shot("2solo");
  await ev("window.b0=game.characters.map(c=>c.position.clone())");
  await adv(15);
  await ok(
    "運転中も、ほかの仲間は歩き回っている",
    "game.characters.slice(1).filter((c,i)=>c.position.distanceTo(b0[i+1])>.5).length>=2",
  );
  await ev(
    `(()=>{const s=game.cars[0].state,h=${roadside("E", "F", 0.12).heading};Object.assign(s,{x:${roadside("E", "F", 0.12).x},z:${roadside("E", "F", 0.12).z},heading:h,speed:7,steer:0});game.traffic.cars.length=0;const c=game.characters[1];c.position.set(s.x+Math.sin(h)*5,0,s.z+Math.cos(h)*5);window.top1=0;let drop=0;for(let i=0;i<90;i++){const a=game.cars[0].state.speed;game.advance(1/60);drop=Math.max(drop,a-game.cars[0].state.speed);top1=Math.max(top1,c.position.y)}window.drop=drop})()`,
  );
  await ok("車が迫ると仲間が跳んでよけ、車は止まらない", "top1>1.2&&drop<.1");
  await tap("KeyF", "f");
  await adv(1);
  await ok(
    "運転中に呼ぶと、全員が別々の席に乗る",
    "game.together&&game.characters.every(c=>c.riding)&&(()=>{const c=game.characters.map(c=>c.position);return c.every((a,i)=>c.every((b,j)=>i>=j||Math.hypot(a.x-b.x,a.z-b.z)>.7))})()",
  );
  await shot("3all");
  await tap("KeyE", "e");
  await adv(5);
  await ok(
    "降りたあとも、呼んだ仲間はそばにいる",
    "game.driving===-1&&game.characters.every(c=>c.position.distanceTo(game.characters[0].position)<3.5)",
  );
  await tap("KeyF", "f");
  await adv(0.1);
  await ok("もう一度押すと自由行動に戻る", "!game.together");
  await adv(30);
  await ok(
    "自由行動に戻すと離れて行く",
    "game.characters.slice(1).some(c=>c.position.distanceTo(game.characters[0].position)>3.5)",
  );
  await tap("KeyF", "f");
  await adv(6);
  await ok(
    "歩いているときに呼ぶと集まる",
    "game.characters.every(c=>c.position.distanceTo(game.characters[0].position)<3.5)",
  );
  await tap("KeyF", "f");
  await ev(
    `game.characters[0].position.set(${door.x},0,${door.z});const s=game.cars[0].state;s.speed=0;game.characters[0].position.set(s.x-Math.cos(s.heading)*1.4,0,s.z+Math.sin(s.heading)*1.4);game.characters[1].position.set(-3,0,3)`,
  );
  await adv(0.1);
  await tap("KeyE", "e");
  await adv(1);
  await down("KeyW", "w");
  await adv(1);
  await up("KeyW", "w");
  await tap("Digit2", "2");
  await adv(0.5);
  await ok(
    "運転中に、乗っていない仲間へ交代すると車が止まり、運転手も降りる",
    "game.driving===-1&&game.active===1&&game.cars.every(c=>c.state.speed===0)&&!game.characters[0].riding",
  );
  await adv(120);
  await ok("2分後も障害物に埋まらない", "!(" + inside + ")");
}
