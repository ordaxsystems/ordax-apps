from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any, Callable

try:
    from PIL import Image
except ImportError as exc:
    raise SystemExit("OrdaX Catalog batch worker requires Pillow with WebP support") from exc

MANIFEST_SCHEMA = "ordax.catalog-manifest/1"
CHECKPOINT_SCHEMA = "ordax.catalog-batch-checkpoint/2"
CHECKPOINT_SCHEMA_V1 = "ordax.catalog-batch-checkpoint/1"
MAX_ENTRIES = 10000
MAX_SOURCE_FILES = 100000
MAX_DIMENSION = 100000
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"}
HASH_RE = re.compile(r"^[a-f0-9]{64}$")
JOB_RE = re.compile(r"^[A-Za-z0-9._-]{1,80}$")
ENTRY_KEYS = {
    "id", "studio", "sourceName", "webpName", "sourceBytes", "webpBytes",
    "sourceSha256", "webpSha256", "width", "height", "quality", "status",
}
CHECKPOINT_KEYS_V1 = {
    "schema", "jobId", "missionId", "sourceRoot", "outputRoot", "manifestPath",
    "studio", "quality", "status", "updatedAt", "completed", "duplicates", "errors",
}
CHECKPOINT_KEYS = CHECKPOINT_KEYS_V1 | {"batchIndex", "batchSize", "selectionSha256"}


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def canonical_timestamp(value: Any) -> bool:
    if not isinstance(value, str):
        return False
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return False
    return parsed.tzinfo is not None and parsed.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z") == value


