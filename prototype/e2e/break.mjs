// 植物の壊れ方と生え直し、壊している最中に描く量。測るエリアは #to= で受け取る。
import { BREAK_STYLES } from "../src/breaking.ts";
import { LEVELS } from "../src/quality.ts";
import { paths } from "./paths.mjs";
import { townAreas } from "./areas.mjs";

export const checks = {
  files: [paths.areas, paths.layout, paths.walls, paths.camera, paths.onFoot, paths.streets, paths.cars,
    paths.destruction, paths.tuning, paths.bodies],
  releaseOnly: true,
  suites: townAreas.map(({ id }) => ({ name: `break-${id}`, file: "break", hash: `#to=${id}` })),
};

// 基準と視点は budget.mjs と同じ値。片方を変えたら合わせる
const BASELINE = 745_774;
const GROWTH = 1.2;
const MEADOW_VIEWS = [[0, 0, 0.5, 0.32], [-9, -3, 3.4, 0.3], [12, 0, 0, 0.3], [1, -10, 3.1, 0.25], [-10, 16, 0, 0.4], [15, 14, 0.8, 0.9]];
// budget の引いた視点と、スマホで運転中のカメラの距離
const DISTANCES = [7, 8.7];

const TIMES = [["昼", "day", 0], ["夜", "night", 300]];
// 車で壊せる数より多く、いちどに壊して測る
const AT_ONCE = 8;

/**
 * filter（obstacle を o で受ける式）に合う物のうち、手前が空いていて、横から撮る視線をほかの物がふさがない1つを
 * 探す式。道の並びが変わっても成り立つよう、場所は決め打ちしない。window.area に測るエリアを入れて使う。
 */
export const approach = (filter) => `(()=>{
        const gap=(p,o)=>'r' in o?Math.hypot(p.x-o.x,p.z-o.z)-o.r:Math.hypot(Math.max(o.minX-p.x,0,p.x-o.maxX),Math.max(o.minZ-p.z,0,p.z-o.maxZ));
        const blocks=[...game.obstacles,...game.cars.slice(1).flatMap(c=>c.circles)];
        const span=(a,b)=>Array.from({length:12},(_,k)=>({x:a.x+(b.x-a.x)*k/11,z:a.z+(b.z-a.z)*k/11}));
        let best;
        for(const o of game.obstacles.filter(o=>${filter}))for(let i=0;i<24;i++){
          const h=i/24*Math.PI*2,d={x:Math.sin(h),z:Math.cos(h)},at={x:o.x,z:o.z};
          const start={x:o.x-d.x*(o.r+2.8),z:o.z-d.z*(o.r+2.8)},edge={x:o.x-d.x*o.r,z:o.z-d.z*o.r};
          if(!span(start,edge).every(p=>blocks.every(b=>b===o||gap(p,b)>1)&&Math.abs(p.x-window.area.center.x)<27&&Math.abs(p.z-window.area.center.z)<27))continue;
          for(const side of [1,-1]){
            const yaw=h+side*(Math.PI/2+0.25),eye={x:o.x+Math.sin(yaw)*8,z:o.z+Math.cos(yaw)*8};
            // 背の高い物は葉が広いので、視線から離れていてほしい
            const open=Math.min(...span(eye,at).flatMap(p=>blocks.filter(b=>b!==o).map(b=>gap(p,b))));
            if(!best||open>best.open)best={open,id:o.id,...start,h,yaw,at};
          }
        }
        return best})()`;

