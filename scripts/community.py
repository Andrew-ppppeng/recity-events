"""Public social leads and corroborating event listings, no account or API key required."""

from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta, datetime
import argparse, json, re, subprocess, time, unicodedata
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, urljoin
from bs4 import BeautifulSoup
from events import events, curated, markets, douban, today, dest

sources = Path("scripts/sources")
cache = Path(".cache/community")
week_url = "https://whlyj.beijing.gov.cn/ggfw/wh/202009/t20200904_1997492.html"
dali = "https://dalitrip.com"
library = "https://www.dlzrm.cn/daliwenl/2026/1222/93354.html"
xhs_pages = {
    "bj": "286dff38e39b4daf8c6647516f64e512",
    "dl": "a846d7fa85df40d3bcd9c7e8703a080b",
}


def load(name):
    return json.loads((sources / name).read_text(encoding="utf8"))


venues = load("venues.json")
same_show = load("same-show.json")


def write(path, obj):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(
        json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )
    tmp.replace(path)


def code(s):
    return sha256(s.encode()).hexdigest()[:16]


def base_venue(name, city="bj"):
    return next(
        (v for v in sorted(venues[city], key=len, reverse=True) if name.startswith(v)),
        None,
    )


def create(
    city, key, title, kind, venue, point, start, end, price, desc, source, url, **extra
):
    if (
        date.fromisoformat(start) > date.fromisoformat(end)
        or not title.strip()
        or not venue.strip()
    ):
        raise ValueError("invalid event")
    return dict(
        city=city,
        id=key,
        title=title,
        kind=kind,
        venue=venue,
        lng=point[0],
        lat=point[1],
        start=start,
        end=end,
        price=price,
        desc=desc,
        source=source,
        url=url,
        **extra,
    )


def evidence(e, source, url):
    if url != e["url"] and all(ref["url"] != url for ref in e.get("refs", [])):
        e.setdefault("refs", []).append(dict(source=source, url=url))


class Reader:
    def __init__(self, reuse):
        self.reuse = reuse
        self.errors = []
        cache.mkdir(exist_ok=True, parents=True)

    def get(self, key, url):
        path = cache / (key + ".html")
        if not self.reuse or not path.exists():
            try:
                raw = subprocess.check_output(
                    ["curl", "-fsSL", "--max-time", "15", "--compressed", url],
                    stderr=subprocess.PIPE,
                )
                if not raw:
                    raise ValueError("empty")
                doc = BeautifulSoup(raw, "html.parser", from_encoding="utf8")
                if not doc.get_text(strip=True) or re.search(
                    "环境异常|安全验证|Just a moment",
                    doc.title.get_text() if doc.title else "",
                ):
                    raise ValueError("no public text")
                path.write_bytes(raw)
                return doc
            except (subprocess.CalledProcessError, ValueError):
                self.errors.append(dict(page=url, used_cache=path.exists()))
        return BeautifulSoup(
            path.read_bytes() if path.exists() else b"",
            "html.parser",
            from_encoding="utf8",
        )


def calendar_event(s, url):
    fields = {
        li.get_text(strip=True).split("：", 1)[0]: li.span.get_text(strip=True)
        for li in s.select(".activity_information li")
        if li.span
    }
    if not s.h1 or not all(
        fields.get(k) for k in ["来源", "开始时间", "结束时间", "地点"]
    ):
        return
    title = s.h1.get_text(strip=True)
    venue = fields["地点"]
    if venue not in venues["bj"]:
        return
    start, end = fields["开始时间"], fields["结束时间"]
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", end) or end < today.isoformat():
        return
    text = s.get_text(strip=True)
    specific = re.search(r"本场为(\d+)月(\d+)日场次", text)
    if specific:
        when = date(int(start[:4]), int(specific[1]), int(specific[2])).isoformat()
        if not start <= when <= end:
            return
        start = end = when
    source = fields["来源"].replace("“", "").replace("”", "") + " · 首都之窗转载"
    return create(
        "bj",
        "calendar-" + url.split("/")[-1][:-5],
        title,
        "演出",
        venue,
        venues["bj"][venue],
        start,
        end,
        "",
        f'{fields.get("区域","")} · {venue}。活动日期来自北京市城市日历，场次和票价请查看剧场公告。',
        source,
        url,
    )


