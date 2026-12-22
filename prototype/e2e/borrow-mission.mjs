// 代わってもらった車で、エリアの依頼か、エリアをまたぐ配達を最後まで終える。#do= で選ぶ。
import { borrowCar } from "./borrow-car.mjs";
import errand from "./errand.mjs";
import play from "./play.mjs";

export default async function (tools) {
  await borrowCar(tools, tools.middleOf);
  // 停めてある車をどけて、依頼の操縦役が借りた車を選ぶようにする
  await tools.ev("game.cars.filter(c=>c!==game.lending.spare).forEach(c=>{c.state.x+=1000;c.place()})");
  await (await tools.ev("location.hash.includes('do=errand')") ? errand : play)(tools);
  await tools.ok("借りた車のまま遊び終える", "game.cars.length>0&&!!game.lending.loan");
}
