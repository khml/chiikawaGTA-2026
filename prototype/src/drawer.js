// 遊びごとに分けた保存場所。1つの記録に足していくと、並行して作る遊びどうしで形がぶつかる。
const PREFIX = "chiikawa-town:";

/** storage は使えない環境では null。残せなくても、開いている間は遊べるようにする。 */
export function openDrawer(storage, name) {
  return {
    /** 記録が無い、または壊れていれば null。中身の点検は、呼ぶ側が行う。 */
    read() {
      try {
        return JSON.parse(storage?.getItem(PREFIX + name) ?? "null");
      } catch {
        return null;
      }
    },
    /** 残せたら true。 */
    write(value) {
      try {
        storage?.setItem(PREFIX + name, JSON.stringify(value));
        return Boolean(storage);
      } catch {
        return false;
      }
    },
  };
}