def weekly(s, stats):
    grouped = defaultdict(lambda: defaultdict(set))
    missing = Counter()
    for row in s.select("tr"):
        cells = [" ".join(t.get_text(strip=True).split()) for t in row.select("td")]
        if len(cells) != 6 or not cells[0].isdigit():
            continue
        _, when, place, genre, title, actor = cells
        stats["weekly_rows"] += 1
        venue = base_venue(place)
        if not venue or "台湖" in place:
            missing[place] += 1
            continue
        try:
            dt = datetime.strptime(when, "%Y/%m/%d %H:%M")
        except ValueError:
            continue
        stats["coverage_end"] = max(
            stats.get("coverage_end", ""), dt.date().isoformat()
        )
        stats["coverage_start"] = min(
            stats.get("coverage_start", "9999"), dt.date().isoformat()
        )
        if dt.date() < today or not title:
            continue
        stats["week_start"] = min(
            stats.get("week_start", "9999"), dt.date().isoformat()
        )
        if venue == "北京保利剧院" and title in (
            "央华版《如梦之梦》上本",
            "央华版《如梦之梦》下本",
        ):
            place = title[-2:] + " · " + place
            title = "话剧《如梦之梦》（上下本）"
        grouped[venue, title, genre, actor][dt.date().isoformat()].add(
            (dt.strftime("%H:%M"), place)
        )
    stats["unmapped_venues"] = missing.most_common()
    for (venue, title, genre, actor), byday in grouped.items():
        slots = {
            day: [" · ".join(v) for v in sorted(rows)]
            for day, rows in sorted(byday.items())
        }
        days = sorted(slots)
        stats["weekly_slots"] += sum(map(len, slots.values()))
        yield create(
            "bj",
            "week-" + code(venue + title + actor),
            title,
            "演出",
            venue,
            venues["bj"][venue],
            days[0],
            days[-1],
            "",
            f"{genre} · {actor}。场次取自市文旅局当周演出表，开票及临时变动请向剧场确认。",
            "北京市文旅局 · 演出周表",
            week_url,
            slots=slots,
        )


def trips(reader, stats, days):
    names = {
        b.strong.get_text(strip=True): b.span.get_text(strip=True)
        for b in reader.get("meet", dali + "/activities/map").select(
            ".meeting-list button"
        )
        if b.strong and b.span
    }
    rows = {}
    for offset in range(days):
        day = (today + timedelta(days=offset)).isoformat()
        page = reader.get("day-" + day, dali + "/booking?date=" + day)
        for row in page.select("a.upcoming-row[href]"):
            url = urljoin(dali, row["href"])
            parts = urlsplit(url)
            if parts.hostname != "dalitrip.com" or parse_qs(parts.query).get(
                "date"
            ) != [day]:
                continue
            name = row.select_one(".upcoming-row-name").get_text(strip=True)
            venue = names.get(name)
            stats["dali_rows"] += 1
            if venue not in venues["dl"]:
                stats["dali_unmapped"].add(name)
                continue
            slots = [
                c.get_text(strip=True)
                for c in row.select(".chip")
                if re.search(r"\d+:\d+", c.text)
            ]
            if not slots:
                continue
            key = "trip-" + code(parts.path)
            if key not in rows:
                cat = (
                    "市集"
                    if "赶集" in name
                    else (
                        "体验"
                        if re.search("手作|做饭|拓染|制作|蜜蜂|品尝|圣诞树", name)
                        else "户外"
                    )
                )
                rows[key] = create(
                    "dl",
                    key,
                    name,
                    cat,
                    venue,
                    venues["dl"][venue],
                    day,
                    day,
                    "",
                    f"从{venue}集合出发。地图标的是集合点，行程可能前往大理市以外。按日预约，是否成行及费用由组织方确认。",
                    "苍山徒步之家 · 预约日历",
                    url,
                    slots={},
                )
            e = rows[key]
            e["slots"][day] = slots
            e["end"] = day
    for e in rows.values():
        prices = re.findall(r"¥(\d+(?:\.\d+)?)", str(e["slots"]))
        if prices:
            e["price"] = (
                min(prices, key=float) + "元" + ("起" if len(set(prices)) > 1 else "")
            )
    stats["dali_unmapped"] = sorted(stats["dali_unmapped"])
    return list(rows.values())


