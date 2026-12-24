#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把当前项目整理成课程作品展要求的一个作品目录。

用法：
    python3 scripts/package-work.py            # 生成 course-submission/works/<id>/
    python3 scripts/package-work.py --strict   # 仍有占位符 / consent=false 时失败

只做静态网页文件与 meta.json 的整理和校验，不联网、不执行项目内任何脚本。
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORK_ID = "2026f-group-ddl-no-boom"
OUT_DIR = ROOT / "course-submission" / "works" / WORK_ID

# 老师仓库 docs/SUBMISSION.md 的网页静态文件白名单
ALLOWED_EXT = {
    ".html", ".htm", ".css", ".js", ".mjs", ".json", ".png", ".jpg", ".jpeg",
    ".webp", ".gif", ".svg", ".ico", ".avif", ".woff", ".woff2", ".ttf",
    ".otf", ".mp4", ".webm", ".mp3", ".wav", ".ogg", ".txt", ".vtt",
}

# 只复制这些顶层条目；README.md、脚本、.git 等工程文件不进入作品目录
ENTRIES = ["index.html", "meta.json", "app", "assets"]


def fail(message: str) -> None:
    print("错误：" + message, file=sys.stderr)
    sys.exit(1)


def load_meta() -> dict:
    path = ROOT / "meta.json"
    if not path.is_file():
        fail("找不到 meta.json")
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        fail("meta.json 解析失败：{}".format(exc))


def validate_meta(meta: dict) -> list[str]:
    warnings: list[str] = []
    required = ["assignment", "title", "authors", "level", "type", "date", "summary", "consent", "repo"]
    missing = [key for key in required if key not in meta]
    if missing:
        fail("meta.json 缺少必填字段：" + "、".join(missing))
    if meta.get("assignment") not in ("creative", "dsh"):
        fail("meta.json 的 assignment 只能是 creative 或 dsh")
    if not isinstance(meta.get("authors"), list) or not meta["authors"]:
        fail("meta.json 的 authors 须为非空字符串数组")
    if meta.get("type") != "html":
        fail("meta.json 的 type 固定为 html")
    if meta.get("level") not in ("undergrad", "grad"):
        fail("meta.json 的 level 只能是 undergrad 或 grad")
    if not str(meta.get("repo", "")).startswith("https://github.com/"):
        fail("meta.json 的 repo 须为 https://github.com/<用户名>/<仓库名> 形式")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(meta.get("date", ""))):
        fail("meta.json 的 date 须为 YYYY-MM-DD")
    if len(str(meta.get("summary", ""))) > 60:
        fail("meta.json 的 summary 不能超过 60 字")
    links = meta.get("links", [])
    if not isinstance(links, list) or len(links) > 3:
        fail("meta.json 的 links 须为不超过 3 项的数组")
    for item in links:
        if not isinstance(item, dict) or not str(item.get("url", "")).startswith(("http://", "https://")):
            fail("meta.json 的 links 每项须为 {label, url}，且 url 为 http(s) 地址")
    if meta.get("consent") is not True:
        warnings.append("consent 仍为 false：未获全组同意，课程展不会发布")
    if not (ROOT / str(meta.get("entry", "index.html"))).is_file():
        fail("meta.json 指定的 entry 文件不存在：" + str(meta.get("entry")))
    thumbnail = meta.get("thumbnail")
    if thumbnail and not (ROOT / str(thumbnail)).is_file():
        warnings.append("meta.json 指定的 thumbnail 不存在：{}".format(thumbnail))
    return warnings


def copy_entry(src: Path, dest: Path) -> int:
    """复制一个文件或目录，返回复制的文件数。"""
    if not src.exists():
        fail("缺少要打包的条目：" + str(src.relative_to(ROOT)))
    if src.is_symlink():
        fail("不允许打包软链接：" + str(src))
    if src.is_file():
        if src.name.startswith("."):
            fail("不允许打包隐藏文件：" + str(src.relative_to(ROOT)))
        if re.search(r"\d{12}", src.name):
            fail("文件名疑似包含 12 位学号，请先改名：" + str(src.relative_to(ROOT)))
        if src.suffix.lower() not in ALLOWED_EXT:
            fail("文件类型不在课程展白名单内：" + str(src.relative_to(ROOT)))
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dest)
        return 1
    dest.mkdir(parents=True, exist_ok=True)
    count = 0
    for child in sorted(src.iterdir()):
        if child.name.startswith("."):
            continue
        count += copy_entry(child, dest / child.name)
    return count


def scan_placeholders(warnings: list[str]) -> None:
    """检查打包后的网页文本，避免占位符跟着提交到课程展。"""
    text_ext = {".html", ".htm", ".css", ".js", ".mjs", ".json", ".txt", ".svg"}
    for path in sorted(OUT_DIR.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in text_ext:
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        rel = path.relative_to(OUT_DIR)
        if "YOUR_GITHUB_USERNAME" in text:
            warnings.append("{} 里还有 YOUR_GITHUB_USERNAME 占位符".format(rel))
        if "待填写" in text:
            warnings.append("{} 里还有待填写的姓名或内容".format(rel))


def main() -> int:
    parser = argparse.ArgumentParser(description="生成课程作品展提交目录")
    parser.add_argument("--strict", action="store_true", help="占位符或 consent=false 时返回非零退出码")
    args = parser.parse_args()

    meta = load_meta()
    warnings = validate_meta(meta)

    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True)

    file_count = 0
    for name in ENTRIES:
        file_count += copy_entry(ROOT / name, OUT_DIR / name)
    scan_placeholders(warnings)

    total_bytes = sum(path.stat().st_size for path in OUT_DIR.rglob("*") if path.is_file())
    print("已生成：{}".format(OUT_DIR))
    print("条目：{}　文件数：{}　总大小：{:.1f} KB".format("、".join(ENTRIES), file_count, total_bytes / 1024))
    print("\n提交前请确认：")
    print("  1. 已替换 index.html / meta.json 里的 GitHub 用户名、组员姓名与分工；")
    print("  2. 已部署自己的 GitHub Pages，并验证 / 和 /app/ 可以打开；")
    print("  3. 已征得全组同意公开署名，然后把 meta.json 的 consent 改为 true；")
    print("  4. 已用老师仓库的 preview.py 预览卡片，并确认仓库地址公开可访问。")

    if warnings:
        print("\n待处理：")
        for warning in warnings:
            print("  - " + warning)
        if args.strict:
            print("\n--strict 模式：请先处理以上事项。", file=sys.stderr)
            return 1
    else:
        print("\n检查通过：没有占位符，consent 已确认。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
