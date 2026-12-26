// 舟をこぐ操作。PCはW・A・S・Dのキー、スマートフォンはスティックで、押したままの操作を替える。
const KEYS = { w: "KeyW", a: "KeyA", s: "KeyS", d: "KeyD" };

export function createRower({ down, phone, touch, up }) {
  let held = "";
  const hold = async (wanted) => {
    if (wanted === held) return;
    if (phone) {
      const [x, y] = [80, phone[1] - 120];
      const to = [3, x + (wanted.includes("d") ? 34 : wanted.includes("a") ? -34 : 0), y + (wanted.includes("w") ? -44 : wanted.includes("s") ? 44 : 0)];
      if (!held) await touch("touchStart", [[3, x, y]], 0);
      if (wanted) await touch("touchMove", [to], 0);
      else await touch("touchEnd", [], 0);
    } else {
      for (const key of held) if (!wanted.includes(key)) await up(KEYS[key], key);
      for (const key of wanted) if (!held.includes(key)) await down(KEYS[key], key);
    }
    held = wanted;
  };
  /** at にいる舟を、goal へ向ける。 */
  const steer = (at, goal) => {
    const off = Math.atan2(goal.x - at.x, goal.z - at.z) - at.heading;
    const turn = Math.atan2(Math.sin(off), Math.cos(off));
    return hold(`${Math.abs(turn) > 1.2 ? "" : "w"}${Math.abs(turn) < 0.15 ? "" : turn > 0 ? "a" : "d"}` || "w");
  };
  return { hold, steer };
}
