"""Copy the self-contained site to a fresh static build directory."""

from pathlib import Path
from shutil import copytree, rmtree
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parent.parent
source = root / "site"
output = root / "dist"

with TemporaryDirectory(prefix=".motions-build-", dir=root) as temporary:
    build = Path(temporary) / "site"
    copytree(source, build)
    if output.exists():
        rmtree(output)
    build.rename(output)

print(f"Static build: {output}")
