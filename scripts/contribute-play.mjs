import { chromium } from "playwright";
import assert from "node:assert/strict";
import worker from "../worker/index.mjs";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1340, height: 850 } });
await page.clock.setFixedTime(new Date("2026-12-29T12:00:00+08:00"));
page.on("pageerror", (e) => console.log(e.message));
page.on("console", (m) => {
  if (m.type() === "error") console.log(m.text().slice(0, 160));
});
const root = process.env.EVENT_URL || "http://127.0.0.1:5173/";
const shot = async (name) => {
  await page.waitForTimeout(850);
  await page.screenshot({ path: ".cache/" + name + ".jpg", quality: 90 });
};
const btn = (name) => page.getByRole("button", { name, exact: true });
try {
  const items = [];
  await page.route("**/api/inbox", async (route) => {
    const r = route.request();
    const req = new Request(r.url(), {
      method: "POST",
      headers: r.headers(),
      body: r.postData(),
    });
    assert.ok(!("copy" in r.postDataJSON()));
    const res = await worker.fetch(req, {
      DB: {
        prepare: () => ({
          bind: (...params) => ({ run: async () => items.push(params) }),
        }),
      },
    });
    await route.fulfill({ status: res.status, json: await res.json() });
  });
  await page.goto(root);
  await page.waitForSelector(".marker:visible");
  assert.equal(await page.locator(".lighting,.popsite").count(), 0);
  await page.waitForFunction(
    () => document.querySelector(".map>img")?.naturalWidth > 0,
  );
  await shot("roads-bj");
  await btn("北京").click();
  await btn("大理").click();
  await page.locator(".town:visible").first().waitFor();
  await shot("roads-dl");
  await page.setViewportSize({ width: 390, height: 844 });
  await btn("全部日期").click();
  await shot("new-dates");
  await page.locator(".weekline button").nth(3).click();
  await btn("重置筛选").click();
  await btn("活动投稿与场馆认领").click();
  await shot("new-form");
  const data = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 950;
    c.height = 460;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 950, 460);
    ctx.fillStyle = "black";
    ctx.font = "52px Microsoft YaHei";
    ["新年音乐会", "2027年1月2日", "地点：大理州图书馆", "免费入场"].forEach(
      (v, i) => ctx.fillText(v, 60, 90 + i * 100),
    );
    return c.toDataURL().split(",")[1];
  });
  await page.locator("input[type=file]").setInputFiles({
    name: "sample.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  });
  await page.waitForFunction(
    () => document.querySelector("output")?.textContent?.includes("已提取"),
    null,
    { timeout: 40000 },
  );
  console.log("OCR", await page.locator("[name=copy]").inputValue());
  const field = (n) => page.locator("[name=" + n + "]");
  assert.equal(await field("start").inputValue(), "2027-01-02");
  assert.equal(await field("venue").inputValue(), "大理州图书馆");
  await field("url").fill("https://example.com/events");
  await btn("提交活动").click();
  await btn("回到地图").click();
  await btn("活动投稿与场馆认领").click();
  await btn("场馆认领").click();
  await field("label").fill("测试机构");
  await field("venue").fill("示例");
  await field("contact").fill("test@example.com");
  await field("url").fill("https://example.com/claim");
  await btn("提交认领").click();
  await btn("回到地图").click();
  assert.deepEqual(
    items.map((i) => i[1]),
    ["event", "claim"],
  );
  console.log("Interaction and privacy checks passed");
} finally {
  await browser.close();
}
