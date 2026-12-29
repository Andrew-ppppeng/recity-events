from pathlib import Path
import json, sys, unittest

sys.path.insert(0, "scripts")
from approve import approved_row
from community import recurrence, extract


class Publishing(unittest.TestCase):
    def test_repeat(self):
        slots = recurrence("2026-12-25", "2027-01-14", [0], "09:00", ["2027-01-03"])
        self.assertEqual(list(slots), ["2026-12-27", "2027-01-10"])
        for d, h in [([7], "10:00"), ([2], "24:00"), ([], "13:00")]:
            with self.assertRaises(ValueError):
                recurrence("2026-12-25", "2027-01-14", d, h)

    def test_approval(self):
        payload = dict(
            title="测试",
            city="dl",
            venue="大理州图书馆",
            url="https://example.org/1",
            kind="展览",
            contact="private",
            weekdays=[2],
            time="19:00",
            start="2026-12-27",
            end="2027-01-14",
        )
        data = dict(
            type="event",
            status="approved",
            payload=json.dumps(payload),
            contact="private",
        )
        row = approved_row(data)
        self.assertNotIn("private", str(row))
        e = extract(row)[1]
        self.assertEqual(e["start"], "2026-12-29")
        self.assertEqual(e["end"], "2027-01-12")
        with self.assertRaises(ValueError):
            approved_row(dict(data, status="pending"))
        with self.assertRaises(ValueError):
            approved_row(dict(data, type="claim"))
