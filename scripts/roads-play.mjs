import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
await page.clock.setFixedTime(new Date("2026-12-29T12:00:00+08:00"));
page.on("pageerror", (e) => console.log(e.message));
const base = process.env.EVENT_URL || "http://127.0.0.1:5173/";
const shot = async (n) => {
  await page.waitForTimeout(1800);
  await page.screenshot({ path: ".cache/map-" + n + ".jpg", quality: 90 });
  console.log(
    n,
    await page.locator(".town:visible").allTextContents(),
    await page.locator(".roads span:visible").allTextContents(),
  );
};
try {
  await page.goto(base + "?city=dl");
  await page.waitForSelector(".roads span:visible");
  assert.equal(await page.locator(".lighting,.popsite").count(), 0);
  await shot("dl");
  assert.equal(await page.locator(".localities").count(), 0);
  assert.equal(await page.locator(".town:visible").count(), 3);
  await page.getByTitle("放大地图").tap();
  await page.waitForTimeout(500);
  await page.getByTitle("全城视角").click();
  await page.waitForTimeout(1400);
  assert.equal(await page.locator(".town:visible").count(), 3);
  await page.getByTitle("切换俯视和立体视角").click();
  await shot("dl-flat");
  assert.equal(await page.locator(".town:visible").count(), 3);
  await page.goto(base + "?city=bj");
  await page.waitForSelector(".roads span:visible");
  await shot("bj");
  await page.locator(".entry").first().click();
  assert.equal(await page.locator(".popsite,.spot").count(), 0);
  await shot("detail");
  const panel = page.locator("aside"),
    grip = page.locator(".panel-grip");
  const cd = await page.context().newCDPSession(page);
  const swipe = async (dy, from = grip) => {
    const box = await from.boundingBox();
    const y = box.y + Math.min(60, box.height / 2);
    for (let i = 0; i <= 12; i++)
      await cd.send("Input.dispatchTouchEvent", {
        type: i ? "touchMove" : "touchStart",
        touchPoints: [{ x: 180, y: y + (dy * i) / 12 }],
      });
    await cd.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await page.waitForTimeout(380);
  };
  const height = async () => Math.round((await panel.boundingBox()).height);
  const normal = await height();
  await swipe(-210, page.locator(".sheet"));
  assert.equal(await height(), 782);
  await swipe(140);
  assert.equal(await height(), normal);
  await swipe(195);
  assert.equal(await height(), 42);
  await grip.tap();
  await page.waitForTimeout(400);
  assert.equal(await height(), normal);
  await page.getByTitle("全城视角").tap();
  await page.waitForTimeout(500);
  assert.equal(await page.locator(".sheet").count(), 0);
  assert.equal(await height(), 42);
  assert.ok((await page.locator(".map").boundingBox()).height > 800);
  await swipe(-430);
  assert.equal(await height(), 782);
  await swipe(-167, page.locator(".rows"));
  assert.ok(await page.locator(".rows").evaluate((p) => p.scrollTop > 0));
  await swipe(420);
  assert.equal(await height(), 42);
  await swipe(-120);
  assert.ok((await height()) > 270 && (await height()) < 345);
  await page.getByRole("searchbox").fill("跨年");
  await page.waitForTimeout(350);
  await page.getByTitle("全城视角").tap();
  await page.waitForTimeout(350);
  assert.equal(await height(), 42);
  await grip.tap();
  await page.waitForTimeout(350);
  assert.equal(await page.getByRole("searchbox").inputValue(), "跨年");
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.waitForTimeout(350);
  assert.equal(await grip.isVisible(), false);
  await page.getByTitle("全城视角").tap();
  assert.equal(await height(), 820);
  console.log("Mobile sheet, scrolling, filters, full city and desktop OK");
} finally {
  await browser.close();
}
