// 町の小物が、車でぶつかると壊れ、時間がたつと元に戻る。測るエリアは #to= で受け取る。
import { approach } from "./break.mjs";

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
  await ev("Object.assign(game.cars[0].state,{...area.roads[0].points[20],speed:0})");
  await adv(0.5);
  await ev("document.head.insertAdjacentHTML('beforeend','<style>body>:not(canvas){visibility:hidden}</style>')");

  const name = await ev("area.name");
  // 同じ種類は1つを車で確かめ、残りは下でまとめて壊す
  const kinds = await ev("[...new Set(area.obstacles.filter(o=>o.fragility||o.kind==='tub'||o.kind==='balloons').map(o=>o.kind))]");
  check(`${name}に、壊れる小物がある（${kinds.join("、")}）`, kinds.length > 0);
  for (const [time, file, clock] of [["昼", "day", 0], ["夜", "night", 300]]) {
    for (const kind of kinds) {
      const found = await ev(approach(`o.kind==='${kind}'`));
      check(`${name}に、車でぶつかれる${kind}がある`, found);
      if (!found) continue;
      const { id, x, z, h, yaw, at } = found;
      const park = () => ev(`game.clock.set(${clock});Object.assign(game.cars[0].state,{x:${x},z:${z},heading:${h},speed:0,steer:0});
        Object.assign(game.view,{yaw:${yaw},pitch:0.55,distance:5.5,sinceDrag:0,target:null})`);
      const look = `(({mesh,lights=[]})=>JSON.stringify([mesh.visible,mesh.position.toArray(),mesh.quaternion.toArray(),mesh.scale.toArray(),lights.map(l=>l.visible)]))(thingOf('${id}'))`;
      await park();
      await adv(0.3);
      const before = await ev(look);
      await shot(`${kind}-${file}-1before`);
      await ev("game.cars[0].state.speed=8");
      for (let i = 0; i < 60 && !(await ev(`game.destruction.isBroken('${id}')`)); i++) await adv(1 / 60);
      await ok(`${time}に車でぶつかると${kind}が壊れる`, `game.destruction.isBroken('${id}')`);
      await ev("game.cars[0].state.speed=0");
      await adv(0.3);
      await shot(`${kind}-${file}-2during`);
      await adv(3);
      await ok(`${time}の${kind}は、姿と灯りが消える`, `(({mesh,lights=[]})=>!mesh.visible&&lights.every(l=>!l.visible))(thingOf('${id}'))`);
      await ev(`(()=>{const far=p=>Math.hypot(p.x-(${at.x}),p.z-(${at.z}));
        const [p]=area.roads.flatMap(r=>r.points).sort((a,b)=>far(b)-far(a));
        Object.assign(game.cars[0].state,{x:p.x,z:p.z,speed:0})})()`);
      await adv(61);
      await park();
      await adv(2);
      await ok(`${time}の${kind}は、しばらくすると元に戻る`, `!game.destruction.isBroken('${id}')&&${look}===${JSON.stringify(before)}`);
      await shot(`${kind}-${file}-3back`);
    }
  }
}
