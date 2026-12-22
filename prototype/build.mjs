// サーバーなしで開けるよう、Three.jsとモデルをすべて1つのHTMLに埋め込む。
// file:// で開いたページからは、別ファイルのモデルを読み込めないため。
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { gzipSync } from "node:zlib";
import { Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, resample, textureCompress, weld } from "@gltf-transform/functions";
import { build } from "esbuild";
import { MeshoptEncoder } from "meshoptimizer/encoder";
import sharp from "sharp";

// npm run build -- _template のように渡すと、登録していないエリアも入れた dist/_template.html を作る
const [extra] = process.argv.slice(2);

const at = (path) => new URL(path, import.meta.url);

await MeshoptEncoder.ready;
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });

/** 共有先の1MiBに収めるため、埋め込む直前にモデルを軽くする。assets/ の元モデルは変えない。 */
const compactModels = {
  name: "compact-models",
  setup({ onLoad }) {
    onLoad({ filter: /\.glb$/ }, async ({ path }) => {
      const model = await io.read(path);
      await model.transform(
        dedup(), weld(), resample(), prune(),
        textureCompress({ encoder: sharp, targetFormat: "webp", quality: 88 }),
        meshopt({ encoder: MeshoptEncoder, level: "high" }));
      return { contents: await io.writeBinary(model), loader: "binary" };
    });
  },
};

const withExtraArea = {
  name: "extra-area",
  setup({ onLoad }) {
    onLoad({ filter: /src\/areas\/index\.js$/ }, async ({ path }) => ({
      contents: `${await readFile(path, "utf8")}\nexport * from "./${extra}/index.js";`, loader: "js", resolveDir: dirname(path),
    }));
  },
};

const result = await build({
  entryPoints: [at("src/main.js").pathname],
  bundle: true,
  minify: true,
  write: false,
  format: "iife",
  target: "es2022",
  charset: "utf8",
  plugins: [compactModels, ...(extra ? [withExtraArea] : [])],
});

const template = await readFile(at("src/index.html"), "utf8");
const [before, after] = template.split("<!-- BUNDLE -->");
const script = result.outputFiles[0].text;
await mkdir(at("dist/"), { recursive: true });

async function emit(name, tag) {
  const html = `${before}${tag}${after}`;
  await writeFile(at(`dist/${name}`), html);
  console.log(`dist/${name} ${Math.ceil(Buffer.byteLength(html) / 1024)} KiB`);
}

await emit(`${extra ?? "index"}.html`, `<script>${script}</script>`);

// 1ファイル1MiBまでの共有先に置くための版。中身は同じで、開いたときに展開する。
const packed = gzipSync(script, { level: 9 }).toString("base64");
await emit(`${extra ?? "index"}.packed.html`, `<script>
(async () => {
  const bytes = Uint8Array.from(atob("${packed}"), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const script = document.createElement("script");
  script.textContent = await new Response(stream).text();
  document.body.append(script);
})().catch((error) => {
  document.getElementById("message").textContent = "起動できませんでした: " + error.message;
});
</script>`);
