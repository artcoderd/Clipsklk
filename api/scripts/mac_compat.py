"""Clipeo para PC y Mac: make the engine's libraries run on older Macs.

GitHub builds the Mac app on macOS 15, so pip picks wheels made for macOS 14/15 when a
package offers them (numpy, OpenCV...). Those can fail on a customer's macOS 13/14 (a
library built for a newer macOS asks the system for things it doesn't have). This
replaces every installed wheel tagged for a macOS newer than TARGET with the same version
built for TARGET, and stops the build if a package has none.

    python scripts/mac_compat.py [13.0]
"""
import platform
import re
import subprocess
import sys
import tempfile
from importlib import metadata
from pathlib import Path

TARGET = tuple(int(x) for x in (sys.argv[1] if len(sys.argv) > 1 else "13.0").split("."))
ARCH = "arm64" if platform.machine() == "arm64" else "x86_64"
PY = f"{sys.version_info.major}{sys.version_info.minor}"
TAG = re.compile(r"macosx_(\d+)_(\d+)_")


def newest_mac(dist: metadata.Distribution) -> tuple[int, int] | None:
    """The macOS version the installed wheel was made for (None: pure Python / not a wheel)."""
    text = dist.read_text("WHEEL") or ""
    found = [tuple(map(int, m.groups())) for line in text.splitlines() if line.startswith("Tag:")
             for m in [TAG.search(line)] if m]
    return min(found) if found else None


def main() -> int:
    if sys.platform != "darwin":
        print("not a Mac: nothing to do")
        return 0
    todo = []
    for dist in metadata.distributions():
        v = newest_mac(dist)
        if v and v > TARGET:
            todo.append((dist.metadata["Name"], dist.version, v))
    if not todo:
        print(f"every library runs on macOS {'.'.join(map(str, TARGET))}+")
        return 0
    failed = []
    platforms = [f"macosx_{TARGET[0]}_{TARGET[1]}_{ARCH}"] + [f"macosx_{m}_0_{ARCH}" for m in range(11, TARGET[0])] + \
                [f"macosx_10_{n}_{ARCH}" for n in range(16, 8, -1)] + [f"macosx_{TARGET[0]}_{TARGET[1]}_universal2", "macosx_10_9_universal2"]
    with tempfile.TemporaryDirectory() as tmp:
        for name, version, v in todo:
            print(f"{name} {version}: wheel made for macOS {v[0]}.{v[1]} -> looking for macOS {TARGET[0]}.{TARGET[1]}")
            cmd = [sys.executable, "-m", "pip", "download", "--no-deps", "--only-binary=:all:", "--python-version", PY,
                   "--implementation", "cp", "-d", tmp, f"{name}=={version}"]
            for p in platforms:
                cmd += ["--platform", p]
            r = subprocess.run(cmd, capture_output=True, text=True)
            norm = name.lower().replace("-", "_")
            wheels = [w for w in Path(tmp).glob("*.whl") if w.name.lower().startswith(norm + "-")]
            if r.returncode or not wheels:
                failed.append(f"{name}=={version}")
                print(r.stdout[-400:], r.stderr[-400:])
                continue
            subprocess.run([sys.executable, "-m", "pip", "install", "--no-deps", "--force-reinstall", str(wheels[0])], check=True)
            print(f"   installed {wheels[0].name}")
    if failed:
        print(f"No build for macOS {TARGET[0]}.{TARGET[1]} of: {', '.join(failed)} (pin an older version in requirements-desktop.txt)")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
