import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { litPane, setLamps } from "../src/props/night.js";

const DAY = "#a9dcec";
const NIGHT = "#ffd57a";
const pane = () => litPane(new THREE.BufferGeometry(), NIGHT, DAY).material;
const shows = ({ visible, color }) => [visible, color.getHexString()];
const LIT = [true, NIGHT.slice(1)];

test("昼から夜、夜から昼に変わると、灯りがともり、消える", () => {
  const lamp = pane();
  for (let round = 0; round < 2; round++) {
    setLamps(0);
    assert.equal(lamp.visible, false);
    setLamps(1);
    assert.deepEqual(shows(lamp), LIT);
  }
});

test("移り変わりの途中は、昼の色と夜の色の間になる", () => {
  const lamp = pane();
  setLamps(0.5);
  const half = new THREE.Color(DAY).lerp(new THREE.Color(NIGHT), 0.5);
  assert.deepEqual(shows(lamp), [true, half.getHexString()]);
});

test("明るさが変わらなくても、あとから建った町の灯りがともる", () => {
  setLamps(1);
  const late = pane();
  setLamps(1);
  assert.deepEqual(shows(late), LIT);
});
