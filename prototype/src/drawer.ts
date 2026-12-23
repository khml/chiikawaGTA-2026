// 遊びごとに分けた保存場所。1つの記録に足していくと、並行して作る遊びどうしで形がぶつかる。
const PREFIX = "chiikawa-town:";

export type Drawer = ReturnType<typeof openDrawer>;

/** storage は使えない環境では null。残せなくても、開いている間は遊べるようにする。 */
export function openDrawer(storage: Pick<Storage, "getItem" | "setItem"> | null | undefined, name: string) {
  return {
    /** 記録が無い、または壊れていれば null。中身の点検は、呼ぶ側が行う。 */
    read(): any {
      try {
        return JSON.parse(storage?.getItem(PREFIX + name) ?? "null");
      } catch {
        return null;
      }
    },
    /** 残せたら true。 */
    write(value: unknown) {
      try {
        storage?.setItem(PREFIX + name, JSON.stringify(value));
        return Boolean(storage);
      } catch {
        return false;
      }
    },
  };
}
