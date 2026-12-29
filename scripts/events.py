"""Update the offline event feed. Do not publish a partial source after a failed refresh."""

from datetime import datetime, date, timezone, timedelta
from pathlib import Path
import re
from urllib.parse import urljoin
import subprocess
from bs4 import BeautifulSoup

today = datetime.now(timezone(timedelta(hours=8))).date()
dest = Path("public/events/list.json")
events = []


def add(
    city,
    key,
    title,
    kind,
    venue,
    lng,
    lat,
    start,
    end,
    price,
    desc,
    source,
    url,
    **extra,
):
    assert date.fromisoformat(start) <= date.fromisoformat(end) and url.startswith(
        "https://"
    )
    events.append(
        dict(
            city=city,
            id=key,
            title=title,
            kind=kind,
            venue=venue,
            lng=lng,
            lat=lat,
            start=start,
            end=end,
            price=price,
            desc=desc,
            source=source,
            url=url,
            **extra,
        )
    )


def html(url):
    data = subprocess.check_output(["curl", "-fsSL", "--max-time", "25", url])
    return BeautifulSoup(data.decode("utf8"), "html.parser")


def curated():
    solana = ("凤凰网 · 云之风", "https://feng.ifeng.com/c/8z7Qqg1gHqy")
    city = (
        "首都之窗",
        "https://www.beijing.gov.cn/fuwu/bmfw/sy/jrts/202612/t20261224_5014521.html",
    )
    new = ("新京报", "https://www.bjnews.com.cn/detail/1798027567129457.html")
    museum = (
        "北京市文物局",
        "https://wwj.beijing.gov.cn/bjww/wwjzzcslm/1737418/1738081/zlzx/2026120210425594929/index.html",
    )
    add(
        "bj",
        "light",
        "蓝色港湾冬日灯光节",
        "节庆",
        "蓝色港湾",
        116.4673,
        39.9508,
        "2026-12-18",
        "2027-02-28",
        "免费",
        "沿亮马河逛七组光影装置，在中央广场看蝴蝶结树。灯光秀每晚 18:00 到 21:00 整点上演。",
        *solana,
    )
    add(
        "bj",
        "cat",
        "意纸喵趣 · 大师与猫",
        "展览",
        "徐悲鸿纪念馆",
        116.366,
        39.9461,
        "2026-12-25",
        "2027-02-28",
        "",
        "从徐悲鸿到潘天寿，看看画家如何捕捉猫的神态。春节期间还有猫咪信箱和许愿活动。",
        *city,
    )
    add(
        "bj",
        "ny",
        "国家大剧院新年音乐会",
        "演出",
        "国家大剧院",
        116.38355,
        39.90334,
        "2026-12-31",
        "2027-01-01",
        "",
        "在交响乐和歌剧选段中跨年。12 月 31 日晚 23:00 另有迎钟声音乐会，请留意两场票务的区别。",
        "北京日报 · 国家大剧院",
        "https://xinwen.bjd.com.cn/content/s6b22945cd5de4aef0118a82e.html",
    )
    add(
        "bj",
        "lion",
        "万市大吉 · 醒狮文化市集",
        "市集",
        "中海大吉巷",
        116.376,
        39.8889,
        "2026-12-24",
        "2026-12-27",
        "",
        "到 LG2 森林剧场逛非遗摊位，找一件原创手作。手工体验另有报名安排。",
        *city,
    )
    add(
        "bj",
        "snow",
        "奥森冰雪嘉年华",
        "户外",
        "奥林匹克森林公园南园",
        116.388,
        40.013,
        "2026-12-19",
        "2027-02-28",
        "",
        "南园露天剧场一带变成冬日游乐场，可以体验雪滑梯和飓风墙。开放情况受天气影响。",
        "首都之窗 · 北京日报",
        "https://www.beijing.gov.cn/fuwu/bmfw/sy/jrts/202612/t20261215_4993385.html",
    )
    add(
        "bj",
        "798",
        "798 艺术跨年之夜",
        "节庆",
        "798 艺术区",
        116.4876,
        39.9841,
        "2026-12-31",
        "2026-12-31",
        "",
        "从旧厂房出发，沿街看数字光影、非遗展示和街头演出。园区内的不同场次请分别确认入场安排。",
        *new,
    )
    add(
        "bj",
        "star",
        "星途寻钥 · 航天 VR 体验展",
        "展览",
        "北京天文馆",
        116.3362,
        39.9403,
        "2026-12-01",
        "2027-08-31",
        "",
        "戴上 VR 设备，以实习驾驶员的视角体验航天历程。全程约 20 分钟。",
        *museum,
    )
    add(
        "bj",
        "bell",
        "大钟寺跨年鸣钟",
        "节庆",
        "大钟寺古钟博物馆",
        116.3367,
        39.967,
        "2026-12-31",
        "2026-12-31",
        "",
        "跨年夜，永乐大钟将敲响 108 声。现场参与方式请查馆方公告。",
        *new,
    )
    add(
        "bj",
        "birds",
        "鸿鹄志 · 山海情",
        "展览",
        "国家自然博物馆",
        116.393,
        39.8834,
        "2026-11-18",
        "2027-02-21",
        "",
        "在临展五厅，通过手稿、老照片和近四十件鸟类标本，走近鸟类学家郑作新的研究生涯。",
        *museum,
    )
    add(
        "bj",
        "park",
        "海淀公园冰雪嘉年华",
        "户外",
        "海淀公园",
        116.291,
        39.988,
        "2026-12-12",
        "2027-02-21",
        "",
        "每日 09:00 至 17:00 开放，16:30 停止入园。可从万泉河桥地铁站步行前往。",
        "北京本地宝",
        "https://bj.bendibao.com/xiuxian/20261210/388454.shtm",
    )
    add(
        "bj",
        "fair",
        "新奥冬日创意市集",
        "市集",
        "新奥购物中心",
        116.3878,
        39.997,
        "2026-12-18",
        "2027-01-03",
        "免费",
        "挑选文创和饰品。12 月 26 日有巡游与舞台剧，27 日还有现场音乐。",
        *solana,
    )
    add(
        "bj",
        "phoenix",
        "新年之光音乐夜",
        "演出",
        "凤凰中心",
        116.471,
        39.9337,
        "2026-12-31",
        "2026-12-31",
        "",
        "中央音乐学院交响乐团在朝阳公园旁的凤凰中心演出，将戏剧表演融入交响乐。",
        *new,
    )
    add(
        "dl",
        "jazz",
        "爵士圣诞派对",
        "节庆",
        "Chinchin 爵士餐吧",
        100.158,
        25.68,
        "2026-12-25",
        "2026-12-25",
        "",
        "平安夜和圣诞节的两晚演出，今晚为圣诞场。19:40 入场，演出时间 20:30 至 22:15。",
        "苍山徒步之家",
        "https://dalitrip.com/local",
    )
    add(
        "dl",
        "dali70",
        "大理州成立 70 周年成就展",
        "展览",
        "大理州博物馆",
        100.222,
        25.591,
        "2026-11-18",
        "2027-02-20",
        "免费",
        "逛十二县市展厅，在户外展区看白族扎染、甲马与银器制作。周一闭馆，节假日及具体时段请向馆方确认。",
        "云南网",
        "https://society.yunnan.cn/system/2026/11/22/034200292.shtml",
        closed=[1],
    )
    add(
        "dl",
        "run",
        "洱海生态廊道新年跑",
        "户外",
        "阳南溪服务站",
        100.214,
        25.621,
        "2027-01-24",
        "2027-01-24",
        "",
        "上午 9 点从阳南溪服务站出发，设 10 公里和 21 公里组。需提前报名，名额有限。",
        "中国马拉松",
        "https://chinamarathon.com/events/52710",
    )