def collect(reader, days):
    stats = defaultdict(int)
    stats["dali_unmapped"] = set()
    urls = load("calendar.json")

    def get(url):
        page = reader.get(Path(url).stem, url)
        if not reader.reuse:
            time.sleep(0.35)
        return calendar_event(page, url)

    with ThreadPoolExecutor(3) as pool:
        cal = [e for e in pool.map(get, urls) if e]
    stats["calendar_urls"] = len(urls)
    stats["calendar_events"] = len(cal)
    stats["wechat_reposts"] = sum("公众号" in e["source"] for e in cal)
    program = list(weekly(reader.get("week", week_url), stats))
    stats["weekly_groups"] = len(program)
    trips_list = trips(reader, stats, days)
    stats["dali_activities"] = len(trips_list)
    s = reader.get("library", library)
    if (
        today <= date(2026, 12, 26)
        and "墨润大理" in s.get_text()
        and "大理州图书馆展厅" in s.get_text()
    ):
        cal.append(
            create(
                "dl",
                "dl-brush",
                "墨润大理 · 书法结业作品展开幕",
                "展览",
                "大理州图书馆",
                venues["dl"]["大理州图书馆"],
                "2026-12-26",
                "2026-12-26",
                "",
                "上午 10:00 在州图书馆展厅开幕。展览延续至 2027 年 2 月，尚无具体结束日，此处仅标开幕日。",
                "大理文旅 · 风花雪月网",
                library,
            )
        )
    return cal, program, trips_list, stats


platforms = {
    "mp.weixin.qq.com": "微信公众号",
    "douyin.com": "抖音",
    "xiaohongshu.com": "小红书",
    "xhslink.com": "小红书",
}


def safe(url):
    p = urlsplit(url)
    return (
        p.scheme == "https"
        and bool(p.hostname)
        and not p.username
        and not re.search(r"[\s\\]", url)
    )


def platform(url):
    if safe(url):
        host = urlsplit(url).hostname
        return next(
            (v for k, v in platforms.items() if host == k or host.endswith("." + k)),
            None,
        )


def inbox(path):
    raw = path.read_text(encoding="utf-8-sig")
    if path.suffix.lower() == ".jsonl":
        for line in raw.splitlines():
            if line.strip():
                yield json.loads(line)
    elif path.suffix.lower() in (".htm", ".html"):
        doc = BeautifulSoup(raw, "html.parser")
        seen = set()
        for link in doc.select('link[rel="canonical"],meta[property="og:url"],a[href]'):
            url = link.get("content") or link.get("href", "")
            if not platform(url) or url in seen:
                continue
            seen.add(url)
            if link.name == "a":
                yield dict(url=url, title=link.get_text(" ", strip=True))
            else:
                desc = doc.select_one(
                    'meta[property="og:description"],meta[name="description"]'
                )
                body = doc.select_one("#js_content,#detail-desc,article")
                yield dict(
                    url=url,
                    title=doc.title.get_text(strip=True) if doc.title else "",
                    text=(
                        body.get_text(" ", strip=True)
                        if body
                        else desc.get("content", "") if desc else ""
                    ),
                )
    else:
        yield from feed_entries(raw)


def feed_entries(raw):
    import xml.etree.ElementTree as xml

    tree = xml.fromstring(raw)
    for t in tree.iter():
        t.tag = t.tag.split("}")[-1]
    for item in tree.iter():
        if item.tag not in ("item", "entry"):
            continue
        url = next(
            (
                address
                for link in item.findall("link")
                if platform(
                    address := re.sub(
                        "^http://",
                        "https://",
                        (link.get("href") or link.text or "").strip(),
                    )
                )
            ),
            None,
        )
        if not url:
            continue
        body = " ".join(
            item.findtext(tag, "")
            for tag in ["description", "content", "encoded", "summary"]
        )
        yield dict(
            title=item.findtext("title", ""),
            url=url,
            text=BeautifulSoup(body, "html.parser").get_text(" ", strip=True),
        )


