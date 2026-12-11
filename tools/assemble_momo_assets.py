#!/usr/bin/env python3
"""Reassemble and verify the Momo donor VRMs without network access."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import struct
import tempfile


def git_hash(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\0" + data).hexdigest()


def assemble(model, root):
    chunks = []
    for part in model["parts"]:
        path = root / part["path"]
        data = path.read_bytes()
        if len(data) != part["size"] or git_hash(data) != part["sha"]:
            raise ValueError(f"Chunk mismatch: {path}")
        chunks.append(data)
    data = b"".join(chunks)
    if len(data) != model["size"] or git_hash(data) != model["sha"]:
        raise ValueError(f'Original file mismatch: {model["file"]}')
    if len(data) < 12:
        raise ValueError("Truncated GLB header")
    magic, version, length = struct.unpack_from("<4sII", data)
    if (magic, version, length) != (b"glTF", 2, len(data)):
        raise ValueError(f'Invalid GLB header: {model["file"]}')
    return data


def main():
    root = Path(__file__).resolve().parents[1] / "assets" / "momo"
    manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
    if manifest["schema_version"] != 1:
        raise ValueError("Unsupported manifest version")
    models = manifest["models"]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", action="append", choices=[m["id"] for m in models],
                        help="Select a donor; repeat to select several (default: all).")
    parser.add_argument("--output", type=Path, default=root / "assembled")
    parser.add_argument("--verify-only", action="store_true", help="Check all selected bytes without writing VRM files.")
    args = parser.parse_args()
    for model in models:
        if args.model and model["id"] not in args.model:
            continue
        data = assemble(model, root)
        if not args.verify_only:
            args.output.mkdir(parents=True, exist_ok=True)
            dest = args.output / model["file"]
            fd, tmp = tempfile.mkstemp(dir=args.output, prefix=dest.name + ".", suffix=".tmp")
            try:
                with os.fdopen(fd, "wb") as f:
                    f.write(data)
                os.replace(tmp, dest)
            finally:
                if os.path.exists(tmp):
                    os.unlink(tmp)
            print(f"OK {dest} ({len(data):,} bytes)")
        else:
            print(f'OK {model["id"]} ({len(data):,} bytes)')


if __name__ == "__main__":
    main()
