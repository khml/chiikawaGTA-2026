import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { create } from "../src/features/river-season.js";
import {
  alongNear, boatLamp, countOf, floaterAt, glint, JETTY_LAMPS, KINDS, loudness, MOST, SEE_WITHIN, showing,
} from "../src/river-season.ts";
import { gapToRiver, nearestOnRiver, onRiver, RIVER } from "../src/river.ts";
import { SEASONS, WEATHERS } from "../src/weather.ts";

const shown = (season, weather = "sunny", night = 0) => KINDS.filter((kind) => showing({ season, weather, night })[kind]).sort();
const spots = (kind, time, center) => Array.from({ length: MOST[kind] }, (_, i) => floaterAt(kind, i, time, center)).filter(Boolean);

test("川に浮かぶ物は、季節と昼夜で入れ替わる", () => {
  assert.deepEqual(shown("spring"), ["petal"]);
  assert.deepEqual(shown("spring", "sunny", 1), ["petal"]);
  assert.deepEqual(shown("summer"), ["lily"]);
  assert.deepEqual(shown("summer", "sunny", 1), ["firefly", "lily"]);
  assert.deepEqual(shown("autumn"), ["leaf"]);
  assert.deepEqual(shown("winter"), ["ice", "snow"]);
});

test("雨の日だけ水面に輪が広がり、夏の夜の虫は雨だと飛ばない", () => {
  for (const season of SEASONS) {
    for (const weather of WEATHERS) assert.equal(showing({ season, weather, night: 0 }).ripple, weather === "rain");
  }
  assert.deepEqual(shown("summer", "rain", 1), ["lily", "ripple"]);
});

test("水に浮かぶ物と飛ぶ物は、川のどこでも、いつでも、水の上にある", () => {
  for (const kind of KINDS.filter((k) => k !== "snow")) {
    for (let center = 0; center <= RIVER.length; center += 23) {
      for (const time of [0, 7.3, 500]) {
        for (const p of spots(kind, time, center)) {
          assert.ok(gapToRiver(p) < 0, `${kind} ${center}m ${time}秒: ${gapToRiver(p)}`);
          assert.ok(p.y > 0.035 && p.scale >= 0);
        }
      }
    }
  }
});

test("雪は岸の水ぎわに置き、水の上や川から離れた所には置かない", () => {
  for (let center = 0; center <= RIVER.length; center += 23) {
    for (const p of spots("snow", 0, center)) assert.ok(gapToRiver(p) > -0.4 && gapToRiver(p) < 0.7, `${center}m: ${gapToRiver(p)}`);
  }
});

test("花びらと落ち葉は下流へ流れ、水草は流れない", () => {
  const center = 150;
  for (const [kind, moves] of [["petal", true], ["leaf", true], ["ice", true], ["lily", false]]) {
    // 窓の端から反対の端へ回った物は数えない
    const moved = Array.from({ length: MOST[kind] }, (_, i) => [floaterAt(kind, i, 10, center), floaterAt(kind, i, 11, center)])
      .filter(([a, b]) => a && b && Math.hypot(b.x - a.x, b.z - a.z) < 5)
      .map(([a, b]) => nearestOnRiver(b).along - nearestOnRiver(a).along);
    const average = moved.reduce((sum, d) => sum + d, 0) / moved.length;
    if (moves) assert.ok(average > 0.25 && average < 0.75, `${kind} ${average}`);
    else assert.equal(average, 0);
  }
});

test("操作中の子が動いても、流れる物はついて来ない", () => {
  let kept = 0;
  for (let i = 0; i < MOST.petal; i++) {
    const [a, b] = [floaterAt("petal", i, 3, 150), floaterAt("petal", i, 3, 153)];
    if (!a || !b || Math.abs(nearestOnRiver(a).along - 151.5) > 25) continue;
    assert.deepEqual([a.x, a.z], [b.x, b.z]);
    kept++;
  }
  assert.ok(kept > 100);
});

test("川から遠い所では、浮かべる川の場所がなく、水の音もしない", () => {
  const near = onRiver(150);
  assert.ok(Math.abs(alongNear(near) - 150) < 1);
  assert.equal(loudness(near), 1);
  // 川は曲がるので、点のすぐ横ではなく、川のどこよりも東に取る
  const far = { x: Math.max(...RIVER.points.map(({ x }) => x)) + SEE_WITHIN + 20, z: near.z };
  assert.equal(alongNear(far), null);
  assert.equal(loudness(far), 0);
});