def subscriptions(reader):
    config = sources / "feeds.local"
    if not config.exists():
        return
    for index, url in enumerate(json.loads(config.read_text(encoding="utf-8-sig"))):
        if urlsplit(url).scheme not in ("https", "http"):
            raise ValueError("Expected RSS URL")
        path = cache / ("rss-" + code(url) + ".xml")
        if not reader.reuse or not path.exists():
            import xml.etree.ElementTree as xml

            try:
                raw = subprocess.check_output(
                    [
                        "curl",
                        "-fsSL",
                        "--proto",
                        "=http,https",
                        "--max-time",
                        "20",
                        "--compressed",
                        url,
                    ],
                    stderr=subprocess.PIPE,
                )
                list(feed_entries(raw))
                path.write_bytes(raw)
            except (subprocess.CalledProcessError, xml.ParseError):
                reader.errors.append(dict(feed=index, used_cache=path.exists()))
        if path.exists():
            yield from feed_entries(path.read_bytes())


def recurrence(start, end, weekdays, hour, skip=()):
    if not weekdays or not all(type(n) is int and 0 <= n <= 6 for n in weekdays):
        raise ValueError("invalid weekdays")
    if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", hour):
        raise ValueError("invalid time")
    first = date.fromisoformat(start)
    count = (date.fromisoformat(end) - first).days + 1
    if not 1 <= count <= 366:
        raise ValueError("invalid recurrence range")
    slots = {}
    for i in range(count):
        day = first + timedelta(days=i)
        if day.isoweekday() % 7 in weekdays and day.isoformat() not in skip:
            slots[day.isoformat()] = [hour]
    if not slots:
        raise ValueError("no sessions")
    return slots


def extract(row):
    url = re.sub(r"^http://", "https://", row["url"].strip())
    source = platform(url) or (
        "主办方投稿" if row.get("organizer") and safe(url) else None
    )
    if not source:
        raise ValueError("unsupported link")
    body = row.get("title", "") + " " + row.get("text", "")
    places = [(city, v) for city in venues for v in venues[city] if v in body]
    dates = re.findall(r"(?:(?:20\d\d)[年./-])?\d{1,2}[月./-]\d{1,2}日?", body)
    lead = dict(
        source=source, title=body.strip()[:90], url=url, dates=dates[:8], places=places
    )
    if row.get("reviewed") is not True:
        return lead, None
    city = row["city"]
    v = row["venue"]
    kind = row["kind"]
    if kind not in ["户外", "演出", "展览", "市集", "节庆", "体验"]:
        raise ValueError("kind")
    start = row["start"]
    end = row.get("end", start)
    for day in (start, end):
        if date.fromisoformat(day).isoformat() != day:
            raise ValueError("ISO dates required")
    # Keep published IDs stable when a source replaces its share URL.
    event_id = row.get("id") or "social-" + code(url + start + v + row["title"])
    if not re.fullmatch(r"social-[a-f0-9]{16}", event_id):
        raise ValueError("invalid social event ID")
    e = create(
        city,
        event_id,
        row["title"],
        kind,
        v,
        venues[city][v],
        start,
        end,
        row.get("price", ""),
        row["desc"],
        source + " · " + row.get("label", "分享"),
        url,
    )
    if row.get("organizer") and source != "主办方投稿":
        e["source"] = "主办方投稿 · " + e["source"]
    if row.get("weekdays"):
        if "slots" in row:
            raise ValueError("two schedules")
        e["slots"] = recurrence(
            start, end, row["weekdays"], row["time"], row.get("skip", [])
        )
        e.update(start=min(e["slots"]), end=max(e["slots"]), recurring=True)
    if row.get("closed"):
        if not all(isinstance(n, int) and 0 <= n <= 6 for n in row["closed"]):
            raise ValueError("closed")
        e["closed"] = row["closed"]
    if "slots" in row:
        slots = row["slots"]
        if not slots or min(slots) != start or max(slots) != end:
            raise ValueError("schedule must match start and end")
        for day, times in slots.items():
            if (
                date.fromisoformat(day).isoformat() != day
                or not isinstance(times, list)
                or not times
                or not all(isinstance(t, str) and t.strip() for t in times)
            ):
                raise ValueError("invalid schedule")
        e["slots"] = slots
    for ref in row.get("refs", []):
        if not safe(ref["url"]):
            raise ValueError("reference")
        evidence(e, ref["source"], ref["url"])
    return lead, e


