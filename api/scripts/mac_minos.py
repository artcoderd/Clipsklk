"""Clipeo para PC y Mac: fail the Mac build if any library needs a macOS newer than the target.

    python scripts/mac_minos.py 12.0 desktop/build/local/engine desktop/build/local/ffmpeg

Reads the minimum macOS each Mach-O file (program or library) declares with `otool -l`.
"""
import re
import subprocess
import sys
from pathlib import Path

MAGIC = {b"\xcf\xfa\xed\xfe", b"\xce\xfa\xed\xfe", b"\xca\xfe\xba\xbe", b"\xbe\xba\xfe\xca"}


def minos(path: Path) -> list[tuple[int, ...]]:
    """The minimum macOS of each architecture in the file (LC_BUILD_VERSION / LC_VERSION_MIN_MACOSX)."""
    out = subprocess.run(["otool", "-l", str(path)], capture_output=True, text=True).stdout.splitlines()
    found, cmd = [], ""
    for line in out:
        line = line.strip()
        if line.startswith("cmd "):
            cmd = line.split()[1]
        elif (cmd == "LC_BUILD_VERSION" and line.startswith("minos ")) or \
                (cmd == "LC_VERSION_MIN_MACOSX" and line.startswith("version ")):
            m = re.match(r"\w+ (\d+)\.(\d+)", line)
            if m:
                found.append((int(m[1]), int(m[2])))
    return found


def main() -> int:
    target = tuple(int(x) for x in sys.argv[1].split("."))
    bad, n = [], 0
    for root in sys.argv[2:]:
        for f in Path(root).rglob("*"):
            if not f.is_file() or f.is_symlink():
                continue
            with f.open("rb") as h:
                if h.read(4) not in MAGIC:
                    continue
            n += 1
            for v in minos(f):
                if v > target:
                    bad.append(f"{f} needs macOS {v[0]}.{v[1]}")
                    break
    print(f"{n} Mach-O files checked")
    for b in bad:
        print(b)
    if bad:
        print(f"These won't open on macOS {sys.argv[1]}: pin older versions in api/requirements-desktop.txt")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
