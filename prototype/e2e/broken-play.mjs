// 小物をすべて壊したままでも、依頼を最後まで終えられる。
import play from "./play.mjs";

export default async function (tools) {
  // 戻らないようにしてから壊す。依頼の途中で元に戻ると、壊れた町で遊んだことにならない
  await tools.ev(`(()=>{const all=game.areas.flatMap(a=>a.obstacles);
    const targets=all.filter(o=>o.fragility||o.kind==='tub'||o.kind==='balloons');
    game.destruction.update=()=>{};
    game.destruction.apply(targets.map(target=>({target,speed:8,direction:{x:1,z:0},point:{x:target.x,z:target.z},broke:true})),all)})()`);
  await tools.adv(3);
  await play(tools);
}