def discovery(reader, stats):
    for city, page in xhs_pages.items():
        doc = reader.get(
            "xhs-" + city,
            "https://fe.xiaohongshu.com/ditto/vincent/"
            + page
            + "?fullscreen=true&naviHidden=yes",
        )
        for card in doc.select(".one-note-item"):
            try:
                key = json.loads(card["data-eaglet"])["index"]["value"]["contentId"]
                if not re.fullmatch("[a-f0-9]{24}", key):
                    continue
                stats["xhs_" + city] += 1
                yield dict(
                    title=next(card.stripped_strings, ""),
                    url="https://www.xiaohongshu.com/explore/" + key,
                )
            except (KeyError, ValueError, TypeError):
                continue
    for link in reader.get("local", dali + "/local").select(
        'a[href*="mp.weixin.qq.com"]'
    ):
        stats["wechat_cards"] += 1
        row = dict(title=link.get_text(" ", strip=True), url=link["href"])
        # A dated public listing with a known venue can be mapped without fetching the article.
        detail = link.small.get_text(" ", strip=True) if link.small else ""
        match = re.match(
            r"(20\d\d)[年.\-](\d{1,2})[月.\-](\d{1,2})日?\s+(\d{1,2}[:：]\d\d)", detail
        )
        if (
            match
            and link.strong
            and "Chinchin爵士餐吧" in detail.replace(" ", "")
            and not re.search("次日|延期|取消", detail)
        ):
            day = date(*map(int, match.groups()[:3]))
            if day >= today:
                row.update(
                    city="dl",
                    title=link.strong.get_text(strip=True),
                    venue="Chinchin 爵士餐吧",
                    kind="演出",
                    start=day.isoformat(),
                    desc=detail,
                    label="社区日历所引原文",
                    refs=[dict(source="苍山徒步之家", url=dali + "/local")],
                    reviewed=True,
                )
        yield row


def identity(e):
    v = re.sub(r"[\s·]", "", e["venue"]).split("-东直门店")[0]
    t = re.sub(r"[\s·《》]", "", e["title"])
    t = re.sub(
        r"^(?:2027(?=国家大剧院新年音乐会)|孟京辉戏剧作品|话剧|儿童剧|音乐剧)", "", t
    )
    normalize = lambda x: re.sub(
        r"[\s·「」《》“”]", "", unicodedata.normalize("NFKC", x)
    ).casefold()
    return e["city"], normalize(v), normalize(t)


def merge(items, e, week_start=None, week_end=None):
    for old in items:
        if old["id"] == e["id"]:
            return
        paired = same_show.get(old["id"]) == e["id"] and old["city"] == e["city"]
        if (not paired and identity(old) != identity(e)) or e["end"] < old["start"]:
            continue
        # The public calendar stops on Sunday. A later show in the following
        # week can belong to the same run, without playing on the days between.
        if old["end"] < e["start"] and not (
            old["id"].startswith("calendar-")
            and e["id"].startswith("week-")
            and (date.fromisoformat(e["start"]) - date.fromisoformat(old["end"])).days
            <= 7
        ):
            continue
        if paired:
            old.update(title=e["title"], venue=e["venue"], lng=e["lng"], lat=e["lat"])
        if e["id"].startswith("week-"):
            aliases = old.setdefault("aliases", [])
            if e["id"] not in aliases:
                aliases.append(e["id"])
        evidence(old, e["source"], e["url"])
        for ref in e.get("refs", []):
            evidence(old, **ref)
        if "slots" in e:
            if "slots" not in old:
                # Preserve periods outside the week's coverage as ranges, without inventing times.
                old["slots"] = {}
                if week_end and old["end"] > week_end:
                    old["rangeFrom"] = (
                        date.fromisoformat(week_end) + timedelta(days=1)
                    ).isoformat()
                if old["start"] < (week_start or e["start"]):
                    old["rangeUntil"] = min(
                        old["end"],
                        (
                            date.fromisoformat(week_start or e["start"])
                            - timedelta(days=1)
                        ).isoformat(),
                    )
            for k, slots in e["slots"].items():
                old["slots"][k] = sorted(set(old["slots"].get(k, []) + slots))
            old["start"] = min(old["start"], e["start"])
            old["end"] = max(old["end"], e["end"])
        return
    items.append(e)


