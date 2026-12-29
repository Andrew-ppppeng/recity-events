const error = (message, status = 400) => Response.json({ message }, { status });
function day(s) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    !isNaN(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export function check(row) {
  if (!row || typeof row !== "object") throw Error("请填写投稿资料");
  const field = (k, n, required = false) => {
    const value = row[k] ?? "";
    if (
      typeof value !== "string" ||
      value.length > n ||
      (required && !value.trim())
    )
      throw Error("请核对必填项或文字长度");
    return value.trim();
  };
  const { city, type } = row;
  if (!["bj", "dl"].includes(city) || !["event", "claim"].includes(type))
    throw Error("请核对城市和投稿类型");
  const venue = field("venue", 100, true),
    contact = field("contact", 150, type === "claim");
  const payload = {
    city,
    venue,
    url: field("url", 2048, true),
    desc: field("desc", 1000),
    label: field("label", 80, type === "claim"),
  };
  let link;
  try {
    link = new URL(payload.url);
  } catch {}
  if (
    !link ||
    link.protocol !== "https:" ||
    link.username ||
    link.password ||
    /[\s\\]/.test(payload.url)
  )
    throw Error("请提供有效的 HTTPS 来源链接");
  if (type === "event") {
    const start = field("start", 10, true),
      end = field("end", 10) || start,
      time = field("time", 5);
    if (
      !day(start) ||
      !day(end) ||
      end < start ||
      Date.parse(end) - Date.parse(start) > 365 * 86400000
    )
      throw Error("请核对一年内的起止日期");
    if (!["户外", "演出", "展览", "市集", "节庆", "体验"].includes(row.kind))
      throw Error("请选择类别");
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
      throw Error("请核对时间");
    Object.assign(payload, {
      title: field("title", 120, true),
      kind: row.kind,
      price: field("price", 50),
      start,
      end,
    });
    if (row.weekly) {
      if (!time) throw Error("每周活动需填写开始时间");
      Object.assign(payload, { weekdays: [new Date(start).getUTCDay()], time });
    } else if (time) {
      if (start === end) payload.slots = { [start]: [time] };
      else payload.desc = "开始时间 " + time + "。" + payload.desc;
    }
  }
  return { city, type, venue, contact, payload };
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (url.pathname !== "/api/inbox") return error("未找到", 404);
    if (request.method !== "POST") return error("仅接受投稿", 405);
    if (
      request.headers.has("Origin") &&
      request.headers.get("Origin") !== url.origin
    )
      return error("请从活动地图投稿", 403);
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return error("请提交表单", 415);
    if (Number(request.headers.get("content-length")) > 24000)
      return error("内容过长", 413);
    let data;
    try {
      const text = await request.text();
      if (text.length > 12000) return error("内容过长", 413);
      data = check(JSON.parse(text));
    } catch (e) {
      return error(e instanceof SyntaxError ? "请检查表单内容" : e.message);
    }
    const { city, type, venue, contact, payload } = data;
    const id = crypto.randomUUID();
    try {
      await env.DB.prepare(
        "INSERT INTO inbox(id,type,city,venue,payload,contact) VALUES(?,?,?,?,?,?)",
      )
        .bind(id, type, city, venue, JSON.stringify(payload), contact)
        .run();
    } catch {
      return error("暂时无法保存，请稍后重试", 503);
    }
    return Response.json({ id, status: "pending" }, { status: 201 });
  },
};
