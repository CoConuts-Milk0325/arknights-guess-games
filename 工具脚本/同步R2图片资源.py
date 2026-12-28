#!/usr/bin/env python3
"""
明日方舟猜干员站点 · PRTS 图片资源 → WebP 压缩 → Cloudflare R2 一键增量同步脚本

功能：
1. 从根目录 operators.json 与 技能猜干员/skills.json 自动枚举全部立绘、技能图标、头像。
2. 复用与前端引擎完全一致的 UTF-8 MD5(原始PRTS文件名) 命名对象 Key：
   - 立绘：art/<md5>.webp
   - 技能图标：skill/<md5>.webp
   - 头像：avatar/<md5>.webp
3. 并发限速拉取 PRTS 原图（支持本地缓存与失败重试）→ Pillow 保留 Alpha 转 WebP：
   - 立绘：最长边等比缩至 1200px，WebP quality=88
   - 技能图标 & 头像：保持原尺寸，WebP quality=92
4. 枚举 R2 桶已有对象，仅增量上传缺失文件，并设置：
   - Content-Type: image/webp
   - Cache-Control: public, max-age=31536000, immutable

鉴权方式（自动读取项目根目录 .env.local / .env 或系统环境变量，二选一）：
- 方式 A（推荐，S3 兼容 API，纯标准库 SigV4 签名，无需 boto3）：
    R2_ACCOUNT_ID=a2fc4a123cc8808593a3e127c8f56b2e
    R2_BUCKET=arknights
    R2_ACCESS_KEY_ID=...
    R2_SECRET_ACCESS_KEY=...
- 方式 B（Cloudflare REST API Token，需具备 R2 Storage Object Write 权限）：
    R2_ACCOUNT_ID=a2fc4a123cc8808593a3e127c8f56b2e
    R2_BUCKET=arknights
    CLOUDFLARE_API_TOKEN=...

示例：
    .\\.ocr_venv\\Scripts\\python.exe 工具脚本\\同步R2图片资源.py
    .\\.ocr_venv\\Scripts\\python.exe 工具脚本\\同步R2图片资源.py --prepare-only
    .\\.ocr_venv\\Scripts\\python.exe 工具脚本\\同步R2图片资源.py --upload-only
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime
import hashlib
import hmac
import json
import os
import sys
import threading
import time
import urllib.parse
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Set, Tuple

import requests
from PIL import Image

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

ROOT_DIR = Path(__file__).resolve().parent.parent
OPERATORS_JSON = ROOT_DIR / "operators.json"
SKILLS_JSON = ROOT_DIR / "技能猜干员" / "skills.json"
DEFAULT_CACHE_DIR = ROOT_DIR / ".r2-image-cache"

PRTS_MEDIA_ENDPOINT = "https://media.prts.wiki"
NO_ELITE1_ART_OPERATORS = {"阿米娅(近卫)", "阿米娅(医疗)"}

DEFAULT_ACCOUNT_ID = "a2fc4a123cc8808593a3e127c8f56b2e"
DEFAULT_BUCKET = "arknights"
CACHE_CONTROL_HEADER = "public, max-age=31536000, immutable"
CONTENT_TYPE_WEBP = "image/webp"


@dataclass(frozen=True)
class AssetItem:
    category: str  # art | skill | avatar
    filename: str
    md5: str
    key: str
    prts_url: str


def md5_hex(text: str) -> str:
    return hashlib.md5(text.encode("utf-8")).hexdigest()


def build_prts_url(filename: str, digest: str) -> str:
    encoded = urllib.parse.quote(filename, safe="")
    return f"{PRTS_MEDIA_ENDPOINT}/{digest[0]}/{digest[:2]}/{encoded}"


def load_dotenv_files(root: Path) -> None:
    """加载 .env 与 .env.local（不覆盖已存在的环境变量，.env.local 优先级高于 .env）。"""
    merged: Dict[str, str] = {}
    for env_name in (".env", ".env.local"):
        env_path = root / env_name
        if not env_path.is_file():
            continue
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            key = k.strip()
            val = v.strip().strip('"').strip("'")
            if key:
                merged[key] = val
    for k, v in merged.items():
        if k not in os.environ or not os.environ[k].strip():
            os.environ[k] = v


def collect_assets(categories: Set[str]) -> List[AssetItem]:
    raw_operators = json.loads(OPERATORS_JSON.read_text(encoding="utf-8"))
    raw_skills = json.loads(SKILLS_JSON.read_text(encoding="utf-8"))

    seen_keys: Set[str] = set()
    items: List[AssetItem] = []

    def add_item(category: str, filename: str) -> None:
        if category not in categories:
            return
        clean = filename.strip()
        if not clean:
            return
        digest = md5_hex(clean)
        key = f"{category}/{digest}.webp"
        if key in seen_keys:
            return
        seen_keys.add(key)
        items.append(
            AssetItem(
                category=category,
                filename=clean,
                md5=digest,
                key=key,
                prts_url=build_prts_url(clean, digest),
            )
        )

    for op in raw_operators:
        if not isinstance(op, dict):
            continue
        name = str(op.get("干员") or "").strip()
        if not name:
            continue
        try:
            rarity = int(op.get("稀有度", 0)) + 1
        except (TypeError, ValueError):
            rarity = 1

        if "art" in categories:
            if name not in NO_ELITE1_ART_OPERATORS:
                add_item("art", f"立绘_{name}_1.png")
            if rarity >= 4:
                add_item("art", f"立绘_{name}_2.png")
            for idx in range(1, 11):
                skin_name = op.get(f"皮肤{idx}名称")
                if isinstance(skin_name, str) and skin_name.strip():
                    add_item("art", f"立绘_{name}_skin{idx}.png")

        if "avatar" in categories:
            avatar_file = f"头像_{name}_2.png" if rarity >= 4 else f"头像_{name}.png"
            add_item("avatar", avatar_file)

    if "skill" in categories and isinstance(raw_skills, dict):
        for skill_list in raw_skills.values():
            if not isinstance(skill_list, list):
                continue
            for entry in skill_list:
                if not isinstance(entry, dict):
                    continue
                skill_name = str(entry.get("技能名") or "").strip()
                if skill_name:
                    add_item("skill", f"技能_{skill_name}.png")

    return items


# ---------- PRTS 并发下载与 WebP 转换 ----------

_thread_local = threading.local()


def get_http_session() -> requests.Session:
    session = getattr(_thread_local, "session", None)
    if session is None:
        session = requests.Session()
        session.headers.update(
            {
                "User-Agent": "ArknightsGuessAssetsSync/1.0 (+https://coconutsmilk.top)",
                "Accept": "image/png,image/*;q=0.9,*/*;q=0.1",
            }
        )
        adapter = requests.adapters.HTTPAdapter(pool_connections=16, pool_maxsize=16)
        session.mount("https://", adapter)
        session.mount("http://", adapter)
        _thread_local.session = session
    return session


def raw_path_for(cache_dir: Path, item: AssetItem) -> Path:
    return cache_dir / "raw" / item.category / f"{item.md5}.png"


def webp_path_for(cache_dir: Path, item: AssetItem) -> Path:
    return cache_dir / "webp" / item.category / f"{item.md5}.webp"


def candidate_prts_urls(item: AssetItem) -> List[str]:
    urls = [item.prts_url]
    # 部分技能图标在 PRTS 上带中文/英文引号（如珊比的“慢慢走~”“不准走！”），404 时自动尝试补引号拉取
    if item.category == "skill" and item.filename.startswith("技能_") and item.filename.endswith(".png"):
        core = item.filename[len("技能_") : -len(".png")]
        if core and not (core.startswith("“") and core.endswith("”")) and not (core.startswith('"') and core.endswith('"')):
            for alt in (f"技能_“{core}”.png", f'技能_"{core}".png'):
                alt_url = build_prts_url(alt, md5_hex(alt))
                if alt_url not in urls:
                    urls.append(alt_url)
    return urls


def download_one(
    item: AssetItem,
    cache_dir: Path,
    force_download: bool,
    retries: int = 3,
    timeout: int = 30,
) -> Tuple[str, Optional[str]]:
    target = raw_path_for(cache_dir, item)
    if not force_download and target.is_file() and target.stat().st_size > 0:
        return ("skipped", None)

    target.parent.mkdir(parents=True, exist_ok=True)
    session = get_http_session()
    last_err = ""

    for url in candidate_prts_urls(item):
        for attempt in range(1, retries + 1):
            try:
                resp = session.get(url, timeout=timeout)
                if resp.status_code == 200 and resp.content:
                    content_type = resp.headers.get("Content-Type", "").lower()
                    if "text/html" in content_type:
                        last_err = f"返回 HTML 非图片 ({resp.status_code})"
                    else:
                        tmp = target.with_suffix(".png.tmp")
                        tmp.write_bytes(resp.content)
                        os.replace(tmp, target)
                        return ("downloaded", None)
                elif resp.status_code == 404:
                    last_err = f"HTTP 404 ({url})"
                    break
                else:
                    last_err = f"HTTP {resp.status_code}"
            except Exception as exc:
                last_err = str(exc)

            if attempt < retries:
                time.sleep(min(8.0, 1.2 * (2 ** (attempt - 1))))

    return ("failed", f"{last_err} ({item.prts_url})")


def convert_one(
    item: AssetItem,
    cache_dir: Path,
    art_max_side: int,
    art_quality: int,
    icon_quality: int,
    force_convert: bool,
) -> Tuple[str, Optional[str]]:
    src = raw_path_for(cache_dir, item)
    dst = webp_path_for(cache_dir, item)

    if not src.is_file() or src.stat().st_size == 0:
        return ("missing_raw", "缺少原图缓存")

    if not force_convert and dst.is_file() and dst.stat().st_size > 0:
        return ("skipped", None)

    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_suffix(".webp.tmp")

    try:
        with Image.open(src) as img:
            if img.mode != "RGBA":
                img = img.convert("RGBA")

            if item.category == "art":
                w, h = img.size
                max_side = max(w, h)
                if max_side > art_max_side:
                    scale = art_max_side / float(max_side)
                    new_size = (max(1, round(w * scale)), max(1, round(h * scale)))
                    img = img.resize(new_size, Image.Resampling.LANCZOS)
                quality = art_quality
            else:
                quality = icon_quality

            img.save(tmp, format="WEBP", quality=quality, method=4)
        os.replace(tmp, dst)
        return ("converted", None)
    except Exception as exc:
        if tmp.exists():
            tmp.unlink(missing_ok=True)
        return ("failed", str(exc))


# ---------- R2 客户端（S3 SigV4 与 Cloudflare REST API 双支持） ----------

class R2S3Client:
    """使用纯 Python 标准库实现 AWS Signature V4，直接对接 Cloudflare R2 S3 API。"""

    def __init__(self, account_id: str, bucket: str, access_key: str, secret_key: str) -> None:
        self.account_id = account_id
        self.bucket = bucket
        self.access_key = access_key
        self.secret_key = secret_key
        self.host = f"{account_id}.r2.cloudflarestorage.com"
        self.region = "auto"
        self.service = "s3"

    def _sign_headers(
        self,
        method: str,
        canonical_uri: str,
        query_params: Dict[str, str],
        extra_headers: Dict[str, str],
        payload_hash: str,
    ) -> Dict[str, str]:
        now = datetime.datetime.now(datetime.timezone.utc)
        amz_date = now.strftime("%Y%m%dT%H%M%SZ")
        date_stamp = now.strftime("%Y%m%d")

        headers: Dict[str, str] = {
            "host": self.host,
            "x-amz-content-sha256": payload_hash,
            "x-amz-date": amz_date,
        }
        for k, v in extra_headers.items():
            headers[k.lower()] = v.strip()

        sorted_header_keys = sorted(headers.keys())
        canonical_headers = "".join(f"{k}:{headers[k]}\n" for k in sorted_header_keys)
        signed_headers = ";".join(sorted_header_keys)

        sorted_query = sorted((urllib.parse.quote(str(k), safe="-_.~"), urllib.parse.quote(str(v), safe="-_.~")) for k, v in query_params.items())
        canonical_querystring = "&".join(f"{k}={v}" for k, v in sorted_query)

        canonical_request = "\n".join(
            [
                method,
                canonical_uri,
                canonical_querystring,
                canonical_headers,
                signed_headers,
                payload_hash,
            ]
        )

        credential_scope = f"{date_stamp}/{self.region}/{self.service}/aws4_request"
        string_to_sign = "\n".join(
            [
                "AWS4-HMAC-SHA256",
                amz_date,
                credential_scope,
                hashlib.sha256(canonical_request.encode("utf-8")).hexdigest(),
            ]
        )

        def _hmac(key_bytes: bytes, msg: str) -> bytes:
            return hmac.new(key_bytes, msg.encode("utf-8"), hashlib.sha256).digest()

        k_date = _hmac(("AWS4" + self.secret_key).encode("utf-8"), date_stamp)
        k_region = _hmac(k_date, self.region)
        k_service = _hmac(k_region, self.service)
        k_signing = _hmac(k_service, "aws4_request")
        signature = hmac.new(k_signing, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()

        authorization = (
            f"AWS4-HMAC-SHA256 Credential={self.access_key}/{credential_scope}, "
            f"SignedHeaders={signed_headers}, Signature={signature}"
        )

        out = {k: v for k, v in headers.items() if k != "host"}
        out["Authorization"] = authorization
        return out

    def list_existing_keys(self, prefix: str = "") -> Set[str]:
        existing: Set[str] = set()
        token: Optional[str] = None
        session = get_http_session()
        canonical_uri = f"/{self.bucket}"
        empty_hash = hashlib.sha256(b"").hexdigest()

        while True:
            params: Dict[str, str] = {"list-type": "2", "max-keys": "1000"}
            if prefix:
                params["prefix"] = prefix
            if token:
                params["continuation-token"] = token

            headers = self._sign_headers("GET", canonical_uri, params, {}, empty_hash)
            url = f"https://{self.host}{canonical_uri}"
            resp = session.get(url, params=params, headers=headers, timeout=30)
            if resp.status_code != 200:
                raise RuntimeError(f"R2 S3 ListObjectsV2 失败: HTTP {resp.status_code} {resp.text[:300]}")

            root = ET.fromstring(resp.text)
            ns = ""
            if root.tag.startswith("{"):
                ns = root.tag.split("}")[0] + "}"

            for content in root.findall(f"{ns}Contents"):
                key_el = content.find(f"{ns}Key")
                if key_el is not None and key_el.text:
                    existing.add(key_el.text)

            trunc_el = root.find(f"{ns}IsTruncated")
            is_truncated = trunc_el is not None and (trunc_el.text or "").lower() == "true"
            if not is_truncated:
                break
            next_el = root.find(f"{ns}NextContinuationToken")
            if next_el is None or not next_el.text:
                break
            token = next_el.text

        return existing

    def put_object(self, key: str, data: bytes, retries: int = 3) -> None:
        encoded_key = "/".join(urllib.parse.quote(seg, safe="-_.~") for seg in key.split("/"))
        canonical_uri = f"/{self.bucket}/{encoded_key}"
        payload_hash = hashlib.sha256(data).hexdigest()
        extra = {
            "content-type": CONTENT_TYPE_WEBP,
            "cache-control": CACHE_CONTROL_HEADER,
        }
        url = f"https://{self.host}{canonical_uri}"
        session = get_http_session()
        last_err = ""

        for attempt in range(1, retries + 1):
            try:
                headers = self._sign_headers("PUT", canonical_uri, {}, extra, payload_hash)
                resp = session.put(url, data=data, headers=headers, timeout=60)
                if resp.status_code in (200, 201):
                    return
                last_err = f"HTTP {resp.status_code} {resp.text[:200]}"
            except Exception as exc:
                last_err = str(exc)
            if attempt < retries:
                time.sleep(min(8.0, 1.0 * (2 ** (attempt - 1))))

        raise RuntimeError(f"S3 PutObject 失败 ({key}): {last_err}")


class R2RestClient:
    """使用 Cloudflare API Token（Bearer）直接对接 Cloudflare R2 REST API。"""

    def __init__(self, account_id: str, bucket: str, api_token: str) -> None:
        self.account_id = account_id
        self.bucket = bucket
        self.api_token = api_token
        self.base_url = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/r2/buckets/{bucket}/objects"

    def list_existing_keys(self, prefix: str = "") -> Set[str]:
        existing: Set[str] = set()
        cursor: Optional[str] = None
        session = get_http_session()

        while True:
            params: Dict[str, str] = {"per_page": "1000"}
            if prefix:
                params["prefix"] = prefix
            if cursor:
                params["cursor"] = cursor

            resp = session.get(
                self.base_url,
                params=params,
                headers={"Authorization": f"Bearer {self.api_token}"},
                timeout=30,
            )
            if resp.status_code != 200:
                raise RuntimeError(f"R2 REST ListObjects 失败: HTTP {resp.status_code} {resp.text[:300]}")

            payload = resp.json()
            for obj in payload.get("result") or []:
                key = obj.get("key")
                if key:
                    existing.add(key)

            info = payload.get("result_info") or {}
            next_cursor = info.get("cursor")
            is_truncated = info.get("is_truncated")
            if not is_truncated or not next_cursor or next_cursor == cursor:
                break
            cursor = next_cursor

        return existing

    def put_object(self, key: str, data: bytes, retries: int = 3) -> None:
        encoded_key = "/".join(urllib.parse.quote(seg, safe="-_.~") for seg in key.split("/"))
        url = f"{self.base_url}/{encoded_key}"
        session = get_http_session()
        headers = {
            "Authorization": f"Bearer {self.api_token}",
            "Content-Type": CONTENT_TYPE_WEBP,
            "Cache-Control": CACHE_CONTROL_HEADER,
        }
        last_err = ""
        for attempt in range(1, retries + 1):
            try:
                resp = session.put(url, data=data, headers=headers, timeout=60)
                if resp.status_code in (200, 201):
                    return
                last_err = f"HTTP {resp.status_code} {resp.text[:200]}"
            except Exception as exc:
                last_err = str(exc)
            if attempt < retries:
                time.sleep(min(8.0, 1.0 * (2 ** (attempt - 1))))

        raise RuntimeError(f"R2 REST PutObject 失败 ({key}): {last_err}")


def create_r2_client(account_id: str, bucket: str):
    access_key = os.environ.get("R2_ACCESS_KEY_ID", "").strip()
    secret_key = os.environ.get("R2_SECRET_ACCESS_KEY", "").strip()
    if access_key and secret_key:
        print(f"[R2] 使用 S3 API 模式上传至桶 {bucket} ({account_id})")
        return R2S3Client(account_id, bucket, access_key, secret_key)

    api_token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
    if api_token:
        print(f"[R2] 使用 Cloudflare REST API 模式上传至桶 {bucket} ({account_id})")
        return R2RestClient(account_id, bucket, api_token)

    raise RuntimeError(
        "未检测到 R2 上传凭据。请在项目根目录 .env.local 中配置以下任意一组：\n"
        "  1) S3 兼容令牌（推荐）：R2_ACCESS_KEY_ID + R2_SECRET_ACCESS_KEY\n"
        "  2) Cloudflare API 令牌：CLOUDFLARE_API_TOKEN\n"
        "也可加 --prepare-only 先完成本地下载与 WebP 压缩。"
    )


def format_bytes(num_bytes: int) -> str:
    size = float(num_bytes)
    for unit in ("B", "KB", "MB", "GB"):
        if size < 1024 or unit == "GB":
            return f"{size:.2f} {unit}"
        size /= 1024.0
    return f"{num_bytes} B"


def run_parallel_progress(
    label: str,
    items: List[AssetItem],
    worker_fn,
    max_workers: int,
) -> Tuple[Dict[str, int], List[Dict[str, str]]]:
    counts: Dict[str, int] = {}
    failures: List[Dict[str, str]] = []
    total = len(items)
    done = 0
    started = time.time()

    with concurrent.futures.ThreadPoolExecutor(max_workers=max_workers) as pool:
        future_map = {pool.submit(worker_fn, item): item for item in items}
        for fut in concurrent.futures.as_completed(future_map):
            item = future_map[fut]
            done += 1
            try:
                status, err = fut.result()
            except Exception as exc:
                status, err = "failed", str(exc)
            counts[status] = counts.get(status, 0) + 1
            if status == "failed" or err:
                failures.append({"key": item.key, "filename": item.filename, "error": err or status})

            if done % 100 == 0 or done == total:
                elapsed = max(0.1, time.time() - started)
                rate = done / elapsed
                print(f"[{label}] {done}/{total} ({done * 100 // max(1, total)}%) · {rate:.1f}/s · {counts}", flush=True)

    return counts, failures


def main() -> int:
    load_dotenv_files(ROOT_DIR)

    parser = argparse.ArgumentParser(description="PRTS 图片资源转 WebP 并增量同步至 Cloudflare R2")
    parser.add_argument("--cache-dir", type=Path, default=DEFAULT_CACHE_DIR, help="本地缓存目录（默认 .r2-image-cache）")
    parser.add_argument("--category", choices=("all", "art", "skill", "avatar"), default="all", help="仅处理指定类别")
    parser.add_argument("--limit", type=int, default=0, help="仅处理前 N 张（调试用，0 表示全部）")
    parser.add_argument("--download-workers", type=int, default=5, help="PRTS 下载并发数（建议 4~6）")
    parser.add_argument("--convert-workers", type=int, default=min(8, max(2, (os.cpu_count() or 4))), help="WebP 转码并发数")
    parser.add_argument("--upload-workers", type=int, default=12, help="R2 上传并发数")
    parser.add_argument("--art-max-side", type=int, default=1200, help="立绘最长边像素上限（默认 1200）")
    parser.add_argument("--art-quality", type=int, default=88, help="立绘 WebP 质量（默认 88）")
    parser.add_argument("--icon-quality", type=int, default=92, help="技能图标/头像 WebP 质量（默认 92）")
    parser.add_argument("--prepare-only", action="store_true", help="仅执行下载和 WebP 转换，跳过 R2 上传")
    parser.add_argument("--upload-only", action="store_true", help="跳过下载和转换，仅将本地 WebP 增量上传至 R2")
    parser.add_argument("--force-download", action="store_true", help="强制重新下载 PRTS 原图")
    parser.add_argument("--force-convert", action="store_true", help="强制重新生成 WebP")
    parser.add_argument("--force-upload", action="store_true", help="强制覆盖上传 R2 已有对象")
    parser.add_argument("--account-id", default=os.environ.get("R2_ACCOUNT_ID", DEFAULT_ACCOUNT_ID), help="Cloudflare Account ID")
    parser.add_argument("--bucket", default=os.environ.get("R2_BUCKET", DEFAULT_BUCKET), help="R2 桶名")
    args = parser.parse_args()

    categories = {"art", "skill", "avatar"} if args.category == "all" else {args.category}
    assets = collect_assets(categories)
    if args.limit > 0:
        assets = assets[: args.limit]

    cat_summary = {c: sum(1 for a in assets if a.category == c) for c in ("art", "skill", "avatar")}
    print(f"=== 资源枚举完成：共 {len(assets)} 张（art={cat_summary['art']}, skill={cat_summary['skill']}, avatar={cat_summary['avatar']}） ===")

    report: Dict[str, object] = {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "total": len(assets),
        "byCategory": cat_summary,
        "download": {},
        "convert": {},
        "upload": {},
        "failures": {},
    }

    if not args.upload_only:
        dl_counts, dl_failures = run_parallel_progress(
            "下载 PRTS",
            assets,
            lambda item: download_one(item, args.cache_dir, args.force_download),
            max_workers=max(1, args.download_workers),
        )
        report["download"] = dl_counts
        if dl_failures:
            report["failures"]["download"] = dl_failures  # type: ignore[index]

        cv_counts, cv_failures = run_parallel_progress(
            "转换 WebP",
            assets,
            lambda item: convert_one(
                item,
                args.cache_dir,
                args.art_max_side,
                args.art_quality,
                args.icon_quality,
                args.force_convert,
            ),
            max_workers=max(1, args.convert_workers),
        )
        report["convert"] = cv_counts
        if cv_failures:
            report["failures"]["convert"] = cv_failures  # type: ignore[index]

    raw_bytes = sum(raw_path_for(args.cache_dir, a).stat().st_size for a in assets if raw_path_for(args.cache_dir, a).is_file())
    webp_files = [(a, webp_path_for(args.cache_dir, a)) for a in assets if webp_path_for(args.cache_dir, a).is_file()]
    webp_bytes = sum(p.stat().st_size for _, p in webp_files)
    ratio = (1.0 - webp_bytes / raw_bytes) * 100.0 if raw_bytes > 0 else 0.0
    print(
        f"=== 本地产物统计：有效 WebP {len(webp_files)}/{len(assets)} 张 · "
        f"原图 {format_bytes(raw_bytes)} → WebP {format_bytes(webp_bytes)}（节省 {ratio:.1f}%） ==="
    )
    report["sizes"] = {
        "rawBytes": raw_bytes,
        "webpBytes": webp_bytes,
        "savedPercent": round(ratio, 2),
        "readyWebpCount": len(webp_files),
    }

    if not args.prepare_only:
        client = create_r2_client(args.account_id, args.bucket)
        prefix = "" if args.category == "all" else f"{args.category}/"
        existing_keys: Set[str] = set()
        if not args.force_upload:
            print(f"[R2] 正在枚举桶 {args.bucket} 已有对象（prefix={prefix!r}）...", flush=True)
            existing_keys = client.list_existing_keys(prefix=prefix)
            print(f"[R2] 桶内已有对象：{len(existing_keys)} 个", flush=True)

        to_upload = [a for a, _ in webp_files if args.force_upload or a.key not in existing_keys]
        skipped_existing = len(webp_files) - len(to_upload)
        print(f"[R2] 需增量上传：{len(to_upload)} 个，跳过已存在：{skipped_existing} 个", flush=True)

        if to_upload:
            def upload_one(item: AssetItem) -> Tuple[str, Optional[str]]:
                data = webp_path_for(args.cache_dir, item).read_bytes()
                client.put_object(item.key, data)
                return ("uploaded", None)

            up_counts, up_failures = run_parallel_progress(
                "上传 R2",
                to_upload,
                upload_one,
                max_workers=max(1, args.upload_workers),
            )
            up_counts["skipped_existing"] = skipped_existing
            report["upload"] = up_counts
            if up_failures:
                report["failures"]["upload"] = up_failures  # type: ignore[index]
        else:
            report["upload"] = {"uploaded": 0, "skipped_existing": skipped_existing}

    args.cache_dir.mkdir(parents=True, exist_ok=True)
    report_path = args.cache_dir / "sync-report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"=== 同步报告已写入：{report_path} ===")

    failures_dict = report.get("failures") or {}
    total_fail = sum(len(v) for v in failures_dict.values()) if isinstance(failures_dict, dict) else 0
    if total_fail > 0:
        print(f"[警告] 存在 {total_fail} 项失败，请查看 {report_path}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