def markets(load_page=html):
    url = "https://dalitrip.com/local/festivals"
    coords = {
        "三月街赶集": ("三月街", 100.154165, 25.697247),
        "喜洲镇镇南菜市场（龙街）": ("喜洲镇镇南菜市场（龙街）", 100.134763, 25.822990),
        "银桥镇头铺赶集": ("头铺农贸市场", 100.123102, 25.756939),
    }
    for card in load_page(url).select("a.festival-calendar-card"):
        title = card.strong.text.split("｜")[0]
        if title not in coords:
            continue
        month, day = map(int, re.match(r"(\d+)月(\d+)日", card.small.text).groups())
        year = int(re.search(r"(\d{4})年", card.find_previous("h3").text)[1])
        when = date(year, month, day).isoformat()
        add(
            "dl",
            card["href"].split("/")[-1] + when,
            title,
            "市集",
            *coords[title],
            when,
            when,
            "",
            "传统街期为"
            + card.strong.text.split("｜")[-1]
            + "。上午去逛，留些时间尝当地小吃。",
            "苍山徒步之家",
            urljoin(url, card["href"]),
        )


def douban(city, slug, category="all", load_page=html):
    page = load_page(f"https://www.douban.com/location/{slug}/events/future-{category}")
    category = category.split("?")[0]
    lon, lat = (116.395, 39.926) if city == "bj" else (100.191, 25.65)
    for item in page.select(".events-list .list-entry"):

        def prop(k, attr="content"):
            tag = item.select_one(f'[itemprop="{k}"]')
            return tag.get(attr, "") if tag else ""

        if not prop("longitude") or not prop("latitude"):
            continue
        x, y = float(prop("longitude")), float(prop("latitude"))
        if abs(x - lon) > 0.138 or not (
            -0.125 <= y - lat <= (0.291 if city == "dl" else 0.125)
        ):
            continue
        url = prop("url", "href")
        if not re.fullmatch("https://www.douban.com/event/[0-9]+/", url):
            continue
        start, end = [prop(k + "Date", "datetime") for k in ("start", "end")]
        full = item.select_one('[itemprop="summary"]').get_text(strip=True)
        location = prop("location").split(maxsplit=2)[-1]
        venue = location.split()[0].split("·致敬")[0]
        if venue in ("北京", "大理"):
            venue = location.split(maxsplit=2)[-1]
        price = item.select_one(".fee strong")
        title = (
            full.replace("大理古城 | ", "")
            .replace("【北京站】 ", "")
            .split("｜")[0]
            .replace("在线选座", "")
            .strip()
        )
        if "瓦猫" in title:
            title = title.replace(" · 爆笑90min · 综艺同款", "")
        kind = next(
            (
                name
                for name, tokens in [
                    ("展览", "展览|画展|作品展|精品展"),
                    ("市集", "市集|集市"),
                    ("户外", "跑步|徒步|户外|骑行"),
                    ("节庆", "嘉年华|灯会"),
                    ("演出", "音乐会|脱口秀|戏剧|剧场|喜剧|回到大理|演唱会|演出"),
                ]
                if re.search(tokens, full + venue)
            ),
            "体验",
        )
        kind = {
            "music": "演出",
            "drama": "演出",
            "exhibition": "展览",
            "sports": "户外",
        }.get(category, kind)
        # Approximate local offsets from provider locations to the OSM base.
        dx, dy = (0.0062, 0.0014) if city == "bj" else (0.0011, -0.0028)
        text = full + "。" + location + "。"
        if start[:10] == end[:10]:
            text += start[11:16] + " – " + end[11:16] + "。"
        else:
            text += "所列为活动档期，具体开放日和场次请查看原文。"
        add(
            city,
            "db" + url.split("/")[-2],
            title,
            kind,
            venue,
            round(x - dx, 6),
            round(y - dy, 6),
            start[:10],
            end[:10],
            price.text.strip() if price else "",
            text,
            "豆瓣同城",
            url,
            **(
                {"closed": [1, 2, 3, 4, 5]}
                if full.startswith("每周末")
                else {"closed": [1, 2, 3, 4, 5, 6]} if "每周日固定" in full else {}
            ),
        )


if __name__ == "__main__":
    from community import main

    main()
