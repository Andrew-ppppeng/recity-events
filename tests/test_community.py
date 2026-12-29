import sys
import unittest
import tempfile
from pathlib import Path
from collections import defaultdict
from unittest.mock import patch

sys.path.insert(0, "scripts")
import community as c


class Social(unittest.TestCase):
    def test_links(self):
        for url in (
            "javascript:alert(0)",
            "https://fake-douyin.com/a",
            "https://mp.weixin.qq.com.example.org/",
            "https://douyin.com@xhslink.com/",
        ):
            self.assertIsNone(c.platform(url))
        lead, event = c.extract(
            dict(url="http://xhslink.com/a/xyz", text="大理州博物馆 2027年1月2日")
        )
        self.assertIsNone(event)
        self.assertEqual(lead["places"], [("dl", "大理州博物馆")])
        self.assertEqual(lead["dates"], ["2027年1月2日"])
        self.assertEqual(lead["source"], "小红书")

    def test_feeds(self):
        with tempfile.TemporaryDirectory() as d:
            for name, content in [
                (
                    "a.xml",
                    "<rss><channel><item><link>https://mp.weixin.qq.com/s/abc</link><description>梅兰芳大剧院</description></item></channel></rss>",
                ),
                (
                    "b.xml",
                    '<feed xmlns="http://www.w3.org/2005/Atom"><entry><link href="https://www.douyin.com/video/123"/><summary>梅兰芳大剧院</summary></entry></feed>',
                ),
                (
                    "c.html",
                    '<a href="https://www.xiaohongshu.com/explore/abc">梅兰芳大剧院</a>',
                ),
            ]:
                p = Path(d) / name
                p.write_text(content, encoding="utf8")
                (row,) = c.inbox(p)
                lead, event = c.extract(row)
                self.assertIsNone(event)
                self.assertEqual(lead["places"], [("bj", "梅兰芳大剧院")])

    def test_merge(self):
        row = next(c.inbox(c.sources / "reviewed.jsonl"))
        _, e = c.extract(row)
        items = []
        c.merge(items, e)
        c.merge(items, e)
        self.assertEqual(len(items), 1)
        with self.assertRaises(ValueError):
            c.extract(dict(row, end="2000-01-01"))
        with self.assertRaises(KeyError):
            c.extract(dict(row, venue="未识别场地"))
        new = dict(
            e,
            id="sample",
            url="https://mp.weixin.qq.com/s/a",
            source="微信公众号",
            start="2027-02-27",
            end="2027-02-27",
        )
        c.merge(items, new)
        self.assertEqual(len(items), 1)
        self.assertEqual(len(e["refs"]), 3)
        c.merge(items, dict(new, id="other", start="2028-02-27", end="2028-02-27"))
        self.assertEqual(len(items), 2)

    def test_calendar_week(self):
        row = next(c.inbox(c.sources / "reviewed.jsonl"))
        _, first = c.extract(row)
        first.update(id="calendar-fixture", end="2027-01-17")
        second = dict(
            first,
            id="week-fixture",
            start="2027-01-20",
            end="2027-01-20",
            slots={"2027-01-20": ["12:00"]},
        )
        items = [first]
        c.merge(items, second, "2027-01-18")
        self.assertEqual(len(items), 1)
        self.assertEqual(first["rangeUntil"], "2027-01-17")
        self.assertNotIn("2027-01-19", first["slots"])

    def test_reviewed_ids(self):
        rows = list(c.inbox(c.sources / "reviewed.jsonl"))
        ids = [c.extract(row)[1]["id"] for row in rows]
        self.assertEqual(len(ids), len(set(ids)))
        stable = dict(rows[0], id="social-0123456789abcdef")
        self.assertEqual(c.extract(stable)[1]["id"], stable["id"])
        with self.assertRaises(ValueError):
            c.extract(dict(stable, id="not-an-event"))

    def test_match(self):
        post = ["123", "剧院", "新年", "2027-01-01", "19:30"]
        row = dict(
            title="新年演出",
            venue="剧院",
            url="https://example.com",
            start="2027-01-01",
            end="2027-01-01",
            slots={"2027-01-01": ["19:30 · 剧院"]},
        )
        with patch.object(c, "load", return_value=[post]):
            stats = defaultdict(int)
            c.attach([row, dict(row)], stats)
            self.assertNotIn("refs", row)
            c.attach([row], stats)
            self.assertEqual(stats["douyin_matched"], 1)
            self.assertTrue(row["refs"][0]["url"].endswith("/123"))


if __name__ == "__main__":
    unittest.main()
