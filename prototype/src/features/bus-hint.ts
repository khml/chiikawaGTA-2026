// 乗り場に初めて近づいたときの、乗り方の案内。バスが乗れる物だと気づかれにくいので、1度だけ知らせる。
import { openDrawer } from "../drawer.ts";

const NEAR_METERS = 6;
const WORDS = "バス停だよ。バスは無料。来たら乗って、好きな所で降りられるよ";

export function create(town) {
  const drawer = openDrawer(town.storage, "bus");
  const stands = ["bus", "tour-bus"].flatMap((id) => town.features.get(id)?.stands ?? []);
  let told = drawer.read()?.told === true;
  /** 自分の案内を出している間 true。 */
  let telling = false;

  function remember(value: boolean) {
    told = value;
    drawer.write({ told });
  }

  return {
    id: "bus-hint",
    every: 0.5,
    step(dt, { indoors, paused }) {
      if (telling) {
        const { said } = town;
        if (said === WORDS) return;
        telling = false;
        // 町に着いた知らせなどに替わられると、読む間がない。次に近づいたときに、もう一度知らせる
        if (said) remember(false);
      }
      if (told || indoors || paused || town.occupied) return;
      const { x, z } = town.leader.position;
      if (!stands.some((stop) => Math.hypot(stop.x - x, stop.z - z) < NEAR_METERS)) return;
      // 出ている知らせを、読み終わる前に消さない
      if (town.said) return;
      // 出している途中で画面を閉じても、次に開いたときに繰り返さない
      remember(true);
      telling = true;
      town.say(WORDS);
    },
  };
}
