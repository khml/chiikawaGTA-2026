// 町の小物を、戻らないようにしてから、すべて壊す。壊れた町で遊ぶ確認の下ごしらえ。
import { WRECKS } from "../src/wreckage.js";

export async function breakAll({ adv, check, ev, ok }) {
  // 依頼の途中で元に戻ると、壊れた町で遊んだことにならない
  await ev(`(()=>{const all=game.areas.flatMap(a=>a.obstacles);
    window.targets=all.filter(o=>o.fragility||o.kind==='tub'||o.kind==='balloons');
    window.thingOf=id=>{const [a,key]=id.split(':');const {detail}=game.views.find(v=>v.area.id===a);
      return detail.userData.props?.get(key)??detail.userData.plants.get(id)};
    game.destruction.update=()=>{};
    game.destruction.apply(targets.map(target=>({target,speed:8,direction:{x:1,z:0},point:{x:target.x,z:target.z},broke:true})),all)})()`);
  await adv(3);
  const [total, broken] = await ev("[targets.length,targets.filter(o=>game.destruction.isBroken(o.id)).length]");
  // 森には壊れる小物がない
  const forestOnly = await ev("game.areas.every(a=>a.id==='forest')");
  check(`小物がすべて壊れる（${broken}/${total}件）`, broken === total && (total > 0 || forestOnly));
  await ok("壊した小物は、倒れて残る物のほかは見えず、灯りが消える",
    `targets.every(o=>{const {mesh,lights=[]}=thingOf(o.id);return mesh.visible===${JSON.stringify(Object.keys(WRECKS))}.includes(o.kind)&&lights.every(l=>!l.visible)})`);
}