def normalize_image_filename(value: str) -> str:
    basename = str(value).replace("\\", "/").split("/")[-1].strip()
    stem = Path(basename).stem
    stem = "".join(char for char in unicodedata.normalize("NFKD", stem) if not unicodedata.combining(char))
    stem = re.sub(r"[^A-Za-z0-9._-]+", "-", stem)
    stem = re.sub(r"-+", "-", stem).strip(".-")[:100] or "image"
    return stem + ".webp"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def atomic_write_json(path: Path, value: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    with temporary.open("w", encoding="utf-8", newline="\n") as stream:
        json.dump(value, stream, ensure_ascii=False, indent=2, sort_keys=True)
        stream.write("\n")
        stream.flush()
        os.fsync(stream.fileno())
    # Windows scanners/indexers can briefly hold the destination during replace.
    # Retry only transient permission failures; keep the flushed temp for recovery.
    for attempt in range(7):
        try:
            os.replace(temporary, path)
            return
        except PermissionError:
            if attempt == 6:
                raise
            time.sleep(0.05 * (2 ** attempt))


def read_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as stream:
        value = json.load(stream)
    if not isinstance(value, dict):
        raise ValueError(f"Expected a JSON object: {path}")
    return value


def is_within(path: Path, parent: Path) -> bool:
    return path.resolve(strict=False).is_relative_to(parent.resolve(strict=False))


def validate_entry(value: Any, studio: str) -> dict[str, Any]:
    if not isinstance(value, dict) or set(value) != ENTRY_KEYS:
        raise ValueError("Catalog entry fields are invalid")
    if not isinstance(value.get("id"), str) or not re.fullmatch(r"catalog-[a-f0-9]{20}", value["id"]):
        raise ValueError("Catalog entry id is invalid")
    if value.get("studio") != studio:
        raise ValueError("Catalog entry studio does not match manifest")
    if not isinstance(value.get("sourceName"), str) or not value["sourceName"] or len(value["sourceName"]) > 1024:
        raise ValueError("Catalog sourceName is invalid")
    webp_name = value.get("webpName")
    if not isinstance(webp_name, str) or not webp_name or len(webp_name) > 120 or Path(webp_name).name != webp_name or not webp_name.lower().endswith(".webp"):
        raise ValueError("Catalog webpName is invalid")
    for key in ("sourceSha256", "webpSha256"):
        if not isinstance(value.get(key), str) or not HASH_RE.fullmatch(value[key]):
            raise ValueError(f"Catalog {key} is invalid")
    for key in ("sourceBytes", "webpBytes", "width", "height", "quality"):
        number = value.get(key)
        minimum = 50 if key == "quality" else 1
        maximum = 100 if key == "quality" else MAX_DIMENSION if key in ("width", "height") else 2**53 - 1
        if isinstance(number, bool) or not isinstance(number, int) or number < minimum or number > maximum:
            raise ValueError(f"Catalog {key} is invalid")
    if value.get("status") != "converted":
        raise ValueError("Catalog entry status is invalid")
    return dict(value)


def collect_images(source_root: Path) -> tuple[list[Path], list[tuple[str, str]]]:
    files: list[Path] = []
    scan_errors: list[tuple[str, str]] = []
    for path in source_root.rglob("*"):
        try:
            if path.is_symlink():
                if path.suffix.lower() in IMAGE_EXTENSIONS:
                    scan_errors.append((path.relative_to(source_root).as_posix(), "symbolic image links are not allowed"))
                continue
            if not path.is_file() or path.suffix.lower() not in IMAGE_EXTENSIONS:
                continue
            resolved = path.resolve(strict=True)
            if not resolved.is_relative_to(source_root):
                scan_errors.append((path.relative_to(source_root).as_posix(), "source path escapes the selected folder"))
                continue
            relative = path.relative_to(source_root).as_posix()
            if len(relative) > 1024:
                scan_errors.append((relative[:1024], "relative source path exceeds 1024 characters"))
                continue
            files.append(path)
        except OSError as exc:
            scan_errors.append((str(path), f"scan error: {exc}"))
    files.sort(key=lambda item: item.relative_to(source_root).as_posix().casefold())
    if len(files) > MAX_SOURCE_FILES:
        raise ValueError(f"Source exceeds the {MAX_SOURCE_FILES} image safety limit; select a smaller source root")
    return files, scan_errors


def prepare_paths(source: str | Path, output: str | Path, manifest: str | Path | None, checkpoint: str | Path | None) -> tuple[Path, Path, Path, Path]:
    source_input = Path(source).expanduser()
    if source_input.is_symlink():
        raise ValueError("Source root must not be a symbolic link")
    source_root = source_input.resolve(strict=True)
    if not source_root.is_dir():
        raise ValueError("Source root must be a directory")
    output_root = Path(output).expanduser().resolve(strict=False)
    if output_root == source_root or output_root.is_relative_to(source_root):
        raise ValueError("Output folder must be outside the source folder")
    manifest_path = Path(manifest).expanduser().resolve(strict=False) if manifest else output_root / "catalog-manifest.json"
    checkpoint_path = Path(checkpoint).expanduser().resolve(strict=False) if checkpoint else output_root / ".catalog-checkpoint.json"
    if not manifest_path.is_relative_to(output_root) or not checkpoint_path.is_relative_to(output_root):
        raise ValueError("Manifest and checkpoint must be inside the output folder")
    if manifest_path == checkpoint_path:
        raise ValueError("Manifest and checkpoint paths must be different")
    return source_root, output_root, manifest_path, checkpoint_path


def load_checkpoint(
    checkpoint_path: Path,
    resume: bool,
    job_id: str,
    mission_id: str,
    source_root: Path,
    output_root: Path,
    manifest_path: Path,
    studio: str,
    quality: int,
    batch_index: int,
    batch_size: int | None,
    selection_sha256: str,
) -> dict[str, Any]:
    exists = checkpoint_path.exists()
    if exists and not resume:
        raise FileExistsError("Checkpoint already exists; use --resume to continue this job")
    if resume and not exists:
        raise FileNotFoundError("Cannot resume: checkpoint does not exist")
    expected_base = {
        "jobId": job_id,
        "sourceRoot": str(source_root),
        "outputRoot": str(output_root),
        "manifestPath": str(manifest_path),
        "studio": studio,
        "quality": quality,
    }
    if exists:
        checkpoint = read_json(checkpoint_path)
        schema = checkpoint.get("schema")
        if schema == CHECKPOINT_SCHEMA_V1 and set(checkpoint) == CHECKPOINT_KEYS_V1:
            if batch_index != 0 or batch_size is not None:
                raise ValueError("Legacy checkpoint cannot be resumed as a partitioned batch")
            expected = expected_base
        elif schema == CHECKPOINT_SCHEMA and set(checkpoint) == CHECKPOINT_KEYS:
            expected = expected_base | {
                "batchIndex": batch_index,
                "batchSize": batch_size,
                "selectionSha256": selection_sha256,
            }
        else:
            raise ValueError("Checkpoint schema or fields are invalid")
        for key, value in expected.items():
            if checkpoint.get(key) != value:
                raise ValueError(f"Checkpoint mismatch for {key}; refusing unsafe resume")
        if mission_id and checkpoint.get("missionId") and checkpoint["missionId"] != mission_id:
            raise ValueError("Checkpoint missionId mismatch; resume with the original OrdaX mission")
        if not isinstance(checkpoint.get("completed"), dict) or not isinstance(checkpoint.get("duplicates"), dict) or not isinstance(checkpoint.get("errors"), dict):
            raise ValueError("Checkpoint progress maps are invalid")
        return checkpoint
    return {
        "schema": CHECKPOINT_SCHEMA,
        "jobId": job_id,
        "missionId": mission_id,
        "sourceRoot": str(source_root),
        "outputRoot": str(output_root),
        "manifestPath": str(manifest_path),
        "studio": studio,
        "quality": quality,
        "batchIndex": batch_index,
        "batchSize": batch_size,
        "selectionSha256": selection_sha256,
        "status": "running",
        "updatedAt": utc_now(),
        "completed": {},
        "duplicates": {},
        "errors": {},
    }


def process_batch(
    *,
    source: str | Path,
    output: str | Path,
    studio: str,
    job_id: str,
    quality: int = 82,
    manifest: str | Path | None = None,
    checkpoint: str | Path | None = None,
    resume: bool = False,
    mission_id: str | None = None,
    batch_index: int = 0,
    batch_size: int | None = None,
    emit: Callable[[str], None] = print,
) -> dict[str, Any]:
    studio = studio.strip()
    if not studio or len(studio) > 120:
        raise ValueError("Studio must contain 1 to 120 characters")
    if not JOB_RE.fullmatch(job_id):
        raise ValueError("jobId must use 1-80 letters, digits, dot, underscore or hyphen")
    if isinstance(quality, bool) or not isinstance(quality, int) or not 50 <= quality <= 100:
        raise ValueError("Quality must be an integer from 50 to 100")
    if isinstance(batch_index, bool) or not isinstance(batch_index, int) or batch_index < 0:
        raise ValueError("batchIndex must be a non-negative integer")
    if batch_size is not None and (isinstance(batch_size, bool) or not isinstance(batch_size, int) or not 1 <= batch_size <= MAX_ENTRIES):
        raise ValueError(f"batchSize must be an integer from 1 to {MAX_ENTRIES}")
    if batch_size is None and batch_index != 0:
        raise ValueError("batchIndex requires batchSize")
    source_root, output_root, manifest_path, checkpoint_path = prepare_paths(source, output, manifest, checkpoint)
    files, scan_errors = collect_images(source_root)
    if batch_size is None:
        if len(files) > MAX_ENTRIES:
            raise ValueError(f"Source has {len(files)} images; use deterministic batches of at most {MAX_ENTRIES}")
        selected_files = files
    else:
        start = batch_index * batch_size
        selected_files = files[start:start + batch_size]
        if not selected_files:
            raise ValueError("batchIndex is beyond the source selection")
    files = selected_files
    if not files and not scan_errors:
        raise ValueError("No supported images found in the selected source batch")
    selection_names = [path.relative_to(source_root).as_posix() for path in files]
    selection_sha256 = sha256_bytes("\n".join(selection_names).encode("utf-8"))
    output_root.mkdir(parents=True, exist_ok=True)
    active_mission_id = mission_id or os.environ.get("ORDAX_MISSION_ID", "")

    state = load_checkpoint(
        checkpoint_path, resume, job_id, active_mission_id, source_root, output_root,
        manifest_path, studio, quality, batch_index, batch_size, selection_sha256,
    )
    current_names = set(selection_names)
    completed: dict[str, dict[str, Any]] = {}
    seen_hashes: dict[str, str] = {}
    for relative, entry in sorted(state["completed"].items()):
        if relative not in current_names:
            continue
        try:
            checked = validate_entry(entry, studio)
            source_path = source_root / PurePosixPath(relative)
            output_path = output_root / checked["webpName"]
            if not source_path.is_file() or sha256_file(source_path) != checked["sourceSha256"]:
                continue
            if not output_path.is_file() or output_path.stat().st_size != checked["webpBytes"] or sha256_file(output_path) != checked["webpSha256"]:
                continue
            if checked["sourceSha256"] in seen_hashes:
                continue
            completed[relative] = checked
            seen_hashes[checked["sourceSha256"]] = relative
        except (OSError, ValueError, TypeError):
            continue

    state["completed"] = completed
    state["duplicates"] = {}
    state["errors"] = {}
    state["status"] = "running"
    state["updatedAt"] = utc_now()
    atomic_write_json(checkpoint_path, state)

    for relative, message in scan_errors:
        state["errors"][relative] = message
    if scan_errors:
        atomic_write_json(checkpoint_path, state)

    converted = 0
    resumed_count = len(completed)
    total = len(files)
    for index, source_path in enumerate(files, start=1):
        relative = source_path.relative_to(source_root).as_posix()
        if relative in completed:
            emit("ORDAX_CATALOG_PROGRESS " + json.dumps({
                "jobId": job_id, "index": index, "total": total, "source": relative, "status": "resumed",
            }, ensure_ascii=False))
            continue
        temporary_path: Path | None = None
        try:
            source_hash = sha256_file(source_path)
            source_bytes = source_path.stat().st_size
            if source_hash in seen_hashes:
                state["duplicates"][relative] = {"sourceSha256": source_hash, "duplicateOf": seen_hashes[source_hash]}
                state["errors"].pop(relative, None)
                state["updatedAt"] = utc_now()
                atomic_write_json(checkpoint_path, state)
                emit("ORDAX_CATALOG_PROGRESS " + json.dumps({
                    "jobId": job_id, "index": index, "total": total, "source": relative, "status": "duplicate",
                }, ensure_ascii=False))
                continue

            base_name = normalize_image_filename(relative).removesuffix(".webp")
            webp_name = f"{base_name}-{source_hash[:8]}.webp"
            if len(webp_name) > 120:
                webp_name = webp_name[:111].rstrip(".-") + "-" + source_hash[:8] + ".webp"
            output_path = output_root / webp_name
            temporary_path = output_root / ("." + webp_name + ".tmp")
            with Image.open(source_path) as image:
                if getattr(image, "is_animated", False) and getattr(image, "n_frames", 1) > 1:
                    raise ValueError("animated images are not supported; select a static frame")
                image.seek(0)
                image.load()
                width, height = image.size
                if width < 1 or height < 1 or width > MAX_DIMENSION or height > MAX_DIMENSION:
                    raise ValueError("image dimensions exceed the supported range")
                if source_path.suffix.lower() == ".webp":
                    if image.format != "WEBP":
                        raise ValueError(".webp extension does not match the decoded image format")
                    # Preserve Telegram WebP bytes exactly; do not lossy-recompress an existing WebP.
                    shutil.copyfile(source_path, temporary_path)
                else:
                    has_alpha = "A" in image.getbands() or "transparency" in image.info
                    converted_image = image.convert("RGBA" if has_alpha else "RGB")
                    converted_image.save(temporary_path, format="WEBP", quality=quality, method=6, exact=True)
            if sha256_file(source_path) != source_hash:
                raise ValueError("source changed during conversion; retry this file")
            if temporary_path.is_symlink():
                raise ValueError("temporary output path must not be a symbolic link")
            with temporary_path.open("rb+") as stream:
                os.fsync(stream.fileno())
            os.replace(temporary_path, output_path)
            webp_hash = sha256_file(output_path)
            webp_bytes = output_path.stat().st_size
            entry = {
                "id": "catalog-" + source_hash[:20],
                "studio": studio,
                "sourceName": relative,
                "webpName": webp_name,
                "sourceBytes": source_bytes,
                "webpBytes": webp_bytes,
                "sourceSha256": source_hash,
                "webpSha256": webp_hash,
                "width": width,
                "height": height,
                "quality": quality,
                "status": "converted",
            }
            entry = validate_entry(entry, studio)
            completed[relative] = entry
            seen_hashes[source_hash] = relative
            state["completed"] = completed
            state["errors"].pop(relative, None)
            state["updatedAt"] = utc_now()
            atomic_write_json(checkpoint_path, state)
            converted += 1
            emit("ORDAX_CATALOG_PROGRESS " + json.dumps({
                "jobId": job_id, "index": index, "total": total, "source": relative, "status": "converted",
                "webp": webp_name, "sourceSha256": source_hash, "webpSha256": webp_hash,
            }, ensure_ascii=False))
        except Exception as exc:
            state["errors"][relative] = (type(exc).__name__ + ": " + str(exc))[:500]
            state["completed"].pop(relative, None)
            state["updatedAt"] = utc_now()
            atomic_write_json(checkpoint_path, state)
            emit("ORDAX_CATALOG_PROGRESS " + json.dumps({
                "jobId": job_id, "index": index, "total": total, "source": relative, "status": "error",
                "error": state["errors"][relative],
            }, ensure_ascii=False))
        finally:
            if temporary_path is not None and temporary_path.exists():
                try:
                    temporary_path.unlink()
                except OSError:
                    pass

    entries = sorted(completed.values(), key=lambda item: item["sourceName"].casefold())
    source_hashes = [entry["sourceSha256"] for entry in entries]
    if len(source_hashes) != len(set(source_hashes)):
        raise ValueError("Internal duplicate source hash invariant failed")
    manifest_value = {
        "schema": MANIFEST_SCHEMA,
        "createdAt": utc_now(),
        "studio": studio,
        "batchIndex": batch_index,
        "batchSize": batch_size,
        "sourceSelectionSha256": selection_sha256,
        "count": len(entries),
        "entries": entries,
    }
    atomic_write_json(manifest_path, manifest_value)
    verified = verify_manifest(manifest_path, output_root)
    state["completed"] = completed
    state["status"] = "completed" if not state["errors"] else "partial"
    state["updatedAt"] = utc_now()
    state["duplicates"] = dict(state["duplicates"])
    atomic_write_json(checkpoint_path, state)
    summary = {
        "jobId": job_id,
        "status": state["status"],
        "totalFiles": total,
        "converted": converted,
        "resumed": resumed_count,
        "duplicates": len(state["duplicates"]),
        "errors": len(state["errors"]),
        "manifest": str(manifest_path),
        "checkpoint": str(checkpoint_path),
        "manifestCount": verified["count"],
    }
    emit("ORDAX_CATALOG_BATCH_SUMMARY " + json.dumps(summary, ensure_ascii=False))
    emit("ORDAX_CATALOG_BATCH=" + ("PASS" if not state["errors"] else "PARTIAL"))
    return summary


def verify_manifest(manifest_path: str | Path, output_root: str | Path) -> dict[str, Any]:
    manifest_file = Path(manifest_path).expanduser().resolve(strict=True)
    output_dir = Path(output_root).expanduser().resolve(strict=True)
    value = read_json(manifest_file)
    if value.get("schema") != MANIFEST_SCHEMA:
        raise ValueError("Unsupported catalog manifest schema")
    studio = value.get("studio")
    if not isinstance(studio, str) or not studio.strip() or len(studio) > 120:
        raise ValueError("Manifest studio is invalid")
    if not canonical_timestamp(value.get("createdAt")):
        raise ValueError("Manifest createdAt must be canonical ISO UTC")
    entries = value.get("entries")
    if not isinstance(entries, list) or len(entries) > MAX_ENTRIES or value.get("count") != len(entries):
        raise ValueError("Manifest count or entries are invalid")
    ids: set[str] = set()
    source_hashes: set[str] = set()
    for item in entries:
        entry = validate_entry(item, studio)
        if entry["id"] in ids or entry["sourceSha256"] in source_hashes:
            raise ValueError("Manifest contains duplicate catalog identities or source hashes")
        ids.add(entry["id"])
        source_hashes.add(entry["sourceSha256"])
        output_file = output_dir / entry["webpName"]
        if not output_file.is_file() or not output_file.resolve(strict=True).is_relative_to(output_dir):
            raise ValueError(f"Manifest output file is missing or escapes output root: {entry['webpName']}")
        if output_file.stat().st_size != entry["webpBytes"] or sha256_file(output_file) != entry["webpSha256"]:
            raise ValueError(f"Manifest output hash or size mismatch: {entry['webpName']}")
    return value


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="OrdaX Catalog durable local image batch processor")
    subparsers = parser.add_subparsers(dest="command", required=True)
    process = subparsers.add_parser("process", help="convert a local image folder to WebP and write a resumable manifest")
    process.add_argument("--source", required=True)
    process.add_argument("--output", required=True)
    process.add_argument("--studio", required=True)
    process.add_argument("--job-id", required=True)
    process.add_argument("--quality", type=int, default=82)
    process.add_argument("--manifest")
    process.add_argument("--checkpoint")
    process.add_argument("--resume", action="store_true")
    process.add_argument("--batch-index", type=int, default=0)
    process.add_argument("--batch-size", type=int)
    verify = subparsers.add_parser("verify", help="verify manifest metadata and all WebP output hashes")
    verify.add_argument("--manifest", required=True)
    verify.add_argument("--output", required=True)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        if args.command == "process":
            result = process_batch(
                source=args.source,
                output=args.output,
                studio=args.studio,
                job_id=args.job_id,
                quality=args.quality,
                manifest=args.manifest,
                checkpoint=args.checkpoint,
                resume=args.resume,
                batch_index=args.batch_index,
                batch_size=args.batch_size,
            )
            return 0 if result["errors"] == 0 else 2
        verified = verify_manifest(args.manifest, args.output)
        print("ORDAX_CATALOG_VERIFY=PASS")
        print("MANIFEST_COUNT=" + str(verified["count"]))
        print("MANIFEST_STUDIO=" + verified["studio"])
        return 0
    except Exception as exc:
        print("ORDAX_CATALOG_BATCH=FAIL " + type(exc).__name__ + ": " + str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
