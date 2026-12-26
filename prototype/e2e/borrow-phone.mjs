// スマートフォンの画面で、ボタンだけを使って代わってもらい、スティックで走らせて、降りる。
import { borrowCar } from "./borrow-car.mjs";
import { paths } from "./paths.mjs";
import { PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.borrow],
  suites: PHONES.map((phone) => ({ name: `borrow-${phone.join("x")}`, file: "borrow-phone", phone })),
};

export default async function (tools) {
  const { adv, ev, middleOf, ok, shot, touch, use } = tools;
  await borrowCar(tools);
  await ev("(()=>{const [p]=game.lending.spare.exits();game.characters[game.active].position.set(p.x,0,p.z)})()");
  await adv(0.5);
  await use(1);
  await ok("ボタンで借りた車に乗れる", "game.cars[game.driving]===game.lending.spare");
  await shot("4drive");
  const from = await ev("(({x,z})=>({x,z}))(game.lending.spare.state)");
  const [x, y] = await middleOf("#stick");
  await touch("touchStart", [[1, x, y]]);
  await touch("touchMove", [[1, x, y - 40]]);
  await adv(1.5);
  await touch("touchEnd", []);
  await ok("スティックで借りた車を走らせられる",
    `Math.hypot(game.lending.spare.state.x-(${from.x}),game.lending.spare.state.z-(${from.z}))>1.5&&game.cars[game.driving]===game.lending.spare`);
  await use(1);
  await adv(3);
  await ok("ボタンで降りられる", "game.driving<0");
}
