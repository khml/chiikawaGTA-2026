// 押す、積む、崩すができる物。人が押し、車で崩し、町の外へは出ない。
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.walls, paths.frames, paths.driving, paths.onFoot, paths.streets, paths.physics],
  suites: byScreen("loose", [undefined, PHONES[0]]),
};

export default async function ({ adv, check, down, draw, ev, put, shot, up }) {
  await ev("game.traffic.cars.length=0");
  // 仲間が反対側から押すと、1人で押した結果が分からない
  const alone = () => ev("game.characters.slice(1).forEach((c,i)=>c.position.set(18+i,0,12))");
  await alone();
  await ev(`window.things=game.features.get("loose");
    window.kinds=(kind)=>things.list.filter((t)=>t.kind===kind&&game.areas[0].id==="meadow"&&Math.hypot(t.home.x,t.home.z)<30);
    window.away=(t)=>{const p=t.body.translation();return Math.hypot(p.x-t.home.x,p.z-t.home.z)}`);
  await adv(1);
  check("触る前は、積んだ物が崩れない", await ev("Math.max(...things.list.map(away))<.05"));
  await shot("0start");

  /** 物の手前に立ち、物へ向かって同じ時間だけ走る。 */
  const push = async (kind) => {
    await alone();
    await ev(`{const t=kinds("${kind}")[0],p=t.home;game.characters[0].position.set(p.x,0,p.z+1.4);
      Object.assign(game.view,{yaw:0,pitch:.45,distance:6,target:null})}`);
    await down("ShiftLeft");
    await down("KeyW");
    await adv(1.5);
    await up("KeyW");
    await up("ShiftLeft");
    await shot(`1push-${kind}`);
    return ev(`away(kinds("${kind}")[0])`);
  };
  const ball = await push("ball");
  const bale = await push("bale");
  check(`ボールは、わらの束より遠くへ動く（${ball.toFixed(1)}m、${bale.toFixed(1)}m）`, ball > 1 && ball > bale + 0.5);
  check("わらの束も、押せば動く", bale > 0.05);

  await ev(`window.crate=kinds("crate")[1].home;Object.assign(game.view,{yaw:.8,pitch:.4,distance:7,target:null})`);
  const [x, z] = await ev("[crate.x,crate.z]");
  await put(x - 7, z, Math.PI / 2);
  await ev("Object.assign(game.characters[0].position,{x:game.cars[0].state.x,z:game.cars[0].state.z+1.6})");
  await down("KeyE");
  await up("KeyE");
  await adv(1);
  check("車に乗っている", await ev("game.driving===0"));
  await down("KeyW");
  await adv(1.6);
  await shot("2crash");
  await up("KeyW");
  // 高く跳ねた箱が落ちるまで待つ
  await adv(4);
  await shot("3after");
  check("車が突っ込むと、箱の山が崩れる", await ev(`kinds("crate").filter((t)=>away(t)>.5).length>=4`));
  check("いちばん上の箱も、低い所へ落ちる", await ev(`Math.max(...kinds("crate").map((t)=>t.body.translation().y))<1.3`));
  // 物を集めるのは描くときだけで、画面の外の物は集めない。1コマ描いて、映っている箱だけを調べる
  await draw();
  const drawn = await ev(`(()=>{const spots=things.herd.batches.filter(({mesh})=>mesh.visible&&!mesh.castShadow).flatMap(({mesh})=>
    Array.from({length:mesh.count},(_,i)=>mesh.instanceMatrix.array.slice(i*16,i*16+16)));
    const eye=game.camera;eye.updateMatrixWorld();
    const seen=kinds("crate").filter(({object:o})=>{const p=o.position.clone().project(eye);return o.visible&&Math.abs(p.x)<.9&&Math.abs(p.y)<.9&&p.z<1});
    return {seen:seen.length,right:seen.filter(({object:o})=>spots.some((m)=>o.matrixWorld.elements.every((v,i)=>Math.abs(v-m[i])<.01))).length}})()`);
  check(`崩れた箱は、転がった先に、転がった傾きで描かれる（${drawn.right}/${drawn.seen}個）`, drawn.seen > 0 && drawn.right === drawn.seen);
  check("どの物も、町の中にある", await ev("things.list.every((t)=>things.physics.isInside(t.body.translation()))"));
  // 平均だと、ほかの処理に割り込まれた数コマで決まってしまうので、中央値を見る
  const cost = await ev("(()=>{const s=[];for(let i=0;i<120;i++){game.advance(1/60);s.push(things.cost)}return s.sort((a,b)=>a-b)[60]})()");
  check(`物理の計算は、1刻みに2ミリ秒かからない（中央値${cost.toFixed(2)}ミリ秒）`, cost < 2);
}
