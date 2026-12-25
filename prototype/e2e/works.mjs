// 町づくり。箱にお金を入れて建て、乗り、眺め、おうちを広げ、開き直すまでを、実際のキーと指で行う。
import { BASELINE } from "./budget.mjs";
import { covered, spilled } from "./fits.mjs";

export default async function ({ adv, brief, check, cmd, draw, ev, middleOf, ok, phone, reload, shot, tap, wait }) {
  const touch = async (x, y) => {
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const click = async ([x, y]) => {
    if (phone) await touch(x, y);
    else {
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
      await wait(50);
    }
    await adv(0.1);
  };
  const press = async () => {
    if (!phone) await tap("KeyE", "e");
    else {
      // 画面がキーボード向けの配置のままにならないよう、先に触れる
      await ev("dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}))");
      await adv(0.1);
      await touch(...await middleOf("#prompt"));
    }
    await adv(0.5);
  };
  /** 箱の画面の、押せる大きさで画面に収まっているボタンを押す。 */
  const give = async (id, kind) => {
    const at = await ev(`(()=>{const b=document.querySelector('#works [data-work="${id}"] [data-give="${kind}"]');
      if(!b||b.disabled)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      return b.contains(document.elementFromPoint(x,y))&&(${!phone}||r.height>=40)?[x,y]:null})()`);
    if (!at) return false;
    await click(at);
    return true;
  };
  const prompt = "document.getElementById('prompt').textContent";
  const place = (x, z) => ev(`game.characters[game.active].position.set(${x},0,${z});game.view.target=null`);
  const look = async (yaw, pitch, distance) => {
    await ev(`Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:${distance},target:null})`);
    await adv(0.3);
  };
  const picture = async (name) => {
    await adv(0.3);
    await draw();
    await shot(name);
  };
  const money = () => ev("game.shop.wallet.money");
  const works = "game.features.get('works')";
  const centerOf = (id) => ev(`game.areas.find(a=>a.id==='${id}').center`);
  const box = { x: -2.2, z: 1.9 };

  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  await place(box.x, box.z + 1);
  await look(0.3, 0.45, 5);
  await picture("box");
  await ok("箱のそばで、町づくりの案内が出る", `${prompt}.includes('町づくりの箱')`);
  await press();
  await ok("箱の画面が開く", "!document.getElementById('works').hidden");
  await ok("お金が無いと、入れるボタンは押せない", "[...document.querySelectorAll('#works [data-give]')].every(b=>b.disabled)");
  await ok("画面は、はみ出さない", `(()=>{const r=document.getElementById('works').getBoundingClientRect();
    return r.left>=-.5&&r.top>=-.5&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5})()`);
  await ev(`${works}.close();game.shop.wallet.money=20000`);
  await adv(0.2);
  await press();
  await picture("sheet");
  const hidden = await ev(covered("#works button"));
  check("どのボタンも、送ると、ほかの部品に隠れずに押せる", !hidden, hidden);
  const wide = await ev(spilled("#works"));
  check("文字が枠からはみ出さない", !wide, wide);
  check("100円ずつ入れられる", (await give("fountain", "some")) && (await money()) === 19900
    && (await ev(`${works}.state.paid.fountain`)) === 100);
  check("まとめて入れると、足りない分だけ払う", (await give("fountain", "all")) && (await money()) === 18000);
  await ok("建ったことが分かる", "document.querySelector('#works [data-work=fountain]').textContent.includes('できた')");
  for (const id of ["pinwheels", "path", "home", "lighthouse", "wheel"]) check(`${id}に、まとめて入れられる`, await give(id, "all"));
  check("5つと、おうちの分で、13500円を払う", (await money()) === 6500, await money());
  await picture("sheet-done");
  await ev(`${works}.close()`);
  // 建った物で遊ぶ流れと記録は、画面の大きさを使わない
  if (brief) return;
  await adv(0.2);

  await ok("ふんすいは通れない", "game.obstacles.some(o=>o.id==='works:fountain:0')");
  await place(-1.75, 5.7);
  await look(0.4, 0.4, 6);
  await ok("ふんすいのそばで、水を高くできる", `${prompt}.includes('水を高くする')`);
  await press();
  await picture("fountain");

  const field = await centerOf("field");
  await place(field.x + 7.25, field.z - 18.9);
  await look(0.2, 0.35, 7);
  await ok("かざぐるまのそばで、吹ける", `${prompt}.includes('ふうっと吹く')`);
  await press();
  await picture("pinwheels");

  const forest = await centerOf("forest");
  await place(forest.x - 1.2, forest.z + 21.5);
  await look(-1.7, 0.4, 5);
  await ok("飾り道のそばで、灯りをつけられる", `${prompt}.includes('灯りをつける')`);
  await press();
  await picture("path");
  // 描く三角形の増え方。森は余裕が小さいので、建った物を消した場合と比べる
  await draw();
  const after = await ev("game.drawn.triangles");
  const own = await ev(`(()=>{let n=0;${works}.shapes.get('path').group.traverse(o=>{if(o.isMesh)n+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3});return n})()`);
  check(`飾り道の三角形は、元の草原の0.5%より少ない（${own}、画面全体は${(after / BASELINE).toFixed(2)}倍）`, own < BASELINE * 0.005, own);

  const beach = await centerOf("beach");
  await place(beach.x - 23.5, beach.z + 11);
  await look(0.6, 0.3, 9);
  await picture("lighthouse");
  await ok("とうだいのそばで、ながめられる", `${prompt}.includes('上からながめる')`);
  await press();
  await adv(1);
  await ok("ながめている間は、高い所から映し、姿は隠れる", `game.camera.position.y>8&&!game.characters[game.active].object.visible&&${prompt}.includes('おりる')`);
  await picture("lighthouse-view");
  await press();
  await adv(1);
  await ok("おりると、元の映し方に戻る", "game.camera.position.y<6&&game.characters[game.active].object.visible");

  const festival = await centerOf("festival");
  await place(festival.x + 20.4, festival.z + 4.9);
  await look(-1.9, 0.25, 6);
  await picture("wheel-station");
  await ok("のりばで、観覧車に乗れる", `${prompt}.includes('観覧車に乗る')`);
  await press();
  await adv(18);
  await ok("ゴンドラに座った姿のまま、高く上がる", "game.camera.position.y>9&&game.characters[game.active].object.visible&&game.characters[game.active].position.y>6");
  await picture("wheel-ride");
  await adv(30);
  await ok("一周すると、おりる", `game.characters[game.active].object.visible&&!${works}.busy`);

  await ev("game.clock.toggle()");
  await adv(6);
  await place(beach.x - 23.5, beach.z + 9);
  await look(0.3, 0.2, 10);
  await picture("lighthouse-night");
  await place(forest.x + 2, forest.z + 18.5);
  await look(0, 0.4, 6);
  await picture("path-night");
  await ev("game.clock.toggle()");
  await adv(6);

  await reload();
  await ok("開き直しても、建った物と、残りのお金が残る", `game.shop.wallet.money===6500&&Object.keys(${works}.state.paid).length===6
    &&game.obstacles.some(o=>o.id==='works:box:0')&&${works}.shapes.size===5`);

  await ev(`for(const id of ['vase','lamp','painting'])game.shop.owned.add(id)`);
  await place(-2.5, -15.5 + 2.7);
  await adv(0.5);
  await press();
  await ok("おうちに入れる", "game.indoors&&game.room==='home'");
  await ev("game.characters[game.active].position.set(0,0,3.9)");
  await adv(0.3);
  await ok("広くなったおうちは、前より奥まで歩ける", "Math.hypot(game.characters[game.active].position.x,game.characters[game.active].position.z)>3.5");
  await ev("game.characters[game.active].position.set(0,0,1.5)");
  await adv(0.3);
  if (phone) await click(await middleOf("#decorate"));
  else await tap("KeyG", "g");
  await adv(0.3);
  await ok("飾る場所が12か所と、壁と床の色になる", "document.querySelectorAll('#decor-items button').length===13");
  await ev("[...document.querySelectorAll('#decor-items button')].find(b=>b.textContent.startsWith('扉の左')).click()");
  await adv(0.3);
  await ev("[...document.querySelectorAll('#decor-items button')].find(b=>b.textContent.startsWith('花びん')).click()");
  await adv(1);
  await ok("増えた場所に家具を置ける", "game.shop.room.spots['wide-front-left']==='vase'");
  await ev("document.getElementById('decor-close').click()");
  await look(0, 0.45, 5.8);
  await picture("home-wide");
  await reload();
  await ok("開き直しても、増えた場所の家具が残る", "game.shop.room.spots['wide-front-left']==='vase'");
}
