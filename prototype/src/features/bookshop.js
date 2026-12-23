// 本屋の棚の本を読む遊び。本の一覧から選ぶと、中身が出る。町の時間は、画面を開いている間だけ止まる。
import { BOOKS } from "../books.ts";
import { roomOf } from "../rooms.ts";
import { createSheet, element } from "../sheet.js";

export function create(town) {
  const { shelf } = roomOf("bookshop");
  const sheet = createSheet({ id: "books", title: "本屋の本棚" });
  const list = () => {
    sheet.body.replaceChildren();
    element("p", "読みたい本を選んでね", sheet.body);
    const items = element("ul", "", sheet.body);
    for (const book of BOOKS) {
      const button = element("button", book.title, element("li", "", items), { type: "button" });
      button.style.cssText = `width:100%;margin-bottom:6px;text-align:left;border-left:10px solid ${book.color}`;
      button.addEventListener("click", () => read(book));
    }
    sheet.show("本屋の本棚");
  };
  const read = (book) => {
    sheet.body.replaceChildren();
    element("p", book.text, sheet.body).style.cssText = "font-size:15px;line-height:1.8";
    element("button", "本棚へもどる", sheet.body, { type: "button" }).addEventListener("click", list);
    sheet.show(book.title);
  };

  return {
    id: "bookshop",
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: () => sheet.hide(),
    target({ x, z, indoors }) {
      if (!indoors || town.indoors.room.id !== "bookshop") return null;
      const gap = Math.hypot(x - shelf.x, z - shelf.z);
      return gap < shelf.reach ? { gap, label: "本を読む", use: list } : null;
    },
  };
}
