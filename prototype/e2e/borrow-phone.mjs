// スマートフォンの画面で、ボタンだけを使って代わってもらい、乗って降りる。
import { borrowCar } from "./borrow-car.mjs";

export default async function (tools) {
  const { adv, cmd, ev, ok, shot, middleOf } = tools;
  await borrowCar(tools, middleOf);
  await ev("(()=>{const [p]=game.lending.spare.exits();game.characters[game.active].position.set(p.x,0,p.z)})()");
  await adv(0.5);
  const press = async () => {
    const [x, y] = await middleOf("#prompt");
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await adv(1);
  };
  await press();
  await ok("ボタンで借りた車に乗れる", "game.cars[game.driving]===game.lending.spare");
  await shot("4drive");
  await press();
  await ok("ボタンで降りられる", "game.driving<0");
}
