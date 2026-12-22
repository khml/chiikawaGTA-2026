// 共有用の1ファイルに入れるため、プログラムとモデルをまとめて圧縮する形。
// モデルを文字に変えてからプログラムと一緒に圧縮すると、圧縮が効かず、文字への変換も二重になる。
import { gzipSync } from "node:zlib";

const GLB_HEADER = 12;
const CHUNK_HEADER = 8;

/** GLBを、どのモデルでも似ている説明（JSON）と、中身に分ける。 */
function split(glb) {
  const bytes = Buffer.from(glb);
  const end = GLB_HEADER + CHUNK_HEADER + bytes.readUInt32LE(GLB_HEADER);
  return { json: bytes.subarray(GLB_HEADER + CHUNK_HEADER, end), bin: bytes.subarray(end + CHUNK_HEADER) };
}

/** 種類ごとに並べる。似たものが近いほど圧縮が効くため、モデルごとには並べない。 */
export function pack(code, models) {
  const parts = [...models].map(([name, glb]) => ({ name, ...split(glb) }));
  const text = Buffer.from(code);
  const table = Buffer.from(JSON.stringify({
    code: text.length,
    models: parts.map(({ name, json, bin }) => [name, json.length, bin.length]),
  }));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(table.length);
  const packed = Buffer.concat([size, table, text, ...parts.map(({ json }) => json), ...parts.map(({ bin }) => bin)]);

  // 想定と違う作りのモデルを、壊れたまま配らないため
  const restored = unpack(packed).models;
  for (const [name, glb] of models)
    if (!Buffer.from(glb).equals(restored[name])) throw new Error(`${name} を元に戻せません`);
  return packed;
}

/** pack の逆。共有用のHTMLに文字列として埋め込むので、この関数の外にある物を使わない。 */
export function unpack(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 4 + view.getUint32(0, true);
  const take = (length) => bytes.subarray(at, (at += length));
  const text = (part) => new TextDecoder().decode(part);
  const table = JSON.parse(text(bytes.subarray(4, at)));
  const code = text(take(table.code));
  const jsons = table.models.map(([, length]) => take(length));
  const models = {};
  table.models.forEach(([name, , length], i) => {
    const json = jsons[i];
    const glb = new Uint8Array(28 + json.length + length);
    const words = new DataView(glb.buffer);
    [0x46546c67, 2, glb.length, json.length, 0x4e4f534a].forEach((word, k) => words.setUint32(k * 4, word, true));
    glb.set(json, 20);
    words.setUint32(20 + json.length, length, true);
    words.setUint32(24 + json.length, 0x004e4942, true);
    glb.set(take(length), 28 + json.length);
    models[name] = glb;
  });
  return { code, models };
}

const kib = (parts) => (gzipSync(Buffer.concat(parts), { level: 9 }).length * 4) / 3 / 1024;

/** 何がどれだけ占めるかを、共有用のファイルの中の大きさ（KiB）で返す。種類ごとに圧縮するので、合計は全体と少しずれる。 */
export function breakdown(code, models) {
  const parts = { "モデルの形": [], "モデルの動き": [], "モデルの絵": [], "モデルの説明": [] };
  for (const glb of models.values()) {
    const { json, bin } = split(glb);
    const { accessors = [], animations = [], bufferViews = [], images = [] } = JSON.parse(json);
    const pictures = new Set(images.map((image) => image.bufferView));
    const motions = new Set(animations.flatMap(({ samplers }) =>
      samplers.flatMap(({ input, output }) => [accessors[input].bufferView, accessors[output].bufferView])));
    parts["モデルの説明"].push(json);
    bufferViews.forEach((view, i) => {
      const { byteOffset = 0, byteLength } = view.extensions?.EXT_meshopt_compression ?? view;
      const kind = pictures.has(i) ? "モデルの絵" : motions.has(i) ? "モデルの動き" : "モデルの形";
      parts[kind].push(bin.subarray(byteOffset, byteOffset + byteLength));
    });
  }
  return { "プログラム": kib([Buffer.from(code)]), ...Object.fromEntries(Object.entries(parts).map(([kind, list]) => [kind, kib(list)])) };
}
