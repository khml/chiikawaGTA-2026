import { DUSK_TIME, NIGHT_TIME } from "../src/daytime.ts";
import { LEVELS } from "../src/quality.ts";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.drawing, paths.settling, paths.frames, paths.camera, paths.build, paths.daylight],
  suites: [{ name: "onstage", phone: [402, 690] }],
};

// 見えない物を飛ばして描いた絵が、町じゅうの物を計算し直して描いた絵と、1点も違わない。
const TURNS = 24;
const DUSK = (DUSK_TIME + NIGHT_TIME) / 2;
// 15台を渦の形に置く。どの向きでも、画面の端に半分だけ入る車と、画面の外から影だけが届く車ができる
const SPREAD = Array.from({ length: 15 }, (_, i) => [Math.sin(i * 2.4) * (5 + i * 0.7), Math.cos(i * 2.4) * (5 + i * 0.7)]);
// 走る車は、カメラの目の前にいる間、もとから隠れる（src/town/frames.js の CAMERA_CLEARANCE）
const CLEARANCE = 2.6;

export default async function ({ check, draw, ev, rough, wait }) {
  await ev(`(()=>{
    let root=game.cars[0].object;while(root.parent)root=root.parent;
    const skip=root.updateMatrixWorld,usual=Object.getPrototypeOf(game.cars[0].object).updateMatrixWorld;
    const eye=game.camera.position,awake=()=>game.views.filter(v=>v.awake);
    const shown=()=>[...game.cars,
      ...awake().flatMap(v=>v.cars.filter(c=>!v.traffic.away.includes(c.state)&&Math.hypot(c.object.position.x-eye.x,c.object.position.z-eye.z)>${CLEARANCE})),
      ...awake().flatMap(v=>v.people.filter(p=>!p.asleep))].map(o=>o.object);
    window.__stage={left:0,
      usual(){root.updateMatrixWorld=function(...how){window.__stage.left=shown().filter(o=>!o.visible).length;skip.apply(this,how)}},
      whole(){root.updateMatrixWorld=()=>{for(const o of shown())o.visible=true;usual.call(root,true)}}};
    game.quality.pin(0,false)})()`);
  // 画面写真は1枚に2秒以上かかるので、ページの中で点の色を比べる。描いた絵は、描いた命令の中でしか読めない
  await ev(`(()=>{
    const from=document.querySelector("canvas"),to=Object.assign(document.createElement("canvas"),{width:from.width,height:from.height});
    const pen=to.getContext("2d",{willReadFrequently:true});
    __stage.take=how=>{__stage[how]();if(!__frame())return false;
      pen.drawImage(from,0,0);__stage[how+"Dots"]=new Uint32Array(pen.getImageData(0,0,to.width,to.height).data.buffer);return true};
    __stage.odd=()=>__stage.usualDots.reduce((n,dot,i)=>n+(dot!==__stage.wholeDots[i]),0);
    __stage.colors=()=>new Set(__stage.usualDots).size})()`);
  const picture = async (how) => {
    while (!(await ev(`__stage.take("${how}")`))) await wait(100);
  };

  // 日が暮れると、数十コマかけて準備してから、光がにじむ描き方へ移る。先に移しておくと、下の見比べの途中に重ならない
  await ev(`game.quality.apply(${JSON.stringify(rough(LEVELS[0]))});game.clock.set(${DUSK})`);
  await draw();
  const calls = [];
  for (let i = 0; i < 60; i++) {
    await draw();
    calls.push(await ev("game.drawn.calls"));
  }
  check("日が暮れて描き方が変わる間、1コマも景色が消えない", Math.min(...calls) > Math.max(...calls) / 2, `${Math.min(...calls)}〜${Math.max(...calls)}回`);

  // 粗い絵では、端だけ欠けた車を見落とす
  await ev(`game.quality.apply(${JSON.stringify(LEVELS[0])})`);

  // 夕方は影がいちばん長く、夜は車が前の地面を照らす
  for (const [time, clock] of [["夕方", DUSK], ["夜", 300]]) {
    await ev(`(()=>{const a=game.areas.find(o=>o.id==='meadow'),p=a.roads[0].points[20]??a.roads[0].points.at(-1);game.clock.set(${clock});
      game.characters.forEach((c,i)=>c.position.set(p.x+(i%2)*.9,0,p.z+(i>>1)*.9));
      ${JSON.stringify(SPREAD)}.forEach(([x,z],i)=>Object.assign(game.cars[i].state,{x:p.x+x,z:p.z+z,heading:i,speed:0}));
      Object.assign(game.view,{pitch:.32,distance:7,target:null,yaw:0});game.advance(2)})()`);
    // 空の色や光のにじみが落ち着くまで描く
    for (let i = 0; i < 4; i++) await draw();
    const odd = [];
    let left = 0;
    let colors = Infinity;
    for (let turn = 0; turn < TURNS; turn++) {
      await ev(`game.view.yaw=${(turn * 2 * Math.PI) / TURNS}`);
      await picture("usual");
      left += await ev("__stage.left");
      await picture("whole");
      const [dots, seen] = await ev("[__stage.odd(),__stage.colors()]");
      colors = Math.min(colors, seen);
      if (dots) odd.push(`${(turn * 360) / TURNS}度（${dots}点）`);
    }
    check(`${time}、どの向きへ回した1コマ目も、車、人、影が欠けない`, !odd.length, odd.join("、"));
    // 何も写っていない絵どうしは、いつも同じになる
    check(`${time}の見比べに、町の絵が写っている`, colors > 1000, `${colors}色`);
    check(`${time}、画面にも影にも入らない車と人を飛ばしている`, left > 0, `${left}`);
  }
}
