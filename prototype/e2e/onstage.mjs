import { DUSK_TIME, NIGHT_TIME } from "../src/daytime.ts";

// 見えない物を飛ばして描いた絵が、町じゅうの物を計算し直して描いた絵と、1点も違わない。
const TURNS = 24;
const DUSK = (DUSK_TIME + NIGHT_TIME) / 2;
// 15台を渦の形に置く。どの向きでも、画面の端に半分だけ入る車と、画面の外から影だけが届く車ができる
const SPREAD = Array.from({ length: 15 }, (_, i) => [Math.sin(i * 2.4) * (5 + i * 0.7), Math.cos(i * 2.4) * (5 + i * 0.7)]);
// 走る車は、カメラの目の前にいる間、もとから隠れる（src/town/frames.js の CAMERA_CLEARANCE）
const CLEARANCE = 2.6;

export default async function ({ check, cmd, draw, ev }) {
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
  const picture = async (how) => {
    await ev(`__stage.${how}()`);
    await draw();
    return (await cmd("Page.captureScreenshot", { format: "png" })).data;
  };

  // 日が暮れると、数十コマかけて準備してから、光がにじむ描き方へ移る。先に移しておくと、下の見比べの途中に重ならない
  await ev(`game.clock.set(${DUSK})`);
  await draw();
  const calls = [];
  for (let i = 0; i < 60; i++) {
    await draw();
    calls.push(await ev("game.drawn.calls"));
  }
  check("日が暮れて描き方が変わる間、1コマも景色が消えない", Math.min(...calls) > Math.max(...calls) / 2, `${Math.min(...calls)}〜${Math.max(...calls)}回`);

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
    for (let turn = 0; turn < TURNS; turn++) {
      await ev(`game.view.yaw=${(turn * 2 * Math.PI) / TURNS}`);
      const first = await picture("usual");
      left += await ev("__stage.left");
      if (first !== await picture("whole")) odd.push(`${(turn * 360) / TURNS}度`);
    }
    check(`${time}、どの向きへ回した1コマ目も、車、人、影が欠けない`, !odd.length, odd.join("、"));
    check(`${time}、画面にも影にも入らない車と人を飛ばしている`, left > 0, `${left}`);
  }
}
