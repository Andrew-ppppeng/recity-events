import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  type Feed,
  groups,
  sources,
  chinaDay,
  kinds,
  matchesDay,
  point,
} from "../src/events/data";
const feed: Feed = JSON.parse(readFileSync("public/events/list.json", "utf8"));
const item = (id: string) => feed.items.find((e) => e.id === id)!;
test("Both cities have dated, sourced activities within the map", () => {
  assert.equal(new Set(feed.items.map((e) => e.id)).size, feed.items.length);
  for (const city of ["bj", "dl"])
    assert.ok(feed.items.some((e) => e.city === city));
  for (const e of feed.items) {
    assert.ok(
      e.start <= e.end &&
        Number.isFinite(Date.parse(e.start)) &&
        Number.isFinite(Date.parse(e.end)),
    );
    assert.ok(
      kinds.includes(e.kind) &&
        e.title &&
        e.venue &&
        e.source &&
        new URL(e.url).protocol === "https:",
    );
    assert.ok(
      point(e).every((n, i) =>
        e.city === "dl"
          ? Math.abs(n + (i ? 9000 : 2000)) < 25000
          : Math.abs(n) < 15000,
      ),
      e.title,
    );
  }
});
test("Beijing midnight, including New Year", () => {
  assert.equal(chinaDay(Date.parse("2026-12-31T15:59:59Z")), "2026-12-31");
  assert.equal(chinaDay(Date.parse("2026-12-31T16:00:00Z")), "2027-01-01");
});
test("Dates overlap an event inclusively and respect weekly closures", () => {
  assert.ok(matchesDay(item("ny"), "2026-12-25", "近七天", ""));
  assert.ok(matchesDay(item("ny"), "2026-12-31", "明天", ""));
  assert.ok(matchesDay(item("ny"), "2027-01-01", "今天", ""));
  assert.ok(!matchesDay(item("ny"), "2027-01-02", "全部日期", ""));
  assert.ok(!matchesDay(item("dali70"), "2026-12-28", "今天", ""));
  assert.ok(matchesDay(item("dali70"), "2026-12-28", "明天", ""));
  assert.ok(matchesDay(item("ny"), "2027-01-02", "选择日期", "2026-12-31"));
});
test("Sunday does not include Saturday or the next weekend", () => {
  const e = { ...item("lion"), end: "2026-12-26" };
  assert.ok(matchesDay(e, "2026-12-25", "本周末", ""));
  assert.ok(!matchesDay(e, "2026-12-27", "本周末", ""));
  assert.ok(!matchesDay(item("ny"), "2026-12-27", "本周末", ""));
});

test("Daily slots skip gaps, keep dated listings outside the published week", () => {
  const e = {
    ...item("ny"),
    start: "2026-12-26",
    end: "2027-01-01",
    rangeUntil: "2026-12-27",
    slots: { "2026-12-30": ["19:30"], "2027-01-01": ["10:00"] },
  };
  assert.ok(matchesDay(e, "2026-12-26", "今天", ""));
  assert.ok(!matchesDay(e, "2026-12-28", "今天", ""));
  assert.ok(!matchesDay(e, "2026-12-31", "今天", ""));
  assert.ok(matchesDay(e, "2026-12-31", "明天", ""));
  assert.ok(matchesDay(e, "2026-12-28", "近七天", ""));
});
test("Sources and map groups keep one item per id", () => {
  const event = {
    ...item("ny"),
    source: "文旅北京微信公众号 · 首都之窗转载",
    refs: [
      { source: "抖音", url: "https://douyin.com/1" },
      { source: "抖音", url: "https://douyin.com/2" },
    ],
  };
  assert.deepEqual(sources(event), ["微信公众号", "抖音"]);
  for (const grid of [0, 800, 3200]) {
    const items = feed.items.filter((e) => e.city === "bj");
    const pins = groups(items, grid);
    assert.equal(pins.flat().length, items.length);
    assert.equal(new Set(pins.flat()).size, items.length);
  }
  for (const e of feed.items) {
    const links = [e, ...(e.refs ?? [])].map((ref) => ref.url);
    assert.ok(links.every((url) => new URL(url).protocol === "https:"));
    assert.equal(links.length, new Set(links).size);
    for (const [day, slots] of Object.entries(e.slots ?? {}))
      assert.ok(slots.length && day >= e.start && day <= e.end, e.title);
  }
});
import { posterFields } from "../src/events/posterFields";
test("poster parsing keeps dates, time, price and longest venue match", () => {
  const data = posterFields(
    "新 年 音乐 会\n12月31日至1月2日 19：30\n大 理 州 图 书 馆\n68元起",
    ["图书馆", "大理州图书馆"],
    "2026-12-27",
  );
  assert.deepEqual(data, {
    title: "新年音乐会",
    start: "2026-12-31",
    end: "2027-01-02",
    time: "19:30",
    venue: "大理州图书馆",
    kind: "演出",
    price: "68元起",
    url: "",
  });
  assert.equal(posterFields("2027/2/30", []).start, "");
});

test("the published date range can extend beyond the weekly timetable", () => {
  const e = {
    ...item("ny"),
    start: "2026-12-27",
    end: "2027-01-24",
    rangeUntil: "2026-12-27",
    rangeFrom: "2027-01-04",
    slots: { "2026-12-31": ["19:00"] },
  };
  assert.ok(!matchesDay(e, "2027-01-02", "今天", ""));
  assert.ok(matchesDay(e, "2027-01-05", "今天", ""));
  assert.ok(!matchesDay(e, "2027-01-25", "今天", ""));
});

test("Main road labels cover both cities, including the northern Dali corridor", () => {
  for (const [city, names] of [
    ["bj", ["北三环", "北五环"]],
    ["dl", ["大丽线", "大凤路", "环海西路"]],
  ] as const) {
    const rows: [number, number, number, number, number, string][] = JSON.parse(
      readFileSync("public/events/" + city + "-roads.json", "utf8"),
    );
    for (const name of names)
      assert.ok(
        rows.some((r) => r[5] === name && (city === "bj" || r[3] < -18000)),
        name,
      );
    assert.ok(
      rows.every(
        (r) =>
          r.length === 6 && r.slice(0, 5).every(Number.isFinite) && r[5].trim(),
      ),
    );
  }
});
