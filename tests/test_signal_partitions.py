import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from signal_mine import partitions as p
from signal_mine.io import append_jsonl, read_json, write_json


class PartitionTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        limits = patch.multiple(p, BLOCK=256, LIMIT=512)
        limits.start()
        self.addCleanup(limits.stop)

    def test_resume_and_append_without_touching_history(self):
        state = self.root / "state/registry_entities.json"
        value = {"test": "é" * 800}
        write_json(state, value)
        today = self.root / "events/2026-12-25.jsonl"
        append_jsonl(today, [value])
        original = today.read_bytes()
        p.finish(self.root)
        self.assertFalse(state.exists())
        p.prepare(self.root, "2026-12-25")
        self.assertEqual(read_json(state, {}), value)
        append_jsonl(today, [{}])
        p.finish(self.root)
        p.prepare(self.root, "2026-12-26")
        self.assertFalse(today.exists())
        p.restore(today)
        self.assertEqual(today.read_bytes(), original + b"{}\n")

    def test_replacement_and_shrink(self):
        target = self.root / "latest.json"
        for size in (4000, 900, 2):
            target.write_bytes(os.urandom(size))
            expected = target.read_bytes()
            p.finish(self.root)
            self.assertEqual(p.parts(target).exists(), size > p.LIMIT)
            self.assertTrue(all(x.stat().st_size <= p.LIMIT
                                for x in self.root.rglob("*") if x.is_file()))
        self.assertEqual(target.read_bytes(), expected)

    def test_missing_part_stops_restore(self):
        target = self.root / "latest.json"
        target.write_bytes(os.urandom(900))
        p.finish(self.root)
        (p.parts(target) / "000001.gz").unlink()
        with self.assertRaises(FileNotFoundError):
            p.restore(target)
        self.assertFalse(target.exists())
        self.assertTrue(p.parts(target).exists())
