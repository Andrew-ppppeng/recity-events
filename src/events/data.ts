export const cities = { bj: "北京", dl: "大理" };
export type City = keyof typeof cities;
export const kinds = ["节庆", "展览", "演出", "市集", "户外", "体验"] as const;
export type Kind = (typeof kinds)[number];
export type Activity = {
  id: string;
  city: City;
  title: string;
  kind: Kind;
  venue: string;
  lng: number;
  lat: number;
  start: string;
  end: string;
  price: string;
  desc: string;
  source: string;
  url: string;
  recurring?: boolean;
  closed?: number[];
  refs?: { source: string; url: string }[];
  slots?: Record<string, string[]>;
  rangeUntil?: string;
  rangeFrom?: string;
  aliases?: string[];
};
export type Feed = { updated: string; items: Activity[] };
export const periods = [
  "全部日期",
  "今天",
  "明天",
  "本周末",
  "近七天",
  "选择日期",
] as const;
export type Period = (typeof periods)[number];
export function chinaDay(time = Date.now()) {
  return new Date(time + 28800000).toISOString().slice(0, 10);
}
export function plus(day: string, n: number) {
  return new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10);
}
export function matchesDay(
  e: Activity,
  today: string,
  when: Period,
  day: string,
) {
  const week = new Date(today).getUTCDay(),
    offset = week ? 6 - week : 0;
  const from =
    when === "选择日期"
      ? day
      : when === "本周末"
        ? plus(today, offset)
        : when === "明天"
          ? plus(today, 1)
          : today;
  const to =
    when === "全部日期"
      ? e.end
      : when === "近七天"
        ? plus(today, 6)
        : when === "本周末" && week
          ? plus(from, 1)
          : from;
  for (
    let d = from > e.start ? from : e.start;
    d <= e.end && d <= to;
    d = plus(d, 1)
  ) {
    if (
      (!e.slots ||
        e.slots[d]?.length ||
        (e.rangeUntil && d <= e.rangeUntil) ||
        (e.rangeFrom && d >= e.rangeFrom)) &&
      !e.closed?.includes(new Date(d).getUTCDay())
    )
      return true;
  }
  return false;
}
export const short = (day: string) => day.slice(5).replace("-", ".");
export function range(e: Activity, long = false) {
  const f = (d: string) => (long ? d.replaceAll("-", ".") : short(d));
  return f(e.start) + (e.start === e.end ? "" : " – " + f(e.end));
}
export function point(e: Activity) {
  const [lng, lat] = e.city === "bj" ? [116.395, 39.926] : [100.191, 25.65];
  return [
    (e.lng - lng) * 111320 * Math.cos((lat * Math.PI) / 180),
    (lat - e.lat) * 111320,
  ] as const;
}

export const channels = [
  "微信公众号",
  "抖音",
  "小红书",
  "豆瓣同城",
  "大理社区",
  "北京文旅局",
  "场馆官网",
  "主办方投稿",
  "其他来源",
] as const;
export type Channel = (typeof channels)[number];
export function sources(e: Activity): Channel[] {
  return [
    ...new Set([
      ...([e, ...(e.refs || [])].some((r) => r.source.includes("主办方投稿"))
        ? ["主办方投稿" as const]
        : []),
      ...[e, ...(e.refs || [])].map(({ source }): Channel => {
        if (/^(中国国家博物馆|UCCA 北京)$/.test(source)) return "场馆官网";
        if (source.includes("公众号")) return "微信公众号";
        if (source.includes("苍山徒步之家")) return "大理社区";
        if (/北京市(文旅局|文化和旅游局)/.test(source)) return "北京文旅局";
        return channels.find((c) => source.includes(c)) ?? "其他来源";
      }),
    ]),
  ];
}
export function groups(items: Activity[], grid = 0) {
  const pins = new Map<string, Activity[]>();
  for (const e of items) {
    const key = grid
      ? point(e)
          .map((m) => Math.round(m / grid))
          .join(",")
      : e.lng.toFixed(3) + "," + e.lat.toFixed(3);
    if (!pins.has(key)) pins.set(key, []);
    pins.get(key)!.push(e);
  }
  return [...pins.values()].flatMap((group) =>
    group.length > (grid ? 1 : 2) ? [group] : group.map((e) => [e]),
  );
}
