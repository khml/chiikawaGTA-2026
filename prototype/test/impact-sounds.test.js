import assert from "node:assert/strict";
import { test } from "node:test";
import { createDamageSounds, damageSounds, hitSounds } from "../src/impact-sounds.ts";
import { Listener, SOUNDS } from "../src/sounds.js";
import { collideCar } from "../src/vehicle.ts";

const hit = (kind, impact, broke = false) => ({ target: { kind }, impact, broke, point: { x: 1, z: 2 } });
const nameOf = (...args) => hitSounds([hit(...args)])[0]?.name;
const loudness = ({ name, strength }) => SOUNDS[name].volume * strength;

test("壊れた物によって、決まった音が鳴る", () => {
  const sounds = {
    bush: "rustle", hibiscus: "rustle", toadstool: "rustle", tree: "fell", palm: "fell", wood: "fell",
    table: "clatter", desk: "clatter", signboard: "clatter", cart: "clatter", flag: "clatter",
    parasol: "clatter", tub: "clatter", campfire: "clatter", balloons: "pop", pile: "hay", castle: "hay",
  };
  for (const [kind, name] of Object.entries(sounds)) assert.equal(nameOf(kind, 6, true), name, kind);
});

test("壊れない物や車に当たると、強いほど大きく、強い当たりは低い音になる", () => {
  const loud = [2, 4, 6, 8].map((impact) => loudness(hitSounds([hit("rock", impact)])[0]));
  assert.deepEqual(loud, [...loud].sort((a, b) => a - b));
  assert.ok(loud[3] > loud[0] * 2);
  assert.equal(nameOf("rock", 2), "bonk");
  assert.equal(nameOf(undefined, 7), "bang");
  assert.ok(SOUNDS.bang.notes[0].from < SOUNDS.bonk.notes[0].from);
});

test("弱くこすっただけでは鳴らない", () => {
  assert.deepEqual(hitSounds([hit("rock", 0.8)]), []);
});

test("同じ瞬間の同じ音は、いちばん強い1回にまとめる", () => {
  const sounds = hitSounds([hit("rock", 2), hit("rock", 4)]);
  assert.equal(sounds.length, 1);
  assert.equal(sounds[0].strength, hitSounds([hit("rock", 4)])[0].strength);
});

test("壁に触れ続けても、ぶつかる音は1回だけ鳴る", () => {
  const wall = [{ minX: -5, maxX: 5, minZ: 3, maxZ: 4 }];
  const bounds = [{ minX: -20, maxX: 20, minZ: -20, maxZ: 20 }];
  let car = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
  const heard = [];
  for (let i = 0; i < 180; i++) {
    car = collideCar({ ...car, speed: Math.max(car.speed, 4), z: car.z + Math.max(car.speed, 4) / 60 }, wall, bounds);
    heard.push(...hitSounds(car.hits));
  }
  assert.equal(heard.length, 1);
});

test("傷みが進むと部品、煙、停止の音が順に鳴り、直ると合図が鳴る", () => {
  const at = (stage, amount = stage * 25) => ({ stage, amount });
  const heard = (before, after) => damageSounds(at(before), at(after));
  assert.deepEqual(heard(0, 1), []);
  assert.deepEqual(heard(1, 2), ["parts"]);
  assert.deepEqual(heard(2, 3), ["hiss"]);
  assert.deepEqual(heard(3, 4), ["stall"]);
  assert.deepEqual(heard(0, 4), ["parts", "hiss", "stall"]);
  assert.deepEqual(heard(4, 0), ["repaired"]);
  assert.deepEqual(heard(2, 2), []);
  assert.deepEqual(damageSounds(at(0, 10), at(0)), ["repaired"]);
});

test("傷みの音は、どの車でも段階が変わったときに1回だけ鳴り、車を貸し借りしても鳴り直さない", () => {
  const names = [];
  const hear = createDamageSounds((name) => names.push(name));
  const damage = { amount: 0, stage: 0 };
  const [town, borrowed] = [{ x: 0, z: 0 }, { x: 1, z: 0 }];
  hear(damage, town, false);
  Object.assign(damage, { amount: 50, stage: 2 });
  hear(damage, town, false);
  hear(damage, borrowed);
  hear(damage, town, false);
  assert.deepEqual(names.splice(0), ["parts"]);
  Object.assign(damage, { amount: 0, stage: 0 });
  hear(damage, town, false);
  assert.deepEqual(names, []);
  Object.assign(damage, { amount: 10, stage: 0 });
  hear(damage, borrowed);
  Object.assign(damage, { amount: 0, stage: 0 });
  hear(damage, borrowed);
  assert.deepEqual(names, ["repaired"]);
});

test("ぶつかる音は、どれも依頼の合図より大きくならない", () => {
  for (const name of ["rustle", "fell", "clatter", "pop", "hay", "bonk", "bang", "parts", "hiss", "stall", "repaired"]) {
    assert.ok(SOUNDS[name].volume <= SOUNDS.success.volume, name);
  }
});

test("茂みを続けて10本壊しても、重なる音の大きさの合計は1を超えない", () => {
  const listener = new Listener();
  const now = { who: 0, position: { x: 0, y: 0, z: 0 }, speed: 0, driving: true, indoors: false, money: 0, talkers: [] };
  let played = [];
  for (let i = 0; i < 10; i++) {
    for (const { name, strength, at } of hitSounds([hit("bush", 8, true)])) listener.emit(name, { strength, at });
    played = [...played, ...listener.update(1 / 60, now)];
  }
  const total = played.reduce((sum, sound) => sum + loudness(sound), 0);
  assert.ok(played.length >= 1 && total < 1, `${played.length} ${total}`);
});

const still = { who: 0, position: { x: 0, y: 0, z: 0 }, speed: 0, driving: true, indoors: false, money: 0, talkers: [] };

test("ごつんは、斜めに擦って当たり直しても、0.2秒は続けて鳴らない", () => {
  const listener = new Listener();
  const after = (seconds, name) => {
    listener.update(seconds, still);
    listener.emit(name);
    return listener.update(0, still).map((sound) => sound.name);
  };
  assert.deepEqual(after(0, "bonk"), ["bonk"]);
  assert.deepEqual(after(0.1, "bonk"), []);
  assert.deepEqual(after(0.02, "bang"), []);
  assert.deepEqual(after(0.1, "bang"), ["bang"]);
});

test("壊れる速さに届かない茂みや花は、硬い音でなく小さながさっになる", () => {
  for (const kind of ["bush", "hibiscus", "toadstool", "hedge"]) {
    const [sound] = hitSounds([hit(kind, 2)]);
    assert.equal(sound.name, "rustle", kind);
    assert.ok(loudness(sound) < loudness(hitSounds([hit(kind, 2, true)])[0]) / 3, kind);
  }
});