def attach(items, stats):
    posts = load("douyin.json")
    stats["douyin_seed"] = len(posts)
    for key, venue, title, day, when in posts:
        matches = [
            e
            for e in items
            if venue in e["venue"]
            and title in e["title"]
            and (not day or e["start"] <= day <= e["end"])
            and (
                not when
                or any(
                    slot.startswith(when) for slot in e.get("slots", {}).get(day, [])
                )
            )
        ]
        if len(matches) == 1:
            stats["douyin_matched"] += 1
            evidence(
                matches[0], "抖音 · 公开搜索线索", "https://www.douyin.com/video/" + key
            )


def museums(reader, items, stats):
    def add_show(venue, title, dates, room, source, url):
        values = re.findall(r"(20\d\d)[年./](\d{1,2})[月./](\d{1,2})", dates)
        if len(values) != 2 or not safe(url) or not title:
            return
        start, end = [date(*map(int, parts)).isoformat() for parts in values]
        if start > end or end < today.isoformat():
            return
        stats["museum_listings"] += 1
        # Provider adds its own text around the exhibition name. Anchor
        # this known match to its existing id to retain saved favourites.
        if url == "https://ucca.org.cn/exhibition/carsten-holler/":
            old = next(
                (e for e in items if e["id"] == "db37877824" and e["end"] == end), None
            )
            if old:
                evidence(old, source, url)
                old.update(venue=venue, title=title)
                return
        merge(
            items,
            create(
                "bj",
                "museum-" + code(url),
                title,
                "展览",
                venue,
                venues["bj"][venue],
                start,
                end,
                "",
                room + "。开放日、预约和入场安排请查馆方公告。",
                source,
                url,
            ),
        )

    home = "https://www.chnmuseum.cn/zl/zzzc/"
    for card in reader.get("nm-now", home).select("a.recurl[href]"):
        name = card.select_one(".hide_title")
        data = card.select(".hide_box p")
        if not name or len(data) < 4 or "/lszl/" not in card["href"]:
            continue
        title = name.get_text(strip=True)
        if title.endswith("..."):
            title = title.split("——")[0]
        add_show(
            "中国国家博物馆",
            title,
            data[1].get_text(strip=True),
            data[3].get_text(strip=True),
            "中国国家博物馆",
            urljoin(home, card["href"]),
        )
    home = "https://ucca.org.cn/"
    for card in reader.get("ucca-home", home).select("a.item_image[href]"):
        label = card.select_one(".info")
        if label and label.get_text(strip=True) == "UCCA北京" and card.h2 and card.h3:
            add_show(
                "UCCA 尤伦斯当代艺术中心",
                card.h2.get_text(strip=True),
                card.h3.get_text(strip=True),
                "北京 798 艺术区",
                "UCCA 北京",
                urljoin(home, card["href"]),
            )


def retain_week(items, previous, first):
    if not first:
        return
    for item in previous:
        if not item["id"].startswith("week-"):
            continue
        slots = {
            d: v
            for d, v in item.get("slots", {}).items()
            if today.isoformat() <= d < first
        }
        if not slots:
            continue
        current = next((e for e in items if e["id"] == item["id"]), None)
        if current:
            current["slots"] = {**slots, **current["slots"]}
            current["start"] = min(current["slots"])
        else:
            merge(items, dict(item, start=min(slots), end=max(slots), slots=slots))


