// 町を走る車の前に立って止め、代わってもらう。キー（PC）かボタン（スマートフォン）だけで操作する。
export async function borrowCar({ adv, check, cmd, ev, ok, phone, shot = async () => {}, tap }, middleOf) {
  const press = async () => {
    if (!phone) await tap("KeyE", "e");
    else {
      const [x, y] = await middleOf("#prompt");
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    await adv(0.05);
  };
  const stand = (ahead) => ev(`(()=>{const c=window.wanted,p=game.characters[game.active].position;
    p.set(c.x+Math.sin(c.heading)*${ahead},0,c.z+Math.cos(c.heading)*${ahead})})()`);
  const asks = "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('代わってもらう')";

  // 分かれ目の手前の車は前に立つと車道から外れるので、直線の途中を走る車を待つ
  for (let i = 0; i < 300 && !(await ev(`(()=>{window.wanted=game.traffic.cars.find(c=>c.speed>2&&c.route[0].kind==='lane'
    &&c.travelled<c.route[0].length-9);return !!window.wanted})()`)); i++) await adv(0.1);
  // 前に立つと急停車するので、走っている車の脇に立つ
  await ev(`(()=>{const c=window.wanted;game.characters[game.active].position.set(c.x+Math.cos(c.heading)*1.9,0,c.z-Math.sin(c.heading)*1.9)})()`);
  await adv(1 / 60);
  check("走っている車には、代わってもらうボタンが出ない", await ev(`window.wanted.speed>0.05&&!(${asks})`));
  await stand(4.5);
  await adv(3);
  await ok("前に立つと、町の車が止まる", "window.wanted.speed===0");
  await stand(2.3);
  await adv(0.3);
  await ok("止まった車のそばに立つと、代わってもらうボタンが出る", asks);
  await shot("1ask");
  const count = await ev("game.traffic.cars.length");
  await press();
  await ok("代わってもらうと、町を走る車が1台減って、乗れる車が増える",
    `game.traffic.cars.length===${count - 1}&&!!game.lending.loan&&game.cars.includes(game.lending.spare)`);
  // 住人が車の陰にならないよう、道の脇の側から映す
  await ev(`Object.assign(game.view,{yaw:game.lending.spare.state.heading+Math.PI/2+0.35,pitch:0.55,distance:7,sinceDrag:0})`);
  await adv(0.4);
  await shot("2resident");
  await adv(3);
  await ev(`(()=>{const v=game.lending.loan.resident,h=game.lending.spare.state.heading;
    game.characters[game.active].position.set(v.x+Math.sin(h)*1.1,0,v.z+Math.cos(h)*1.1)})()`);
  await adv(1);
  await ok("待っている住人は、話しかけると応える", "game.lending.loan.resident.talking");
  await shot("3waiting");
  await ok("住人は、車道の外へよけて待つ", "game.area.distanceToRoad(game.lending.loan.resident)>2.86");
  return count;
}