test("画質が下がると流れる物を減らすが、岸の雪は欠けさせない", () => {
  for (const kind of KINDS) {
    if (kind === "snow") assert.equal(countOf(kind, 3), MOST.snow);
    else assert.ok(countOf(kind, 3) < countOf(kind, 1) && countOf(kind, 1) < countOf(kind, 0));
  }
});

test("灯りの映り込みは見る人の方へ伸び、陸の上へは出ない", () => {
  for (const lamp of JETTY_LAMPS) {
    for (let a = 0; a < Math.PI * 2; a += 0.5) {
      const eye = { x: lamp.x + Math.sin(a) * 12, z: lamp.z + Math.cos(a) * 12 };
      const { turn, length } = glint(lamp, eye);
      assert.ok(Math.abs(Math.atan2(Math.sin(turn - a), Math.cos(turn - a))) < 1e-9);
      if (length) assert.ok(gapToRiver({ x: lamp.x + Math.sin(turn) * length, z: lamp.z + Math.cos(turn) * length }) < 0);
    }
  }
  const bow = boatLamp({ x: 1, z: 2, heading: Math.PI / 2 });
  assert.ok(bow.x > 2 && Math.abs(bow.z - 2) < 1e-9 && bow.y > 1);
});

/** 町の代わり。見た目は実物を作り、描かずに中身だけを調べる。 */
function town() {
  const here = onRiver(150);
  const weather = { season: "spring", weather: "sunny" };
  const levels = [];
  return {
    weather,
    levels,
    scene: new THREE.Scene(),
    world: { river: true },
    leader: { position: { x: here.x, z: here.z } },
    camera: { position: { x: here.x + 8, z: here.z } },
    quality: { level: 0 },
    audio: { river: (amount) => levels.push(amount) },
    features: { get: (id) => (id === "weather" ? weather : undefined) },
    night: 0,
    indoors: false,
    concert: false,
  };
}
const drawnBy = (scene) => scene.children.filter((mesh) => mesh.visible).map((mesh) => mesh.name.replace("river-", "")).sort();
const triangles = (mesh) => (mesh.geometry.index ?? mesh.geometry.attributes.position).count / 3;

test("町の季節と天気と昼夜を替えると、描く物がその場で入れ替わる", () => {
  const t = town();
  const feature = create(t);
  const see = (season, weather, night) => {
    Object.assign(t.weather, { season, weather });
    t.night = night;
    feature.step(1 / 60, { indoors: false, paused: false });
    return drawnBy(t.scene);
  };
  assert.deepEqual(see("spring", "sunny", 0), ["petal"]);
  assert.deepEqual(see("summer", "sunny", 1), ["firefly", "glints", "lamps", "lily"]);
  assert.deepEqual(see("autumn", "rain", 0), ["leaf", "ripple"]);
  assert.deepEqual(see("winter", "sunny", 0), ["ice", "snow"]);
});

test("川から遠いときと室内では、何も描かず、位置も計算し直さない", () => {
  const t = town();
  const feature = create(t);
  t.night = 1;
  feature.step(1 / 60, { indoors: false, paused: false });
  const petals = t.scene.getObjectByName("river-petal");
  const before = petals.instanceMatrix.version;
  t.leader.position.x += 80;
  feature.step(1 / 60, { indoors: false, paused: false });
  assert.deepEqual(drawnBy(t.scene), []);
  assert.equal(petals.instanceMatrix.version, before);
  assert.equal(t.levels.at(-1), 0);
  t.leader.position.x -= 80;
  feature.step(1 / 60, { indoors: true, paused: false });
  assert.equal(petals.instanceMatrix.version, before);
  assert.equal(t.levels.at(-1), 0);
});

test("流れる物は通り道をふさがず、足す三角形は2万以下", () => {
  const t = town();
  const feature = create(t);
  assert.deepEqual([feature.solids, feature.circles, feature.vehicles], [undefined, undefined, undefined]);
  const total = t.scene.children.reduce((sum, mesh) => sum + triangles(mesh) * mesh.instanceMatrix.count, 0);
  assert.ok(total <= 20000, `${total}`);
});
