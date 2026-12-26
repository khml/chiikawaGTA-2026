// 代わってもらった車で、エリアの依頼か、エリアをまたぐ配達を最後まで終える。#do= で選ぶ。
import { borrowCar } from "./borrow-car.mjs";
import errand from "./errand.mjs";
import play from "./play.mjs";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.errands, paths.borrow],
  suites: [
    { name: "borrow-mission-meadow", file: "borrow-mission", hash: "#area=meadow" },
    { name: "borrow-errand-forest", file: "borrow-mission", hash: "#area=forest&do=errand" },
  ],
};

export default async function (tools) {
  const borrow = async () => {
    // 町の車を待つ時間は毎回変わるので、受けている依頼の残り時間には数えない
    const left = await tools.ev("game.board.active?game.board.timeLeft:null");
    await borrowCar(tools);
    if (left !== null) await tools.ev(`game.board.timeLeft=${left}`);
    // 停めてある車をどけて、依頼の操縦役が借りた車を選ぶようにする
    await tools.ev("game.cars.filter(c=>c!==game.lending.spare).forEach(c=>{c.state.x+=1000;c.place()})");
  };
  // 遊びの間に借りた車を運転したことを、時間を進めるたびに記録する
  await tools.ev(`(()=>{const advance=game.advance.bind(game);window.rode=false;
    game.advance=s=>{advance(s);if(game.driving>=0&&game.cars[game.driving]===game.lending.spare)window.rode=true}})()`);
  // 配達は住人から受ける。受ける前に借りると、歩いて受けに行く間に車が返される
  if (await tools.ev("location.hash.includes('do=errand')")) await errand({ ...tools, takeCar: borrow });
  else {
    await borrow();
    await play(tools);
  }
  await tools.ok("遊びの間に、借りた車を運転した", "window.rode");
}
