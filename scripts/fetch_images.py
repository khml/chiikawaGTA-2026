#!/usr/bin/env python3
"""キーワードでGoogle画像検索し、見つかった画像をまとめて保存する。

使い方:
    export SERPAPI_API_KEY=...
    python3 scripts/fetch_images.py "柴犬" -n 30

検索結果ページの直接スクレイピングは、Googleの規約とbot対策により
安定して動かないため採用せず、検索にはSerpApiを使う。
"""

import argparse
import http.client
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

SEARCH_URL = "https://serpapi.com/search.json"
USER_AGENT = "Mozilla/5.0 (compatible; image-fetcher/1.0)"
MAX_BYTES = 30 * 1024 * 1024
TIMEOUT = 20


class SearchError(Exception):
    pass


def search_page(keyword, page, api_key, lang, country, safe):
    params = {
        "engine": "google_images",
        "q": keyword,
        "ijn": page,
        "hl": lang,
        "gl": country,
        "safe": "active" if safe else "off",
        "api_key": api_key,
    }
    url = f"{SEARCH_URL}?{urllib.parse.urlencode(params)}"
    try:
        with urllib.request.urlopen(url, timeout=60) as res:
            data = json.load(res)
    except urllib.error.HTTPError as e:
        try:
            detail = json.load(e).get("error", "")
        except (ValueError, AttributeError):
            detail = ""
        raise SearchError(f"HTTP {e.code} {detail}".strip()) from None
    except (OSError, ValueError, http.client.HTTPException) as e:
        raise SearchError(str(e)) from None

    results = data.get("images_results") or []
    error = data.get("error", "")
    # SerpApiは「0件」もerrorで返すため、本当の失敗と区別する
    if error and not results and "any results" not in error:
        raise SearchError(error)
    return results


def iter_results(search):
    """重複URLを除いた検索結果を、尽きるまで必要な分だけ取得する。

    検索はページごとに課金枠を消費するので、先読みはしない。
    """
    seen = set()
    page = 0
    while True:
        fresh = []
        for item in search(page):
            url = item.get("original")
            if url and url not in seen:
                seen.add(url)
                fresh.append(item)
        if not fresh:
            return
        yield from fresh
        page += 1


def image_extension(data):
    # 拡張子やContent-Typeは、エラーページのHTMLでも画像を名乗ることがあり信用できない
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return "gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[4:12] in (b"ftypavif", b"ftypavis"):
        return "avif"
    if data.startswith(b"BM"):
        return "bmp"
    return None


def download(item):
    """(画像データ, 拡張子, 失敗理由) を返す。1枚の失敗で全体を止めない。"""
    url = item["original"]
    if not url.lower().startswith(("http://", "https://")):
        return None, None, "http(s)以外のURL"
    headers = {"User-Agent": USER_AGENT}
    try:
        request = urllib.request.Request(
            urllib.parse.quote(url, safe="%/:=&?~#+!$,;'@()*[]"), headers=headers
        )
        with urllib.request.urlopen(request, timeout=TIMEOUT) as res:
            data = res.read(MAX_BYTES + 1)
    except (OSError, ValueError, http.client.HTTPException) as e:
        return None, None, str(e)
    if len(data) > MAX_BYTES:
        return None, None, "サイズ上限超過"
    ext = image_extension(data)
    if ext is None:
        return None, None, "対応画像形式ではない"
    return data, ext, None


def fetch(results, count, out_dir, workers):
    """count枚保存できるか検索結果が尽きるまで、失敗分を次の候補で補う。"""
    saved = []
    try:
        with ThreadPoolExecutor(max_workers=workers) as pool:
            while len(saved) < count:
                need = min(count - len(saved), workers)
                batch = [item for _, item in zip(range(need), results)]
                if not batch:
                    break
                for item, (data, ext, error) in zip(batch, pool.map(download, batch)):
                    if error:
                        print(f"  skip {item['original']} ({error})", file=sys.stderr)
                        continue
                    out_dir.mkdir(parents=True, exist_ok=True)
                    name = f"{len(saved) + 1:03d}.{ext}"
                    (out_dir / name).write_bytes(data)
                    saved.append({
                        "file": name,
                        "title": item.get("title"),
                        "image_url": item["original"],
                        "page_url": item.get("link"),
                        "source": item.get("source"),
                    })
                    print(f"  [{len(saved)}/{count}] {name}")
    finally:
        # 途中のページで検索が失敗しても、保存済み画像の出典を失わない
        if saved:
            (out_dir / "metadata.json").write_text(
                json.dumps(saved, ensure_ascii=False, indent=2), encoding="utf-8"
            )
    return saved


def positive_int(value):
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError("1以上を指定してください")
    return number


def main():
    parser = argparse.ArgumentParser(description="Google画像検索の結果を一括保存する")
    parser.add_argument("keyword", help="検索キーワード")
    parser.add_argument("-n", "--count", type=positive_int, default=20, help="保存枚数 (既定: 20)")
    parser.add_argument("-o", "--output", type=Path, default=Path("images"), help="保存先 (既定: images)")
    parser.add_argument("--workers", type=positive_int, default=8, help="並列数 (既定: 8)")
    parser.add_argument("--lang", default="ja", help="検索言語 (既定: ja)")
    parser.add_argument("--country", default="jp", help="検索地域 (既定: jp)")
    parser.add_argument("--no-safe", action="store_true", help="セーフサーチを無効にする")
    args = parser.parse_args()

    api_key = os.environ.get("SERPAPI_API_KEY")
    if not api_key:
        sys.exit("環境変数 SERPAPI_API_KEY を設定してください (取得: https://serpapi.com/)")

    folder = re.sub(r'[\\/:*?"<>|\s]+', "_", args.keyword).strip("._")[:60] or "search"
    out_dir = args.output / folder / datetime.now().strftime("%Y%m%d_%H%M%S")

    results = iter_results(
        lambda page: search_page(
            args.keyword, page, api_key, args.lang, args.country, not args.no_safe
        )
    )
    try:
        saved = fetch(results, args.count, out_dir, args.workers)
    except SearchError as e:
        sys.exit(f"検索に失敗しました: {e}")
    if not saved:
        sys.exit("画像を取得できませんでした")
    print(f"{len(saved)}枚を {out_dir} に保存しました")


if __name__ == "__main__":
    main()
