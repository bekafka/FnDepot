#!/usr/bin/env python3
"""FnDepot 工具自测（semver / verify / add-app）。

本地：python3 -m unittest discover -s tests -q
"""

from __future__ import annotations

import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import semver  # noqa: E402


class SemverTests(unittest.TestCase):
    def test_numeric_segments_compare_numerically(self) -> None:
        self.assertTrue(semver.is_newer("0.10.0", "0.9.9"))
        self.assertFalse(semver.is_newer("0.9.9", "0.10.0"))

    def test_prerelease_is_older_than_stable(self) -> None:
        self.assertTrue(semver.is_newer("2.0.0", "2.0.0-beta.52"))
        self.assertFalse(semver.is_newer("2.0.0-beta.52", "2.0.0"))

    def test_prerelease_segments_compare_numerically(self) -> None:
        self.assertTrue(semver.is_newer("2.0.0-beta.10", "2.0.0-beta.9"))

    def test_packaging_revision_is_newer_than_stable(self) -> None:
        self.assertTrue(semver.is_newer("1.2.3-2", "1.2.3"))
        self.assertTrue(semver.is_newer("12.16.1-2", "12.16.1"))
        self.assertFalse(semver.is_newer("1.2.3", "1.2.3-2"))
        self.assertTrue(semver.is_newer("1.2.3-3", "1.2.3-2"))

    def test_equal_versions_are_not_newer(self) -> None:
        self.assertFalse(semver.is_newer("1.2.3", "1.2.3"))
        self.assertFalse(semver.is_newer("1.2.3-2", "1.2.3-2"))

    def test_max_version_ignores_string_order(self) -> None:
        self.assertEqual(
            "2.0.0",
            semver.max_version(["1.9.9", "2.0.0-beta.52", "2.0.0", "1.10.0"]),
        )
        self.assertEqual("1.2.3-2", semver.max_version(["1.2.3", "1.2.3-2"]))

    def test_cli_gt(self) -> None:
        script = os.path.join(ROOT, "tools", "semver.py")
        greater = subprocess.run([sys.executable, script, "gt", "0.10.0", "0.9.9"])
        self.assertEqual(0, greater.returncode)
        not_greater = subprocess.run([sys.executable, script, "gt", "0.9.9", "0.10.0"])
        self.assertEqual(1, not_greater.returncode)


class VerifyTests(unittest.TestCase):
    def test_verify_offline_passes_on_repo(self) -> None:
        process = subprocess.run(
            [sys.executable, os.path.join(ROOT, "tools", "verify.py"), "--no-net"],
            capture_output=True,
            text=True,
        )
        self.assertEqual(0, process.returncode, process.stdout + process.stderr)


class AddAppTests(unittest.TestCase):
    BASE = [
        "--key", "TestApp",
        "--display-name", "Test App",
        "--desc", "测试用，仅 dry-run 预览",
        "--platform", "x86", "arm",
        "--repo", "bekafka/FnDepot",
        "--source-author", "agalwood",
        "--source-author-url", "https://github.com/agalwood/Motrix",
        "--icon", "assets/icons/fnapp.png",
    ]

    def run_add_app(self, *extra: str) -> subprocess.CompletedProcess:
        return subprocess.run(
            [sys.executable, os.path.join(ROOT, "tools", "add-app.py"), *extra],
            capture_output=True,
            text=True,
        )

    def test_dry_run_preview_succeeds(self) -> None:
        process = self.run_add_app(*self.BASE, "--categories", "系统工具")
        self.assertEqual(0, process.returncode, process.stdout + process.stderr)
        self.assertIn("将要写入", process.stdout)
        self.assertIn("dry-run", process.stdout)

    def test_unknown_category_is_rejected(self) -> None:
        process = self.run_add_app(*self.BASE, "--categories", "不存在的分类")
        self.assertNotEqual(0, process.returncode)
        self.assertIn("不在固定分类表内", process.stdout + process.stderr)

    def test_source_author_must_match_url_owner(self) -> None:
        args = list(self.BASE)
        args[args.index("agalwood")] = "someone-else"
        process = self.run_add_app(*args, "--categories", "系统工具")
        self.assertNotEqual(0, process.returncode)
        self.assertIn("不一致", process.stdout + process.stderr)


if __name__ == "__main__":
    unittest.main()