def original(reader, previous):
    events.clear()
    curated()
    for fn, args in [(markets, ()), (douban, ("dl", "dali"))] + [
        (douban, ("bj", "beijing", c))
        for c in [
            "all",
            "exhibition",
            "music",
            "salon",
            "sports",
            "drama",
            "party",
            "commonweal",
            "film",
            "exhibition?start=10",
            "music?start=10",
            "salon?start=10",
        ]
    ]:
        n = len(events)
        fn(*args, load_page=lambda url: reader.get("base-" + code(url), url))
        if len(events) == n:
            reader.errors.append(dict(empty_or_unmapped=str(args) or "markets"))
        if not reader.reuse:
            time.sleep(0.5)
    byid = {}
    for e in events:
        byid.setdefault(e["id"], e)
    for e in previous:
        if (
            e["source"] not in ("豆瓣同城", "苍山徒步之家")
            or e["end"] < today.isoformat()
        ):
            continue
        if e["id"] not in byid:
            byid[e["id"]] = {
                k: v
                for k, v in e.items()
                if k not in ("refs", "slots", "rangeUntil", "rangeFrom", "aliases")
            }
        elif e["source"] == "豆瓣同城":
            current = byid[e["id"]]
            if current["start"] <= e["end"]:
                current["start"] = min(e["start"], current["start"])
    return list(byid.values())