export default async function ({ adv, check, draw, ev, ok, rough, shot, tap }) {
  const { name, id: area, side, center, spots } = await ev(`(()=>{
    const {id,name,side,center,roads}=game.areas.find(({id})=>location.hash.endsWith('='+id));
    return{id,name,side,center,spots:[0,1,2,3,4,5].map(i=>roads[Math.floor(i*roads.length/6)].points[20])}})()`);
  const views = side
    ? spots.map(({ x, z }, i) => [x, z, Math.atan2(x - center.x, z - center.z) + (i % 3 - 1) * 0.7, 0.3])
    : MEADOW_VIEWS;
  // 混んだ機械では影が切られ、影の分だけ少なく数えて通ってしまうので、影を付けたまま固定する
  await ev(`game.quality.level=${LEVELS.length - 1};game.quality.apply(${JSON.stringify(rough(LEVELS[0]))})`);
  // 町の車が割り込むと、ねらった植物に当たらない
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  await ev(`window.breakable=${JSON.stringify(Object.keys(BREAK_STYLES))};
    window.area=game.areas.find(a=>a.id==='${area}');
    window.plantOf=id=>game.views.map(v=>v.detail.userData.plants?.get(id)).find(Boolean)`);

  for (const [distance, [time, , clock]] of DISTANCES.flatMap((d) => TIMES.map((t) => [d, t]))) {
    let total = 0;
    let most = 0;
    for (const [x, z, yaw, pitch] of views) {
      await ev(`game.clock.set(${clock});game.characters[0].position.set(${x},0,${z});Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:${distance},target:null})`);
      await adv(0.1);
      // 画面の奥にある近い順に、ぶつかったときと同じ知らせ方で壊す
      const broken = await ev(`(()=>{const f={x:-Math.sin(${yaw}),z:-Math.cos(${yaw})};
        const ahead=o=>(o.x-(${x}))*f.x+(o.z-(${z}))*f.z;
        const far=o=>Math.hypot(o.x-(${x}),o.z-(${z}));
        const targets=game.obstacles.filter(o=>breakable.includes(o.kind)&&ahead(o)>0).sort((a,b)=>far(a)-far(b)).slice(0,${AT_ONCE});
        game.destruction.apply(targets.map(target=>({target,speed:8,direction:f,point:{x:target.x,z:target.z},broke:true})),game.obstacles);
        return targets.filter(({id})=>game.destruction.isBroken(id)).length})()`);
      // 1本も壊れていないと、壊していない景色を測って通ってしまう
      check(`距離${distance}、${time}の視点(${x.toFixed(0)},${z.toFixed(0)})で植物が壊れる（${broken}本）`, broken > 0);
      await adv(0.35);
      await draw();
      await shot(`${area}-${clock ? "night" : "day"}-budget-${distance}`);
      const triangles = await ev("game.drawn.triangles");
      total += triangles;
      most = Math.max(most, triangles);
      await ev("game.destruction.update(61,{x:9999,z:9999},[])");
      await adv(4);
    }
    const ratio = total / views.length / BASELINE;
    check(`距離${distance}、${time}の${name}で植物を壊している最中も、描く三角形が元の草原の${GROWTH}倍以下（${ratio.toFixed(2)}倍）`, ratio <= GROWTH);
    console.log(`  距離${distance}、${time}の${name}（壊している最中）: ${ratio.toFixed(2)}倍、いちばん多い視点は${(most / BASELINE).toFixed(2)}倍`);
  }

  await ev(`(()=>{const c=game.cars[0].state;
    game.characters[game.active].position.set(c.x-Math.cos(c.heading)*1.4,0,c.z+Math.sin(c.heading)*1.4)})()`);
  await adv(0.3);
  await tap("KeyE", "e");
  await adv(1);
  await ok("車に乗れる", "game.driving===0");
  // 1台目の車は草原にある。当たり判定は近くのエリアの分しかないので、先に測るエリアへ運ぶ
  await ev("Object.assign(game.cars[0].state,{...area.roads[0].points[20],speed:0})");
  await adv(0.5);

  // 案内の板が、撮りたい植物に重なる
  await ev("document.head.insertAdjacentHTML('beforeend','<style>body>:not(canvas){visibility:hidden}</style>')");

  const kinds = await ev("[...new Set(area.obstacles.map(o=>o.kind).filter(k=>breakable.includes(k)))]");
  for (const [time, file, clock] of TIMES) {
    for (const kind of kinds) {
      const found = await ev(approach(`o.kind==='${kind}'`));
      check(`${name}に、車でぶつかれる${kind}がある`, found);
      if (!found) continue;
      const { id, x, z, h, yaw, at } = found;
      const park = () => ev(`game.clock.set(${clock});Object.assign(game.cars[0].state,{x:${x},z:${z},heading:${h},speed:0,steer:0});
        Object.assign(game.view,{yaw:${yaw},pitch:0.55,distance:5.5,sinceDrag:0,target:null})`);
      const shape = `(({mesh})=>JSON.stringify([mesh.visible,mesh.quaternion.toArray(),mesh.scale.toArray()]))(plantOf('${id}'))`;
      await park();
      await adv(0.3);
      const before = await ev(shape);
      await shot(`${area}-${kind}-${file}-1before`);
      await ev("game.cars[0].state.speed=8");
      for (let i = 0; i < 60 && !(await ev(`game.destruction.isBroken('${id}')`)); i++) await adv(1 / 60);
      await ok(`${time}に車でぶつかると${kind}が壊れる`, `game.destruction.isBroken('${id}')`);
      await ev("game.cars[0].state.speed=0");
      await adv(BREAK_STYLES[kind] === "fall" ? 0.5 : 0.25);
      const state = {
        // 上向きの軸の高さが下がっていれば、傾いている
        fall: `(({mesh:{quaternion:q}})=>1-2*(q.x*q.x+q.z*q.z)<0.8)(plantOf('${id}'))&&game.debris.count('flake')>0`,
        squash: `(({mesh:{scale:s}})=>s.y<s.x*0.6)(plantOf('${id}'))&&game.debris.count('flake')>0`,
        pop: `game.debris.count('flake')>0${kind === "toadstool" ? "&&game.debris.count('cap')===3" : ""}`,
      }[BREAK_STYLES[kind]];
      await ok(`${time}の${kind}は、種類に合った壊れ方をする`, state);
      await shot(`${area}-${kind}-${file}-2during`);
      await adv(3);
      await ok(`${time}の${kind}は、少しして消える`, `!plantOf('${id}').mesh.visible`);
      if (BREAK_STYLES[kind] === "fall") await ok(`${time}の${kind}の根元に、切り株が残る`, `plantOf('${id}').stump.visible`);
      await shot(`${area}-${kind}-${file}-3gone`);
      // 近くにいる間は戻らないので、遠い道の上で待つ
      await ev(`(()=>{const far=p=>Math.hypot(p.x-(${at.x}),p.z-(${at.z}));
        const [p]=area.roads.flatMap(r=>r.points).sort((a,b)=>far(b)-far(a));
        Object.assign(game.cars[0].state,{x:p.x,z:p.z,speed:0})})()`);
      await adv(61);
      await park();
      await adv(2);
      await ok(`${time}の${kind}は、生え直すと壊れる前と同じ姿になる`, `!game.destruction.isBroken('${id}')&&${shape}===${JSON.stringify(before)}`);
      await shot(`${area}-${kind}-${file}-4regrown`);
    }
  }
}
