import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error The Worker is a plain ES module.
import worker from "../worker/index.mjs";

const endpoint = "https://map.example.org/api/inbox";
const event = {
  city: "dl",
  type: "event",
  title: "周末读书会",
  kind: "体验",
  venue: "大理州图书馆",
  url: "https://example.org/book-club",
  start: "2026-12-27",
  end: "2027-01-17",
  time: "10:00",
  weekly: true,
  contact: "private@example.org",
};

function inbox() {
  const rows: string[][] = [];
  const env = {
    DB: {
      prepare: () => ({
        bind: (...values: string[]) => ({ run: async () => rows.push(values) }),
      }),
    },
  };
  return {
    rows,
    post: (data: object, origin = new URL(endpoint).origin) =>
      worker.fetch(
        new Request(endpoint, {
          method: "POST",
          headers: { origin, "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }),
        env,
      ),
  };
}

test("Weekly submissions keep contact separate from the public fields", async () => {
  const { post, rows } = inbox();
  const response = await post({ ...event, copy: "private draft" });
  assert.equal(response.status, 201);
  const receipt = await response.json();
  assert.deepEqual(receipt, { id: rows[0][0], status: "pending" });
  const payload = JSON.parse(rows[0][4]);
  assert.deepEqual(payload.weekdays, [0]);
  assert.equal(payload.time, "10:00");
  assert.equal(rows[0][5], event.contact);
  assert.ok(!("contact" in payload) && !("copy" in payload));
});

test("The inbox does not list submissions or accept invalid entries", async () => {
  const { post, rows } = inbox();
  assert.equal((await worker.fetch(new Request(endpoint), {})).status, 405);
  assert.equal((await post(event, "https://outside.example.org")).status, 403);
  for (const changes of [
    { time: "" },
    { start: "2026-02-30" },
    { end: "2026-12-26" },
    { url: "javascript:void(0)" },
    { type: "claim", contact: "" },
  ]) {
    assert.equal((await post({ ...event, ...changes })).status, 400);
  }
  assert.equal(rows.length, 0);
});
