import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { hideAndSeek } from "../src/areas/forest/area.js";
import { flagRace } from "../src/areas/festival/area.js";
import { weeding } from "../src/areas/field/weeding.js";
import { treasureHunt } from "../src/areas/beach/treasure.js";
import { createWorld } from "../src/world.js";

/** 幅320pxの画面の1行に、距離と残り時間を添えて略さずに出せる長さ。 */
const LIMIT = 10;
const fits = (short, where) => assert.ok(short && [...short].length <= LIMIT, `${where}: ${short}`);
const spots = Array.from({ length: 24 }, (_, i) => ({ x: i * 10, z: 0 }));

test("すべてのエリアの依頼の各段階に、次にすることの短い文と元の文がある", () => {
  const { areas } = createWorld(Object.values(AREAS));
  for (const { missions } of areas) {
    for (const { title, stages } of missions) {
      for (const stage of stages) {
        assert.ok(stage.text, title);
        fits(stage.short, title);
      }
    }
  }
});

test("かくれんぼの短い文は、近さと残りの人数を伝える", () => {
  const game = hideAndSeek(spots.slice(0, 5));
  game.update(0.1, { x: -4, z: 0 });
  assert.equal(game.short, "かなり近い あと5人");
  game.update(0.1, { x: -500, z: 0 });
  assert.equal(game.short, "どこかな あと5人");
  game.update(0.1, { x: 0, z: 0, driving: true });
  assert.equal(game.short, "車を降りる");
});

test("旗めぐりの短い文は、歩きでは乗車を、運転中は周と旗の番号を伝える", () => {
  const game = flagRace(spots.slice(0, 6));
  game.update(0.1, { x: -500, z: 0 });
  assert.equal(game.short, "車に乗る");
  game.update(0.1, { x: -500, z: 0, driving: true });
  assert.equal(game.short, "1周目 旗1/6");
  fits(game.short, "旗");
});

test("草むしり検定の短い文は、抜いた本数を伝える", () => {
  const game = weeding(spots);
  assert.equal(game.short, "草をぬく");
  game.update(0.1, { x: 0, z: 0 });
  assert.equal(game.short, "1本ぬいた");
});

test("宝探しの短い文は、探しているあいだ、しんごうを伝える", () => {
  const game = treasureHunt(spots.slice(0, 9), () => 0);
  game.update(0.1, { x: -500, z: 0 });
  assert.equal(game.short, "さがす ○○○○○");
  fits(game.short, "宝");
});

test("宝探しの短い文は、掘る場面と乗車中に、次にすることを伝える", () => {
  const game = treasureHunt(spots.slice(0, 9), () => 0);
  const [first] = game.buried;
  const said = [];
  const step = (player) => {
    game.update(0.6, player);
    fits(game.short, "宝");
    said.push(game.short);
  };
  step({ x: first.x, z: first.z + 1 });
  step({ x: first.x, z: first.z });
  step({ x: first.x, z: first.z });
  step({ x: first.x, z: first.z });
  step({ x: first.x, z: first.z });
  step({ x: first.x, z: first.z, driving: true });
  for (const want of ["ここで止まる", "ほっています", "発見！ あと2こ", "車を降りる"]) {
    assert.ok(said.includes(want), `${want}: ${said.join("/")}`);
  }
});
