// スマートフォンの画面で、ボタンだけを使って代わってもらい、スティックで走らせて、降りる。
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
  const from = await ev("(({x,z})=>({x,z}))(game.lending.spare.state)");
  const [x, y] = await middleOf("#stick");
  await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await cmd("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - 40 }] });
  await adv(1.5);
  await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await ok("スティックで借りた車を走らせられる",
    `Math.hypot(game.lending.spare.state.x-(${from.x}),game.lending.spare.state.z-(${from.z}))>1.5&&game.cars[game.driving]===game.lending.spare`);
  await press();
  await adv(3);
  await ok("ボタンで降りられる", "game.driving<0");
}
