// 代わってもらった車の見た目の入れ替えと、待つ住人の姿。
import { VillagerView } from "./villager-view.js";
import { CAR_TYPES, topSpeedOf } from "./car-types.js";

const VOICE = { greeting: "どうぞ〜", lines: ["ドライブ、いってらっしゃい", "ゆっくり使ってね"] };

export class BorrowView {
  /** looks は町の住人の姿の並び。町の車の1台ごとに決まった姿を割り当てる。 */
  constructor(scene, views, spare, looks, shop) {
    this.scene = scene;
    this.spare = spare;
    this.looks = looks;
    this.shop = shop;
    this.residents = new Map();
    this.parents = new Map();
    this.shown = null;
    this.trafficViews = new Map(views.flatMap((view) => view.cars).map((view, i) => [view.state, { view, i }]));
  }

  lend(source) {
    const { view, i } = this.trafficViews.get(source);
    // 町の車はエリアの表示の組に入っていて、眠るとまとめて隠れるので、同じ組へ戻す
    this.parents.set(source, view.object.parent);
    view.object.removeFromParent();
    this.spare.setColor(`#${view.model.body.color.getHexString()}`);
    // 借りた車は、ガレージで変えない
    this.spare.topSpeed = topSpeedOf(CAR_TYPES.standard, this.shop.isOn("turbo"));
    this.spare.place();
    this.scene.add(this.spare.object);
    this.source = source;
    this.index = i;
  }

  back(source) {
    this.parents.get(source).add(this.trafficViews.get(source).view.object);
    // 続けて別の車を借りたときは、spare はもう次の車になっている
    if (source === this.source) {
      this.spare.object.removeFromParent();
      this.source = null;
    }
  }

  update(dt, loan, night) {
    const resident = loan && this.residentOf(this.index, loan.resident);
    if (this.shown !== resident) {
      this.shown?.object.removeFromParent();
      if (resident) this.scene.add(resident.object);
      this.shown = resident;
    }
    resident?.character.setNight(night);
    resident?.update(dt);
  }

  residentOf(i, state) {
    if (!this.residents.has(i)) {
      this.residents.set(i, new VillagerView(state, { ...this.looks[i % this.looks.length], voice: VOICE }, 0, []));
    }
    const view = this.residents.get(i);
    view.state = state;
    return view;
  }
}
