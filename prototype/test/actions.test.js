import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";

const files = globSync(["e2e/*.mjs", "src/areas/*/e2e.mjs", "src/features/*/e2e.mjs"], { cwd: new URL("..", import.meta.url) }).sort();
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

// 自前の操作を残してよい物と、その理由
const OWN = {
  "e2e/actions.mjs": "共通の操作の置き場所",
  "e2e/pilot.mjs": "進めるたびに指を動かす操縦。複数の指を同時に置き、返事を待つ回数を詰めている",
  "e2e/save.mjs": "押すとページを開き直すことがあり、押したあとにゲームが無いことがある",
};

test("画面へ指やマウスを直接送るのは、共通の操作と操縦だけ", () => {
  const direct = files.filter((file) => /Input\.dispatch(Touch|Mouse)Event/.test(read(file)));
  assert.deepEqual(direct, ["e2e/actions.mjs", "e2e/pilot.mjs"]);
});

test("押す、触る、見回す、歩く、条件を待つ操作を自前で持つ確認は、理由のある物だけ", () => {
  // const press = pressing({ … }) は、共通の操作に押し方を渡しているだけなので数えない
  const own = /(?:function (?:touch|press|look|walk|until)\b|const (?:touch|press|look|walk|until) = (?:async )?(?:\(|\w+ =>))/;
  assert.deepEqual(files.filter((file) => own.test(read(file)) && !OWN[file]), []);
});
