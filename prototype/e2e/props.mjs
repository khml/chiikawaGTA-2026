// 町の小物が、車でぶつかると壊れ、時間がたつと元に戻る。測るエリアは #to= で受け取る。
import { WRECKS } from "../src/wreckage.js";
import { approach } from "./break.mjs";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.layout, paths.streets, paths.destruction, paths.tuning, paths.physics],
  releaseOnly: true,
  suites: ["meadow", "beach", "festival", "field"].map((id) => ({ name: `props-${id}`, file: "props", hash: `#to=${id}` })),
};

const EXPECTED = {
  meadow: ["table"],
  beach: ["campfire", "castle", "parasol"],
  festival: ["balloons", "cart", "tub"],
  field: ["cart", "desk", "flag", "pile", "signboard"],
};
// 物理で倒れて、戻るまでその場に残る小物。ほかは消える
const STAYS = Object.keys(WRECKS);
// 壊れている間に消す、形とは別の明かりを持つ小物
const LIT = ["campfire", "desk"];

export default async function ({ adv, check, ev, ok, shot, tap }) {
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  await ev(`window.area=game.areas.find(({id})=>location.hash.endsWith('='+id));
    window.thingOf=id=>{const [a,key]=id.split(':');const {detail}=game.views.find(v=>v.area.id===a);
      return detail.userData.props?.get(key)??detail.userData.plants.get(id)}`);
  await ev(`(()=>{const c=game.cars[0].state;
    game.characters[game.active].position.set(c.x-Math.cos(c.heading)*1.4,0,c.z+Math.sin(c.heading)*1.4)})()`);
  await adv(0.3);
  await tap("KeyE", "e");
  await adv(1);
  await ok("車に乗れる", "game.driving===0");
  // game.obstacles は車がいるエリアのまわりだけを持つので、ぶつかる相手を探す前に戻る
  const enter = async () => {
    await ev("Object.assign(game.cars[0].state,{...area.roads[0].points[20],speed:0})");
    await adv(0.5);
  };
  await enter();
  await ev("document.head.insertAdjacentHTML('beforeend','<style>body>:not(canvas){visibility:hidden}</style>')");

  // 壊れた物は、そばに人がいる間は戻らない。気ままに歩く仲間が、たまたま居合わせることがある
  const friendsAway = () => ev("game.characters.slice(1).forEach((c,i)=>c.position.set(game.cars[0].state.x+2+i,0,game.cars[0].state.z+2))");

  const name = await ev("area.name");
  await ev(`window.targets=area.obstacles.filter(o=>o.fragility||o.kind==='tub'||o.kind==='balloons');
    window.lookOf=id=>{const {mesh,lights=[]}=thingOf(id);
      return JSON.stringify([mesh.visible,mesh.position.toArray(),mesh.quaternion.toArray(),mesh.scale.toArray(),lights.map(l=>l.visible)])};
    window.gone=id=>{const {mesh,lights=[]}=thingOf(id);return !mesh.visible&&lights.every(l=>!l.visible)};
    window.stays=${JSON.stringify(STAYS)};
    // 立っていた所から動いて、地面の上に残っている
    window.wrecked=id=>{const {mesh,home,lights=[]}=thingOf(id);
      return mesh.visible&&mesh.position.distanceTo(home.position)>.3&&Math.abs(mesh.position.y)<2.5&&lights.every(l=>!l.visible)}`);
  // 同じ種類は1つを車で確かめ、残りは昼の回のあとにまとめて壊す
  const area = await ev("area.id");
  const kinds = await ev("[...new Set(targets.map(o=>o.kind))].sort()");
  check(`${name}の壊れる小物の種類が、期待どおり`, JSON.stringify(kinds) === JSON.stringify(EXPECTED[area]), kinds.join("、"));
  for (const kind of kinds.filter((k) => LIT.includes(k))) {
    await ok(`${kind}は、消す灯りを持つ`, `targets.filter(o=>o.kind==='${kind}').every(o=>thingOf(o.id).lights?.length>0)`);
  }
  async function breakRest() {
    // 車と人が近くにいると戻らないので、よそのエリアの道へ車を移してから壊す
    await ev(`(()=>{const c=area.center,far=p=>Math.hypot(p.x-c.x,p.z-c.z);
      const [p]=game.areas.flatMap(a=>a.roads).flatMap(r=>r.points).sort((a,b)=>far(b)-far(a));
      Object.assign(game.cars[0].state,{x:p.x,z:p.z,speed:0})})()`);
    await adv(3);
    await ev(`window.before=targets.map(o=>lookOf(o.id));
      game.destruction.apply(targets.map(target=>({target,speed:8,direction:{x:1,z:0},point:{x:target.x,z:target.z},broke:true})),area.obstacles)`);
    await adv(3);
    await ok("残りをまとめて壊すと、すべて倒れるか消える", "targets.every(o=>game.destruction.isBroken(o.id)&&(stays.includes(o.kind)?wrecked:gone)(o.id))");
    await friendsAway();
    await adv(63);
    // 離れたエリアでは住人と町の車が止まる。壊れた物のそばで止まると、どくまで戻らない
    await ok("まとめて壊した小物は、そばに人や車がいる物を除いて、すべて元に戻る",
      `(()=>{const passers=game.views.flatMap(({traffic,villagers})=>[...traffic.circles,...villagers.passingCircles]);
        const waits=o=>passers.some(c=>Math.hypot(c.x-o.x,c.z-o.z)<c.r+o.r+.5);
        return targets.every((o,i)=>game.destruction.isBroken(o.id)?waits(o):lookOf(o.id)===before[i])})()`);
  }

  for (const [time, file, clock] of [["昼", "day", 0], ["夜", "night", 300]]) {
    await enter();
    for (const kind of kinds) {
      const found = await ev(approach(`o.kind==='${kind}'`));
      check(`${name}に、車でぶつかれる${kind}がある`, found);
      if (!found) continue;
      const { id, x, z, h, yaw, at } = found;
      const park = () => ev(`game.clock.set(${clock});Object.assign(game.cars[0].state,{x:${x},z:${z},heading:${h},speed:0,steer:0});
        Object.assign(game.view,{yaw:${yaw},pitch:0.55,distance:5.5,sinceDrag:0,target:null})`);
      const shape = `lookOf('${id}')`;
      await park();
      await adv(0.3);
      const before = await ev(shape);
      await shot(`${kind}-${file}-1before`);
      await ev("game.cars[0].state.speed=8");
      for (let i = 0; i < 60 && !(await ev(`game.destruction.isBroken('${id}')`)); i++) await adv(1 / 60);
      await ok(`${time}に車でぶつかると${kind}が壊れる`, `game.destruction.isBroken('${id}')`);
      await ev("game.cars[0].state.speed=0");
      await adv(0.3);
      await shot(`${kind}-${file}-2during`);
      await adv(3);
      if (STAYS.includes(kind)) await ok(`${time}の${kind}は、倒れて残り、灯りが消える`, `wrecked('${id}')`);
      else await ok(`${time}の${kind}は、姿と灯りが消える`, `gone('${id}')`);
      await ev(`(()=>{const far=p=>Math.hypot(p.x-(${at.x}),p.z-(${at.z}));
        const [p]=area.roads.flatMap(r=>r.points).sort((a,b)=>far(b)-far(a));
        Object.assign(game.cars[0].state,{x:p.x,z:p.z,speed:0})})()`);
      await friendsAway();
      await adv(61);
      await park();
      await adv(2);
      await ok(`${time}の${kind}は、しばらくすると元に戻る`, `!game.destruction.isBroken('${id}')&&${shape}===${JSON.stringify(before)}`);
      await shot(`${kind}-${file}-3back`);
    }
    if (file === "day") await breakRest();
  }
}
