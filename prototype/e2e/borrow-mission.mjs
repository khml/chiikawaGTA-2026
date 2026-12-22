// 代わってもらった車で、エリアの依頼か、エリアをまたぐ配達を最後まで終える。#do= で選ぶ。
import { borrowCar } from "./borrow-car.mjs";
import errand from "./errand.mjs";
import play from "./play.mjs";

export default async function (tools) {
  await borrowCar(tools, tools.middleOf);
  // 停めてある車をどけて、依頼の操縦役が借りた車を選ぶようにする
  await tools.ev("game.cars.filter(c=>c!==game.lending.spare).forEach(c=>{c.state.x+=1000;c.place()})");
  // 遊びの間に借りた車を運転したことを、時間を進めるたびに記録する
  await tools.ev(`(()=>{const advance=game.advance.bind(game);window.rode=false;
    game.advance=s=>{advance(s);if(game.driving>=0&&game.cars[game.driving]===game.lending.spare)window.rode=true}})()`);
  await (await tools.ev("location.hash.includes('do=errand')") ? errand : play)(tools);
  await tools.ok("遊びの間に、借りた車を運転した", "window.rode");
}
