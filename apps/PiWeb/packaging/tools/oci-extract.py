#!/usr/bin/env python3
"""从 OCI / Docker Registry 拉镜像，只解出某一个目录（默认 /app），不依赖 docker。

为什么不用 docker：我们要的是上游已经构建好的那堆文件，不是去跑它。
本脚本只做 pull + 按层解包（只写指定前缀下的普通文件），因此在 x86_64 机器上
也能安全地取 arm64 产物 —— 全程不解压/执行镜像里的可执行文件。

用法：
  oci-extract.py --repo agegr/pi-web --tag 0.20.0 --arch arm64 \
                 --prefix app/ --outdir .build/server

输出：
  <outdir>/            镜像里 app/ 的内容（前缀已剥掉，可直接当 server/ 用）
  <outdir>.digest      该架构的 manifest digest + 镜像 config（provenance 用）
  <outdir>.config.json 镜像 config（Env/Cmd/WorkingDir，核对用）

私有仓库/限流时：export GHCR_TOKEN=...（读包权限的 PAT）即可带认证拉取。
（不读 GITHUB_TOKEN：CI 的仓库 token 拉不了别家的包。）
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tarfile
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

ACCEPT_INDEX = ", ".join(
    [
        "application/vnd.oci.image.index.v1+json",
        "application/vnd.docker.distribution.manifest.list.v2+json",
        "application/vnd.oci.image.manifest.v1+json",
        "application/vnd.docker.distribution.manifest.v2+json",
    ]
)
ACCEPT_MANIFEST = ", ".join(
    [
        "application/vnd.oci.image.manifest.v1+json",
        "application/vnd.docker.distribution.manifest.v2+json",
    ]
)

DEFAULT_REGISTRY = "ghcr.io"


def log(message: str) -> None:
    print(f"[oci-extract] {message}", flush=True)


def http_json(url: str, headers: dict[str, str]) -> Any:
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.loads(response.read().decode("utf-8"))


def http_download(url: str, headers: dict[str, str], destination: str) -> None:
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(request, timeout=600) as response, open(
        destination, "wb"
    ) as handle:
        shutil.copyfileobj(response, handle, length=1024 * 1024)


def registry_token(registry: str, repo: str) -> str:
    """匿名 token；有 GHCR_TOKEN 时用 PAT 换一个可读私有包的 token。

    刻意不认 GITHUB_TOKEN：CI 里那个仓库 token 没有拉别家包的权限，
    带上反而会让 ghcr 直接 401（2026-12-05 排查）。
    """
    token_env = os.environ.get("GHCR_TOKEN") or ""
    service = registry
    if registry == "ghcr.io":
        endpoint = "https://ghcr.io/token"
        service = "ghcr.io"
    else:
        endpoint = f"https://{registry}/token"
    url = f"{endpoint}?{urllib.parse.urlencode({'scope': f'repository:{repo}:pull', 'service': service})}"
    headers = {"Accept": "application/json"}
    if token_env:
        # ghcr 的 PAT 换 token 形式：Basic base64(user:token)
        user = os.environ.get("GHCR_USER") or "token"
        raw = base64.b64encode(f"{user}:{token_env}".encode()).decode()
        headers["Authorization"] = f"Basic {raw}"
    with urllib.request.urlopen(
        urllib.request.Request(url, headers=headers), timeout=60
    ) as response:
        payload = json.loads(response.read().decode("utf-8"))
    token = payload.get("token") or payload.get("access_token")
    if not token:
        raise SystemExit("registry returned no token")
    return token


def select_manifest(index: dict[str, Any], arch: str) -> str:
    for entry in index.get("manifests", []):
        platform = entry.get("platform") or {}
        if platform.get("os") == "linux" and platform.get("architecture") == arch:
            return entry["digest"]
    raise SystemExit(f"no linux/{arch} manifest in image index")


def remove_path(path: str) -> None:
    if os.path.isdir(path) and not os.path.islink(path):
        shutil.rmtree(path)
    elif os.path.exists(path) or os.path.islink(path):
        os.remove(path)


def open_layer(tar_path: str):
    """返回 tarfile；zstd 层用系统 zstd 先解成临时文件（Python 3.13 的 tarfile 不认 zstd）。"""
    with open(tar_path, "rb") as probe:
        magic = probe.read(4)
    if magic[:4] == b"\x28\xb5\x2f\xfd":
        plain = f"{tar_path}.tar"
        log(f"zstd layer, decompressing to {os.path.basename(plain)}")
        with open(plain, "wb") as handle:
            subprocess.run(["zstd", "-dc", tar_path], stdout=handle, check=True)
        return tarfile.open(plain, "r:")
    return tarfile.open(tar_path, "r:*")


def apply_layer(tar_path: str, root: str, prefix: str) -> None:
    """
    自己遍历成员而不是用 extractall：官方基础镜像里有绝对符号链接，任何 filter 都
    会拒绝；而我们只要 prefix 下的普通文件，所以只写 regular file + directory，
    其余（符号链接/硬链接/设备/FIFO）一律跳过，并挡掉绝对路径与 .. 穿越。
    """
    root = os.path.realpath(root)
    kept = 0
    with open_layer(tar_path) as archive:
        for member in archive:
            if member.isdev() or member.isfifo() or member.issym() or member.islnk():
                continue
            raw = member.name
            while raw.startswith("./"):
                raw = raw[2:]
            raw = raw.lstrip("/")
            if not raw:
                continue
            if prefix:
                if raw == prefix.rstrip("/"):
                    continue
                if not raw.startswith(prefix):
                    continue
                rel = raw[len(prefix) :].lstrip("/")
            else:
                rel = raw
            if not rel:
                continue
            rel = os.path.normpath(rel)
            if rel == ".." or rel.startswith("../") or rel.startswith("/"):
                continue
            base = os.path.basename(rel)
            parent = os.path.dirname(rel)
            if base == ".wh..wh..opq":
                target = os.path.join(root, parent)
                if os.path.isdir(target):
                    for entry in os.listdir(target):
                        remove_path(os.path.join(target, entry))
                continue
            if base.startswith(".wh."):
                remove_path(os.path.join(root, parent, base[len(".wh.") :]))
                continue
            destination = os.path.join(root, rel)
            if not os.path.realpath(os.path.dirname(destination)).startswith(root):
                continue
            if member.isdir():
                os.makedirs(destination, exist_ok=True)
                os.chmod(destination, 0o755)
            elif member.isfile():
                os.makedirs(os.path.dirname(destination), exist_ok=True)
                source = archive.extractfile(member)
                if source is None:
                    continue
                with open(destination, "wb") as handle:
                    shutil.copyfileobj(source, handle, length=1024 * 1024)
                os.chmod(destination, 0o755 if member.mode & 0o111 else 0o644)
                kept += 1
    log(f"layer applied, {kept} files written")


def verify_digest(path: str, digest: str) -> bool:
    algorithm, _, expected = digest.partition(":")
    if algorithm != "sha256" or len(expected) != 64:
        return False
    hasher = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            hasher.update(chunk)
    return hasher.hexdigest() == expected


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", required=True, help="例如 agegr/pi-web")
    parser.add_argument("--tag", required=True)
    parser.add_argument("--arch", required=True, choices=["amd64", "arm64"])
    parser.add_argument("--registry", default=DEFAULT_REGISTRY)
    parser.add_argument("--prefix", default="app/", help="只解这个前缀（默认 app/）")
    parser.add_argument("--outdir", required=True)
    parser.add_argument(
        "--layer-cache",
        default=None,
        help="layer 缓存目录（默认 <outdir>/../.layer-cache，按 blob sha256 校验后复用）",
    )
    parser.add_argument("--keep-layers", action="store_true", help="解完不删 layer 缓存")
    options = parser.parse_args()

    registry = options.registry.rstrip("/")
    if not registry.startswith("http"):
        registry = f"https://{registry}"

    outdir = os.path.abspath(options.outdir)
    layer_dir = os.path.abspath(
        options.layer_cache or os.path.join(os.path.dirname(outdir), ".layer-cache")
    )
    if os.path.exists(outdir):
        shutil.rmtree(outdir)
    os.makedirs(layer_dir, exist_ok=True)

    log(f"resolving {registry}/{options.repo}:{options.tag} for linux/{options.arch}")
    token = registry_token(urllib.parse.urlparse(registry).netloc, options.repo)
    headers = {"Authorization": f"Bearer {token}", "Accept": ACCEPT_INDEX}
    index = http_json(
        f"{registry}/v2/{options.repo}/manifests/{options.tag}", headers
    )

    if index.get("mediaType") in ACCEPT_MANIFEST.split(", "):
        digest = f"sha256:{index.get('config', {}).get('digest', '')}"
        manifest = index
    else:
        digest = select_manifest(index, options.arch)
        manifest = http_json(
            f"{registry}/v2/{options.repo}/manifests/{digest}",
            {"Authorization": f"Bearer {token}", "Accept": ACCEPT_MANIFEST},
        )

    config_digest = (manifest.get("config") or {}).get("digest")
    if config_digest:
        config_path = os.path.join(layer_dir, "config.json")
        http_download(
            f"{registry}/v2/{options.repo}/blobs/{config_digest}",
            {"Authorization": f"Bearer {token}"},
            config_path,
        )
        shutil.copyfile(config_path, f"{outdir}.config.json")

    layers = manifest.get("layers") or []
    if not layers:
        raise SystemExit("manifest has no layers")
    log(f"manifest {digest} with {len(layers)} layers")

    root = outdir
    os.makedirs(root, exist_ok=True)
    prefix = options.prefix.lstrip("/")
    for position, layer in enumerate(layers, start=1):
        blob = layer["digest"]
        size = layer.get("size", 0)
        target = os.path.join(layer_dir, f"{position:02d}-{blob.split(':')[1][:16]}.tar")
        if os.path.exists(target) and not verify_digest(target, blob):
            log(f"layer {position}/{len(layers)} cache digest mismatch, refetching")
            os.remove(target)
        if not os.path.exists(target):
            log(
                f"layer {position}/{len(layers)} {blob[:19]} ({size / 1048576:.1f} MiB) downloading"
            )
            http_download(
                f"{registry}/v2/{options.repo}/blobs/{blob}",
                {"Authorization": f"Bearer {token}"},
                target,
            )
            if not verify_digest(target, blob):
                raise SystemExit(f"layer digest mismatch after download: {blob}")
        else:
            log(f"layer {position}/{len(layers)} {blob[:19]} (cached)")
        apply_layer(target, root, prefix)

    with open(f"{outdir}.digest", "w", encoding="utf-8") as handle:
        handle.write(
            json.dumps(
                {
                    "registry": registry,
                    "repo": options.repo,
                    "tag": options.tag,
                    "arch": options.arch,
                    "prefix": prefix,
                    "manifest_digest": digest,
                    "config_digest": config_digest,
                },
                indent=2,
            )
            + "\n"
        )
    if not options.keep_layers:
        for name in os.listdir(layer_dir):
            if name.endswith(".tar") or name.endswith(".tar.tar"):
                os.remove(os.path.join(layer_dir, name))
    log(f"extracted {prefix} to {outdir} (digest {digest})")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except urllib.error.HTTPError as error:  # pragma: no cover - network
        print(f"[oci-extract] HTTP {error.code}: {error.reason}", file=sys.stderr)
        sys.exit(1)
    except (KeyError, tarfile.TarError) as error:  # pragma: no cover
        print(f"[oci-extract] failed: {error}", file=sys.stderr)
        sys.exit(1)
