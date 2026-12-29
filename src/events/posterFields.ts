import { chinaDay, type Kind } from "./data";

export function posterFields(
  input: string,
  places: string[],
  today = chinaDay(),
) {
  const lines = input
    .trim()
    .split(/\n+/)
    .map((s) =>
      s.trim().replace(/([\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g, "$1"),
    )
    .filter(Boolean);
  const text = lines
    .join("\n")
    .normalize("NFKC")
    .replace(/(\d)\s+(?=[年月日:])/g, "$1")
    .replace(/([年月:])\s+(?=\d)/g, "$1");
  const dates = [
    ...text.matchAll(
      /(?<!\d)(?:(20\d\d)[年./-])?(\d{1,2})[月./-](\d{1,2})(?!\d)日?/g,
    ),
  ];
  const parse = (match: RegExpMatchArray | undefined, ref: string) => {
    if (!match) return "";
    let year = Number(match[1] || ref.slice(0, 4));
    if (!match[1] && ref.slice(5, 7) === "12" && Number(match[2]) < 3) year++;
    const iso = [
      year,
      match[2].padStart(2, "0"),
      match[3].padStart(2, "0"),
    ].join("-");
    return Number.isFinite(Date.parse(iso)) &&
      new Date(iso).toISOString().slice(0, 10) === iso
      ? iso
      : "";
  };
  const start = parse(dates[0], today);
  const time = text.match(/(?:^|\D)([01]?\d|2[0-3]):([0-5]\d)/);
  const venue =
    [...places]
      .sort((a, b) => b.length - a.length)
      .find((v) => text.replace(/\s/g, "").includes(v.replace(/\s/g, ""))) ||
    text.match(/(?:场馆|地址|地点|场地)\s*:?\s*([^\n]+)/)?.[1] ||
    "";
  const price =
    text.match(
      /免费(?:入场|开放)?|(?:¥\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*元)起?/,
    )?.[0] || "";
  const kind: Kind = /市集|赶集|集市/.test(text)
    ? "市集"
    : /展览|画展|美术展|摄影展|特展/.test(text)
      ? "展览"
      : /音乐会|脱口秀|剧场|歌剧|演出|演唱/.test(text)
        ? "演出"
        : /节庆|灯会|新年|万圣节/.test(text)
          ? "节庆"
          : /户外|徒步|骑行/.test(text)
            ? "户外"
            : "体验";
  return {
    title: lines[0]?.slice(0, 120) || "",
    start,
    end: parse(dates[1], start || today),
    venue: venue.slice(0, 100),
    time: time ? time[1].padStart(2, "0") + ":" + time[2] : "",
    price: price.includes("免费") ? "免费" : price,
    kind,
    url: text.match(/https:\/\/[^\s，。]+/)?.[0] || "",
  };
}
export async function recognize(file: File, progress: (s: string) => void) {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const base = location.origin + "/events/ocr/";
  const worker = await createWorker("chi_sim", OEM.LSTM_ONLY, {
    langPath: base,
    workerPath: base + "worker.min.js",
    corePath: base + "tesseract-core-lstm.wasm.js",
    logger: (m) => {
      if (m.status === "recognizing text")
        progress("正在读海报 " + Math.round(m.progress * 100) + "%");
    },
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    return (await worker.recognize(file)).data.text;
  } finally {
    await worker.terminate();
  }
}
