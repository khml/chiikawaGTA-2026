// 修理キットで車を直すことと、車の具合の表示。
import { isTouchMode, onPress } from "./touch.js";

const byId = (id) => document.getElementById(id);
/** これより遅ければ、止まっているとみなす。 */
const STOPPED_SPEED = 0.1;

/**
 * 直せる車。運転中は、止まっている傷んだ車。歩きでは、そばの傷みきった車
 * （途中まで傷んだ車は、乗ってから直す）。reach(car) はそばにあるかを返す。
 */
export function repairTarget(cars, driving, position, reach) {
  if (driving) return Math.abs(driving.state.speed) < STOPPED_SPEED && driving.damage.amount > 0 ? driving : null;
  const near = cars.filter((car) => car.damage.wrecked && reach(car));
  // 壊れた車は乗る相手（nearestCar）から除かれるので、ここで別に選ぶ
  return near.sort((a, b) => a.distanceTo(position) - b.distanceTo(position))[0] ?? null;
}

/** now() は { driving, position, busy } を返す。busy は、お店や部屋の中など、直せない間。 */
export function createRepair({ cars, shop, reach, say, now }) {
  const button = byId("repair");
  const meter = byId("condition");
  const current = () => {
    const { driving, position, busy } = now();
    return busy || !shop.kits ? null : repairTarget(cars, driving, position, (car) => reach(car, position));
  };
  const use = () => {
    const car = current();
    if (!car || !shop.useKit()) return;
    car.damage.repair();
    say("車を直した！");
  };
  onPress(button, use);

  return {
    use,
    show() {
      const { driving } = now();
      if (driving) {
        const left = Math.round(100 - driving.damage.amount);
        /** @type {HTMLElement} */ (meter.firstElementChild).style.width = `${left}%`;
        meter.setAttribute("aria-valuenow", String(left));
      }
      button.hidden = !current();
      button.setAttribute("aria-label", `車を直す（キット残り${shop.kits}）`);
      button.firstElementChild.textContent = isTouchMode() ? `直す ×${shop.kits}` : `C：直す（残り${shop.kits}）`;
    },
  };
}
