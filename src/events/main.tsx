import {
  useEffect,
  useRef,
  useState,
  useMemo,
  type CSSProperties,
} from "react";
import { createRoot } from "react-dom/client";
import {
  PlusCircle,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  MapPin,
  Heart,
  Search,
  X,
  Ticket,
  MapPinned,
  LayoutGrid,
  List,
  Info,
  Map as MapIcon,
} from "lucide-react";
import {
  cities,
  channels,
  sources,
  type Channel,
  kinds,
  chinaDay,
  plus,
  periods,
  matchesDay,
  range,
  short,
  type Activity,
  type City,
  type Feed,
  type Kind,
  type Period,
} from "./data";
import { useActivityPanel } from "./useActivityPanel";
import { EventMap } from "./EventMap";
import { Contribute } from "./Contribute";
import { Poster, ListPoster } from "./Poster";
import { symbols } from "./symbols";
import "@fontsource-variable/anybody/index.css";
import "./style.css";

const channelIds: Partial<Record<Channel, string>> = {
  抖音: "dy",
  微信公众号: "wx",
  小红书: "xhs",
  大理社区: "dali",
  豆瓣同城: "douban",
  北京文旅局: "bjwlj",
  场馆官网: "venues",
  主办方投稿: "hosts",
  其他来源: "more",
};
function matchesQuery(e: Activity, query: string) {
  return (
    e.title +
    e.venue +
    e.kind +
    e.desc +
    [e, ...(e.refs || [])].map((r) => r.source).join(" ")
  )
    .toLowerCase()
    .includes(query.trim().toLowerCase());
}
function App() {
  const [feed, setFeed] = useState<Feed>(),
    [err, setErr] = useState(false);
  const [city, changeCity] = useState<City>(
    new URLSearchParams(location.search).get("city") === "dl" ? "dl" : "bj",
  );
  const [today, setToday] = useState(() => chinaDay()),
    [date, setDate] = useState(today);
  const [when, period] = useState<Period>("全部日期"),
    [kind, filter] = useState<Kind>();
  const [query, search] = useState(""),
    [free, setFree] = useState(false),
    [savedOnly, setSavedOnly] = useState(false);
  const [saved, save] = useState<string[]>(() => {
    try {
      const a = JSON.parse(localStorage.getItem("recity-stars") || "[]");
      return Array.isArray(a) ? a : [];
    } catch {
      return [];
    }
  });
  const [active, choose] = useState<Activity>(),
    [hover, highlight] = useState(""),
    [menu, toggle] = useState(""),
    [reset, frame] = useState(0);
  const { panel, compact, expanded, expand, setSize, mobile } =
    useActivityPanel();
  const list = useRef<HTMLDivElement>(null);
  const [channel, setChannel] = useState<Channel | undefined>(() =>
      channels.find(
        (c) =>
          channelIds[c] === new URLSearchParams(location.search).get("source"),
      ),
    ),
    [nearby, setNearby] = useState<Activity[]>();
  useEffect(() => {
    const url = new URL(location.href);
    if (channel) url.searchParams.set("source", channelIds[channel]!);
    else url.searchParams.delete("source");
    history.replaceState({}, "", url);
  }, [channel]);
  const filteredItems = useMemo(
    () =>
      feed?.items.filter(
        (e) =>
          e.city === city &&
          (!kind || kind === e.kind) &&
          (!free || e.price === "免费") &&
          (!savedOnly || saved.includes(e.id)) &&
          matchesDay(e, today, when, date) &&
          matchesQuery(e, query),
      ) || [],
    [city, kind, query, free, savedOnly, today, when, date, feed, saved],
  );
  const items = useMemo(
    () =>
      filteredItems.filter(
        (e) =>
          (!channel || sources(e).includes(channel)) &&
          (!nearby || nearby.includes(e)),
      ),
    [filteredItems, channel, nearby],
  );
  function group(members: Activity[]) {
    choose(undefined);
    setNearby(members);
    expand(true);
    toggle("");
    list.current?.scrollTo(0, 0);
  }
  function dismissCards() {
    if (!active && !nearby && !expanded) return;
    choose(undefined);
    highlight("");
    setNearby(undefined);
    if (!compact) expand(false);
    if (nearby) list.current?.scrollTo(0, 0);
  }
  useEffect(() => {
    fetch("/events/list.json")
      .then((r) => r.json())
      .then((data: Feed) => {
        setFeed(data);
        const rename = new Map<string, string>();
        for (const item of data.items)
          for (const id of item.aliases || []) rename.set(id, item.id);
        if (rename.size)
          save((ids) => [...new Set(ids.map((id) => rename.get(id) ?? id))]);
      })
      .catch(() => setErr(true));
    const timer = setInterval(() => setToday(chinaDay()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (
        menu &&
        menu !== "info" &&
        menu !== "contribute" &&
        !(e.target as Element).closest(".chooser")
      )
        toggle("");
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menu]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (menu) toggle("");
        else if (active) choose(undefined);
        else expand(false);
      }
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [menu, active]);
  useEffect(() => {
    if (active && !items.includes(active)) choose(undefined);
  }, [items, active]);
  useEffect(() => {
    list.current?.scrollTo(0, 0);
    choose(undefined);
    highlight("");
    frame((n) => n + 1);
    setNearby(undefined);
  }, [city, when, date, kind, query, free, savedOnly, channel]);
  function select(e: Activity) {
    highlight("");
    toggle("");
    choose(e);
    expand(false);
  }
  function clear() {
    setChannel(undefined);
    setNearby(undefined);
    filter(undefined);
    search("");
    setFree(false);
    setSavedOnly(false);
    period("全部日期");
    toggle("");
    choose(undefined);
    frame((n) => n + 1);
  }
  function heart(e: Activity) {
    const on = saved.includes(e.id);
    return (
      <button
        className={"heart " + (on ? "on" : "")}
        title={(on ? "取消收藏" : "收藏") + e.title}
        aria-pressed={on}
        onClick={() => {
          const a = on ? saved.filter((id) => id !== e.id) : [...saved, e.id];
          save(a);
          try {
            localStorage.setItem("recity-stars", JSON.stringify(a));
          } catch {}
        }}
      >
        <Heart fill={on ? "currentColor" : "none"} />
      </button>
    );
  }
  function setCity(c: City) {
    if (city !== c) {
      changeCity(c);
      clear();
      expand(false);
      history.replaceState({}, "", "?city=" + c);
    }
    toggle("");
  }
  const filtered =
    nearby ||
    channel ||
    kind ||
    query ||
    free ||
    savedOnly ||
    when !== "全部日期";
  return (
    <>
      <EventMap
        onHome={() => {
          if (!mobile()) return;
          dismissCards();
          toggle("");
          setSize("peek");
        }}
        isolated={!!nearby}
        key={city}
        {...{
          city,
          items,
          active,
          hover,
          select,
          group,
          dismissCards,
          reset,
        }}
      />
      <nav aria-label="活动类别" className="categories surface" data-enter="">
        <button aria-pressed={!kind} onClick={() => filter(undefined)}>
          <LayoutGrid />
          全部
        </button>
        {kinds.map((k) => {
          const { color, ink, Icon } = symbols[k];
          return (
            <button
              key={k}
              aria-pressed={kind === k}
              style={{ "--c": color, "--active": ink } as CSSProperties}
              onClick={() => filter(kind === k ? undefined : k)}
            >
              <Icon />
              {k}
            </button>
          );
        })}
      </nav>
      <aside
        ref={panel}
        className={
          "surface " +
          (compact ? "compact " : "") +
          (expanded ? "expanded " : "") +
          (active ? "detail" : "")
        }
        data-enter=""
      >
        <button
          className="panel-grip"
          aria-label={
            compact
              ? "恢复活动面板"
              : expanded
                ? "收起活动面板"
                : "展开活动面板"
          }
          onClick={() => expand(!compact && !expanded)}
        >
          <span />
          {compact && <strong>{active ? "活动详情" : "活动列表"}</strong>}
        </button>
        <header>
          <h1>
            <img src="/logo.svg" alt="" />
            ReCity<em>活动地图</em>
          </h1>
          <button
            className="shareActivity"
            aria-label="活动投稿与场馆认领"
            title="活动投稿与场馆认领"
            onClick={() => toggle("contribute")}
          >
            <PlusCircle />
            投稿
          </button>
          <div className="chooser">
            <button
              aria-expanded={menu === "city"}
              onClick={() => toggle(menu === "city" ? "" : "city")}
            >
              <MapPin />
              {cities[city]}
              <ChevronDown />
            </button>
            {menu === "city" && (
              <div className="popup surface">
                {(["bj", "dl"] as City[]).map((c) => (
                  <button key={c} onClick={() => setCity(c)}>
                    {cities[c]}
                    {c === city && <Check />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </header>
        <section className="filters">
          <label className="search">
            <Search />
            <input
              type="search"
              placeholder="搜索活动、场馆或地点"
              aria-label="搜索活动、场馆或地点"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="conditions">
            <div className="chooser">
              <button
                aria-expanded={menu === "date"}
                className={when !== "全部日期" ? "selected" : ""}
                onClick={() => toggle(menu === "date" ? "" : "date")}
              >
                <CalendarDays />
                {when === "选择日期" ? short(date) : when}
                <ChevronDown />
              </button>
              {menu === "date" && (
                <div className="popup surface calendar">
                  <div className="weekline">
                    {Array.from({ length: 7 }, (_, i) => {
                      const d = plus(today, i),
                        count = (feed?.items || []).filter(
                          (e) =>
                            e.city === city &&
                            (!kind || kind === e.kind) &&
                            (!free || e.price === "免费") &&
                            (!channel || sources(e).includes(channel)) &&
                            (!savedOnly || saved.includes(e.id)) &&
                            matchesDay(e, today, "选择日期", d) &&
                            matchesQuery(e, query),
                        ).length;
                      return (
                        <button
                          title={d + " · " + count + " 项"}
                          key={d}
                          aria-label={d + "，" + count + " 项活动"}
                          aria-pressed={when === "选择日期" && date === d}
                          onClick={() => {
                            setDate(d);
                            period("选择日期");
                            toggle("");
                          }}
                        >
                          <small>
                            {i === 0
                              ? "今"
                              : "日一二三四五六"[new Date(d).getUTCDay()]}
                          </small>
                          <strong>{Number(d.slice(8))}</strong>
                          <small>{count}项</small>
                        </button>
                      );
                    })}
                  </div>
                  {periods.slice(0, -1).map((p) => (
                    <button
                      key={p}
                      onClick={() => {
                        period(p);
                        toggle("");
                      }}
                    >
                      {p}
                      {p === when && <Check />}
                    </button>
                  ))}
                  <label>
                    选择日期
                    <input
                      type="date"
                      value={when === "选择日期" ? date : ""}
                      onChange={(e) => {
                        if (e.target.value) {
                          setDate(e.target.value);
                          period("选择日期");
                          toggle("");
                        }
                      }}
                    />
                  </label>
                </div>
              )}
            </div>
            <button aria-pressed={free} onClick={() => setFree(!free)}>
              <Ticket />
              免费
            </button>
            <button
              aria-pressed={savedOnly}
              onClick={() => setSavedOnly(!savedOnly)}
            >
              <Heart />
              收藏
            </button>
          </div>
        </section>
        <div className="scroller" hidden={!!active}>
          <div className="count">
            <h2>
              {nearby
                ? "附近活动"
                : savedOnly
                  ? "我的收藏"
                  : when === "全部日期"
                    ? "近期活动"
                    : "活动列表"}
              <span aria-live="polite">{items.length}</span>
            </h2>
            {nearby ? (
              <button onClick={() => setNearby(undefined)}>
                <ArrowLeft />
                返回全部
              </button>
            ) : (
              <>
                <div className="chooser channels">
                  <button
                    aria-expanded={menu === "source"}
                    onClick={() => toggle(menu === "source" ? "" : "source")}
                  >
                    {channel || "全部来源"}
                    <ChevronDown />
                  </button>
                  {menu === "source" && (
                    <div className="popup surface">
                      {[undefined, ...channels].map((c) => (
                        <button
                          key={c || "all"}
                          aria-pressed={channel === c}
                          onClick={() => {
                            setChannel(c);
                            toggle("");
                          }}
                        >
                          {c || "全部来源"}
                          <span>
                            {
                              filteredItems.filter(
                                (e) => !c || sources(e).includes(c),
                              ).length
                            }
                          </span>
                        </button>
                      ))}
                      <small>同一活动可以有多个来源</small>
                    </div>
                  )}
                </div>
                {filtered && (
                  <button aria-label="重置筛选" onClick={clear}>
                    重置
                  </button>
                )}
              </>
            )}
            <button
              className="mobile"
              aria-label={expanded ? "收起列表" : "展开列表"}
              onClick={() => expand(!expanded)}
            >
              {expanded ? (
                <>
                  <MapIcon />
                  地图
                </>
              ) : (
                <>
                  <List />
                  列表
                </>
              )}
            </button>
          </div>
          <div ref={list} className="rows">
            {items.map((e) => (
              <article
                key={e.id}
                onMouseEnter={() => highlight(e.id)}
                onMouseLeave={() => highlight("")}
              >
                <button className="entry" onClick={() => select(e)}>
                  <ListPoster event={e} />
                  <div>
                    <div className="meta">
                      <span style={{ color: symbols[e.kind].ink }}>
                        {e.kind}
                      </span>
                      {e.price && <small>{e.price}</small>}
                    </div>
                    <h3>{e.title}</h3>
                    <p>
                      <CalendarDays />
                      {range(e)}
                      {e.recurring ? " · 周期活动" : ""}
                    </p>
                    <p>
                      <MapPin />
                      {e.venue}
                    </p>
                  </div>
                </button>
                {heart(e)}
              </article>
            ))}
            {!items.length && (
              <div className="empty">
                <MapPinned />
                {err
                  ? "活动加载失败"
                  : !feed
                    ? "正在读取活动…"
                    : savedOnly
                      ? "没有符合条件的收藏"
                      : channel === "小红书" &&
                          !feed.items.some(
                            (e) =>
                              e.city === city && sources(e).includes(channel),
                          )
                        ? "本市暂无已核实的小红书活动"
                        : "这段时间没有匹配的活动"}
                {err ? (
                  <button onClick={() => location.reload()}>重新加载</button>
                ) : (
                  feed &&
                  (filtered ? (
                    <button onClick={clear}>查看近期活动</button>
                  ) : (
                    <button
                      onClick={() => {
                        setDate(feed.updated);
                        period("选择日期");
                      }}
                    >
                      回看 {feed.updated} 的活动
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
        {active && (
          <section className="sheet" key={active.id}>
            <div className="back">
              <button onClick={() => choose(undefined)}>
                <ArrowLeft />
                活动列表
              </button>
              {heart(active)}
            </div>
            <div className="detail-title">
              <Poster event={active} />
              <div>
                <strong style={{ color: symbols[active.kind].ink }}>
                  {active.kind}
                </strong>
                <h2>{active.title}</h2>
              </div>
            </div>
            <div className="facts">
              <p>
                <CalendarDays />
                {range(active, true)}
                {active.end < today ? " · 已结束" : ""}
              </p>
              <p>
                <MapPin />
                {cities[city]} · {active.venue}
              </p>
              <p>
                <Ticket />
                {active.price || "费用请查主办方公告"}
              </p>
            </div>
            <p className="intro">{active.desc}</p>
            {active.slots && (
              <div className="schedule">
                {active.recurring && (
                  <p>按周期推算，临时调整以主办方通知为准</p>
                )}
                {active.rangeUntil && (
                  <p>{short(active.rangeUntil)} 及之前的场次请查看原文</p>
                )}
                {Object.entries(active.slots)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([day, times]) => (
                    <div
                      key={day}
                      className={
                        day === (when === "选择日期" ? date : today)
                          ? "current"
                          : ""
                      }
                    >
                      <strong>{short(day)}</strong>
                      <div>
                        {times.map((t) => (
                          <div key={t}>{t}</div>
                        ))}
                      </div>
                    </div>
                  ))}
                {active.rangeFrom && (
                  <p>
                    {short(active.rangeFrom)}{" "}
                    起为主办方公布的档期，具体场次请查看原文
                  </p>
                )}
              </div>
            )}
            {[active, ...(active.refs || [])].map((ref) => (
              <a
                className="source"
                key={ref.url}
                href={ref.url}
                target="_blank"
                rel="noreferrer"
              >
                来源 · {ref.source}
                <ArrowUpRight />
              </a>
            ))}
            <a
              className="directions"
              href={
                "https://uri.amap.com/search?keyword=" +
                encodeURIComponent(cities[city] + active.venue) +
                "&city=" +
                encodeURIComponent(cities[city])
              }
              target="_blank"
              rel="noreferrer"
            >
              <MapPinned />
              在高德地图查看场馆
              <ArrowUpRight />
            </a>
          </section>
        )}
        <footer>
          <button onClick={() => toggle("info")}>
            <Info />
            数据说明
          </button>
        </footer>
      </aside>
      {menu === "contribute" && (
        <Contribute city={city} feed={feed} close={() => toggle("")} />
      )}
      {menu && <div className="shade" onPointerDown={() => toggle("")} />}
      {menu === "info" && (
        <div role="dialog" aria-label="数据说明" className="info surface">
          <button title="关闭说明" onClick={() => toggle("")}>
            <X />
          </button>
          <h2>活动与地图</h2>
          <p>
            收录截至 {feed?.updated}{" "}
            的活动快照。来源包括公众号原文与转载、小红书笔记、抖音预告和公开日历。详情可查看各条出处，部分原文需要在对应应用中打开。
          </p>
          <p>
            日期按北京时间计算。有场次表时按场次筛选，其余展示公布的档期，具体场次、临时闭馆和余票请查详情中的来源链接。免费筛选只包含已标注免费的活动。
          </p>
          <p>
            街道和水系取自
            OpenStreetMap。建筑、车流和封面为示意，标记位置为场馆附近。收藏仅保存在当前浏览器。
          </p>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
