"""試作APKと、そのビルドで作った prototype/dist/android-town/site を照合する。"""
import os
import re
import subprocess
import sys
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
SITE = ROOT.parent / "prototype/dist/android-town/site"
PACKAGE = "net.chiikawagta.town.preview"


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def verify_assets(apk, site):
    index = (site / "index.html").read_text(encoding="utf-8")
    referenced = set(re.findall(r'"(assets/[^"/]+\.(?:js|wasm|glb))"', index))
    entries = {"index.html"} | referenced
    files = {p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_file()}
    require(files == entries, f"HTMLと配布元の不一致 {files ^ entries}")
    require(sum(p.endswith(".glb") for p in files) == 17, "町のGLBが17個必要です")
    for name, ext in (("town", "js"), ("physics", "wasm")):
        paths = [p for p in files if p.endswith("." + ext)]
        require(len(paths) == 1 and paths[0].startswith("assets/" + name + "-"), f"{name}の構成が違います")

    with ZipFile(apk) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)), "APKに重複ファイルがあります")
        # Androidの実行時プロファイルはゲームの配布物とは独立して生成される。
        profiles = {"assets/dexopt/baseline.prof", "assets/dexopt/baseline.profm"}
        assets = {p for p in names if p.startswith("assets/")} - profiles
        expected = {"assets/town/" + p for p in files}
        require(assets == expected, f"APKと配布元の不一致 {assets ^ expected}")
        for path in sorted(files):
            content = (site / path).read_bytes()
            require(content and archive.read("assets/town/" + path) == content, f"内容が違います {path}")
            if path != "index.html":
                digest = sha256(content).hexdigest()[:10]
                require(re.fullmatch(rf"assets/\w+-{digest}\.(js|wasm|glb)", path, re.ASCII),
                        f"ハッシュとファイル名が一致しません {path}")
    print(f"町の全{len(files)}ファイルが一致。HTML 1、JS 1、GLB 17、WASM 1")


def verify(apk):
    tools = Path(os.environ["ANDROID_HOME"]) / "build-tools/36.0.0"
    subprocess.run([tools / "apksigner", "verify", apk], check=True)
    manifest = subprocess.check_output([tools / "aapt", "dump", "badging", apk], text=True)
    require(f"package: name='{PACKAGE}' " in manifest, "試作版のIDと違います")
    require("launchable-activity: name='net.chiikawagta.town.TownActivity'" in manifest, "起動画面がありません")
    permissions = re.findall(r"uses-permission[^:\n]*: name='([^']+)'", manifest)
    require(set(permissions) <= {PACKAGE + ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"},
            f"想定外の権限 {permissions}")
    print(manifest.splitlines()[0], "署名検証合格", "権限", permissions)
    verify_assets(apk, SITE)
    print("SHA-256", sha256(apk.read_bytes()).hexdigest())


if __name__ == "__main__":
    verify(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "app/build/outputs/apk/debug/app-debug.apk")
