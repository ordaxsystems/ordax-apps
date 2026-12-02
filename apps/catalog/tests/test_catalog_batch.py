import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from PIL import Image

from scripts.catalog_batch import (
    CHECKPOINT_SCHEMA,
    MANIFEST_SCHEMA,
    normalize_image_filename,
    process_batch,
    read_json,
    verify_manifest,
)


class CatalogBatchTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="ordax-catalog-test-")
        self.root = Path(self.temp.name)
        self.source = self.root / "source"
        self.output = self.root / "output"
        self.source.mkdir()
        self.messages = []

    def tearDown(self):
        self.temp.cleanup()

    def create_image(self, path, color, fmt="PNG"):
        path.parent.mkdir(parents=True, exist_ok=True)
        Image.new("RGBA" if fmt == "PNG" else "RGB", (5, 4), color).save(path, format=fmt)
        return path

    def run_batch(self, *, job_id="catalog-test-001", resume=False, quality=82):
        return process_batch(
            source=self.source,
            output=self.output,
            studio="Studio Test",
            job_id=job_id,
            quality=quality,
            resume=resume,
            mission_id="ordax-catalog-batch-test",
            emit=self.messages.append,
        )

    def test_converts_webp_deduplicates_and_verifies_manifest(self):
        first = self.create_image(self.source / "a.png", (230, 40, 80, 255))
        duplicate = self.source / "copy.png"
        shutil.copyfile(first, duplicate)
        self.create_image(self.source / "nested" / "b.jpg", (30, 120, 200), fmt="JPEG")

        result = self.run_batch()
        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["converted"], 2)
        self.assertEqual(result["duplicates"], 1)
        self.assertEqual(result["errors"], 0)

        manifest = verify_manifest(result["manifest"], self.output)
        self.assertEqual(manifest["schema"], MANIFEST_SCHEMA)
        self.assertEqual(manifest["count"], 2)
        self.assertEqual(len({item["sourceSha256"] for item in manifest["entries"]}), 2)
        for entry in manifest["entries"]:
            output_file = self.output / entry["webpName"]
            with Image.open(output_file) as image:
                self.assertEqual(image.format, "WEBP")
                self.assertEqual(image.size, (5, 4))
        checkpoint = read_json(Path(result["checkpoint"]))
        self.assertEqual(checkpoint["schema"], CHECKPOINT_SCHEMA)
        self.assertEqual(checkpoint["status"], "completed")
        self.assertIn("copy.png", checkpoint["duplicates"])

    def test_resume_rebuilds_missing_output_and_reuses_valid_output(self):
        self.create_image(self.source / "a.png", (230, 40, 80, 255))
        self.create_image(self.source / "b.png", (30, 120, 200, 255))
        first = self.run_batch()
        manifest = verify_manifest(first["manifest"], self.output)
        missing_entry = manifest["entries"][0]
        missing_path = self.output / missing_entry["webpName"]
        missing_path.unlink()

        resumed = self.run_batch(resume=True)
        self.assertEqual(resumed["status"], "completed")
        self.assertEqual(resumed["converted"], 1)
        self.assertEqual(resumed["resumed"], 1)
        self.assertTrue(missing_path.is_file())
        verify_manifest(resumed["manifest"], self.output)

    def test_resume_rejects_job_or_quality_mismatch(self):
        self.create_image(self.source / "a.png", (230, 40, 80, 255))
        self.run_batch()
        with self.assertRaisesRegex(ValueError, "jobId"):
            self.run_batch(job_id="different-job", resume=True)
        with self.assertRaisesRegex(ValueError, "quality"):
            self.run_batch(resume=True, quality=90)

    def test_partial_failure_can_be_recovered(self):
        (self.source / "broken.png").write_bytes(b"not an image")
        self.create_image(self.source / "good.png", (20, 180, 80, 255))
        first = self.run_batch()
        self.assertEqual(first["status"], "partial")
        self.assertEqual(first["errors"], 1)
        self.assertEqual(first["manifestCount"], 1)

        self.create_image(self.source / "broken.png", (180, 80, 20, 255))
        resumed = self.run_batch(resume=True)
        self.assertEqual(resumed["status"], "completed")
        self.assertEqual(resumed["errors"], 0)
        self.assertEqual(resumed["manifestCount"], 2)

    def test_output_inside_source_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "outside the source"):
            process_batch(
                source=self.source,
                output=self.source / "output",
                studio="Studio Test",
                job_id="catalog-test-002",
                emit=self.messages.append,
            )

    def test_manifest_detects_output_tampering(self):
        self.create_image(self.source / "a.png", (230, 40, 80, 255))
        result = self.run_batch()
        manifest = verify_manifest(result["manifest"], self.output)
        output_file = self.output / manifest["entries"][0]["webpName"]
        output_file.write_bytes(output_file.read_bytes() + b"tamper")
        with self.assertRaisesRegex(ValueError, "hash or size mismatch"):
            verify_manifest(result["manifest"], self.output)

    def test_filename_normalization_is_portable(self):
        self.assertEqual(normalize_image_filename("C:\\input\\Árvore 01.JPG"), "Arvore-01.webp")
        self.assertEqual(normalize_image_filename("..\\bad:name?.png"), "bad-name.webp")
        self.assertEqual(normalize_image_filename(""), "image.webp")


if __name__ == "__main__":
    unittest.main()