def wechat_report(active):
    pool = {}
    for e in active:
        for ref in [e, *e.get("refs", [])]:
            if "公众号" not in ref["source"]:
                continue
            name = (
                ref["source"].split("微信公众号 · ")[-1]
                if ref["source"].startswith("微信公众号 · ")
                else ref["source"].split("微信公众号")[0]
            )
            if not name or "社区日历" in name:
                continue
            account = pool.setdefault(
                name, dict(city=e["city"], example=ref["url"], active=set())
            )
            account["active"].add(e["id"])
    rows = sorted(
        [dict(name=k, **{**r, "active": len(r["active"])}) for k, r in pool.items()],
        key=lambda r: (-r["active"], r["name"]),
    )
    write(Path(".cache/wechat-report.json"), rows)
    import html

    body = "".join(
        f'<tr><td>{html.escape(r["name"])}</td><td>{"大理" if r["city"]=="dl" else "北京"}</td><td>{r["active"]}</td><td><a href="{html.escape(r["example"])}">查看出处</a></td></tr>'
        for r in rows
        if safe(r["example"])
    )
    Path(".cache/wechat-report.html").write_text(
        f"<!doctype html><meta charset=utf-8><title>公众号来源</title><style>body{{font:16px/1.6 sans-serif;margin:4% auto;max-width:850px;color:#163439}}table{{width:100%;text-align:left}}td,th{{padding:10px;border-bottom:1px solid #eee}}</style><h2>公众号来源 · {today}</h2>活动按有效活动 ID 去重，含转载和交叉佐证。<table><tr><th>公众号</th><th>城市</th><th>有效活动</th><th>样例</th></tr>{body}</table>",
        encoding="utf8",
    )
    return len(rows), sum(bool(r["active"]) for r in rows)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--reuse", action="store_true", help="reuse downloaded HTML when available"
    )
    parser.add_argument("--days", type=int, default=14, choices=range(1, 32))
    parser.add_argument("--inbox", type=Path, action="append", default=[])
    parser.add_argument("--preview", action="store_true")
    args = parser.parse_args()
    r = Reader(args.reuse)
    prev = json.loads(dest.read_text(encoding="utf8"))["items"] if dest.exists() else []
    base = original(r, prev)
    cal, program, tr, stats = collect(r, args.days)
    items = []
    for e in base + cal + program + tr:
        merge(items, e, stats.get("week_start"), stats.get("coverage_end"))
    for e in items:
        if e["id"] == "db38176988":
            e.update(kind="体验", closed=[1, 2, 3, 4, 5, 6])
    retain_week(items, prev, stats.get("coverage_start"))
    museums(r, items, stats)
    stats["original_adapters"] = len(base)
    candidates = []
    for raw in discovery(r, stats):
        lead, e = extract(raw)
        if e:
            merge(items, e)
            stats["wechat_local"] += 1
        else:
            candidates.append(lead)
    stats["wechat_unique_links"] = len(
        {c["url"] for c in candidates if c["source"] == "微信公众号"}
    )
    for raw in subscriptions(r):
        lead, _ = extract(raw)
        stats["subscription_entries"] += 1
        candidates.append(lead)
    for path in [
        sources / "reviewed.jsonl",
        *sorted((sources / "imports").glob("*.jsonl")),
        *args.inbox,
    ]:
        for row in inbox(path):
            lead, e = extract(row)
            if e:
                stats["reviewed_entries"] += 1
                merge(items, e)
            else:
                candidates.append(lead)
    attach(items, stats)
    links = load("references.json")
    for item in items:
        for ref in links.get(item["id"], []):
            if not safe(ref["url"]):
                raise ValueError("invalid reference")
            evidence(item, **ref)
    active = [e for e in items if e["end"] >= today.isoformat()]
    for token in ["公众号", "抖音", "小红书", "豆瓣", "苍山徒步之家", "文旅局"]:
        stats[token] = Counter(
            e["city"]
            for e in active
            if any(
                token in x["source"].replace("北京市文化和旅游局", "北京市文旅局")
                for x in [e, *e.get("refs", [])]
            )
        )
    stats["dali_slots"] = sum(len(times) for e in tr for times in e["slots"].values())
    stats["social_union"] = Counter(
        e["city"]
        for e in active
        if any(
            re.search("公众号|抖音|小红书", x["source"])
            for x in [e, *e.get("refs", [])]
        )
    )
    non_social = {
        identity(e)
        for e in base + cal + program + tr
        if not re.search("公众号|抖音|小红书", e["source"])
    }
    stats["social_extra"] = Counter(
        e["city"]
        for e in active
        if identity(e) not in non_social
        and re.search("公众号|抖音|小红书", e["source"])
    )
    stats["accounts"], stats["productive_accounts"] = wechat_report(active)
    stats["weekly_mapped"] = stats["weekly_rows"] - sum(
        v for k, v in stats["unmapped_venues"]
    )
    stats["active"] = Counter(e["city"] for e in active)
    stats["total"] = len(items)
    published = {ref["url"] for e in items for ref in [e, *e.get("refs", [])]}
    candidates = list(
        {
            c["url"]: c
            for c in sorted(candidates, key=lambda c: len(c["title"]))
            if c["url"] not in published
        }.values()
    )
    stats["pending"] = len(candidates)
    stats["errors"] = r.errors
    payload = dict(updated=today.isoformat(), items=items)
    write(
        Path(".cache/community-report.json"),
        dict(updated=today.isoformat(), stats=stats, candidates=candidates),
    )
    template = Path("scripts/review.html").read_text(encoding="utf8")
    embedded = json.dumps(
        dict(venues=venues, candidates=candidates), ensure_ascii=False
    ).replace("<", "\\u003c")
    Path(".cache/social-review.html").write_text(
        template.replace("/*data*/null", embedded), encoding="utf8"
    )
    print(
        json.dumps(
            {
                k: v
                for k, v in stats.items()
                if k not in ("unmapped_venues", "dali_unmapped")
            },
            ensure_ascii=False,
        )
    )
    if not args.preview and (
        any(
            "page" in issue
            and not issue["used_cache"]
            and (
                issue["page"] in load("calendar.json")
                or issue["page"].startswith(dali + "/booking")
            )
            for issue in r.errors
        )
        or not program
        or not tr
        or len({e["id"] for e in items}) != len(items)
        or any(
            issue.get("empty_or_unmapped")
            in ("()", "('dl', 'dali')", "('bj', 'beijing', 'all')")
            for issue in r.errors
        )
    ):
        raise ValueError(
            "Incomplete refresh or duplicate ids, previous snapshot kept. Check .cache/community-report.json"
        )
    write(Path(".cache/community-preview.json") if args.preview else dest, payload)
