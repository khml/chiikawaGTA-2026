import assert from "node:assert/strict";
import { test } from "node:test";
import { createStartup } from "../src/meter.js";

test("起動の時間は、取り寄せ、町、支度、絵、仕上げに分けて記録し、足すと全体になる", () => {
  performance.mark("town");
  const startup = createStartup();
  assert.equal(startup.read(), null, "起動が終わる前は記録しない");
  startup.frame();
  performance.mark("ready");
  const { total, parts } = startup.read();
  assert.deepEqual(parts.map(([name]) => name), ["取り寄せ", "町", "支度", "絵", "仕上げ"]);
  assert.ok(parts.every(([, seconds]) => seconds >= 0), JSON.stringify(parts));
  assert.ok(Math.abs(parts.reduce((sum, [, seconds]) => sum + seconds, 0) - total) < 1e-9);
  assert.equal(total, performance.getEntriesByName("ready")[0].startTime / 1000);
});
