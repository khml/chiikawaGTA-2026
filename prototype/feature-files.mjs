// 遊びの追加で、組み立て用と確認用の一覧を別々に更新せずに済むようにする。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const source = join(import.meta.dirname, "src");

export function featureFolders(root = source) {
  return readdirSync(join(root, "features"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
    .map(({ name }) => name).sort();
}

/** 縦持ち用の規則は元のメディア条件の内側に置き、共通スタイルとの優先順を保つ。 */
export function townTemplate(root = source) {
  const folders = featureFolders(root);
  return readFileSync(join(root, "index.html"), "utf8").replace(
    /^ *\/\* features: (\w+\.css) \*\/\n/gm,
    (_, file) => folders.map((id) => join(root, "features", id, file))
      .filter((path) => existsSync(path)).map((path) => readFileSync(path, "utf8")).join(""),
  );
}
