// 水車の里の住人を掲示板に出す。
import { addResidentRows } from "./resident-rows.js";

export function create(town) {
  addResidentRows(town, "village", "里の住人");
  return { id: "village-life" };
}
