// 舟をこぐ操作。PCはW・A・S・Dのキー、スマートフォンはスティックで、押したままの操作を替える。
const KEYS = { w: "KeyW", a: "KeyA", s: "KeyS", d: "KeyD" };

export function createRower({ cmd, down, phone, up }) {
  let held = "";
  const hold = async (wanted) => {
    if (wanted === held) return;
    if (phone) {
      const touch = (type, touchPoints) => cmd("Input.dispatchTouchEvent", { type, touchPoints });
      const [x, y] = [80, phone[1] - 120];
      const to = { id: 3, x: x + (wanted.includes("d") ? 34 : wanted.includes("a") ? -34 : 0), y: y + (wanted.includes("w") ? -44 : wanted.includes("s") ? 44 : 0) };
      if (!held) await touch("touchStart", [{ id: 3, x, y }]);
      if (wanted) await touch("touchMove", [to]);
      else await touch("touchEnd", []);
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
