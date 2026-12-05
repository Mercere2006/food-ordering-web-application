import assert from "node:assert/strict";
import test from "node:test";
import { formatOrderNumber, parseOrderNumber, statusLabel } from "../components/order-tracker.tsx";
import * as tracker from "../components/order-tracker.tsx";

test("keeps multiple browser orders, including the previous latest order", () => {
  assert.equal(typeof tracker.getOrderReceipts, "function");
  const values = new Map([["food-ordering-last-order-v1", JSON.stringify({ orderNumber: 1, trackCode: "aB3dE5gH7jK9" })]]);
  globalThis.window = { localStorage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) } };
  try {
    tracker.saveOrderReceipt({ orderNumber: 2, trackCode: "bB3dE5gH7jK9" });
    tracker.saveOrderReceipt({ orderNumber: 2, trackCode: "bB3dE5gH7jK9" });
    assert.deepEqual(tracker.getOrderReceipts(), [
      { orderNumber: 2, trackCode: "bB3dE5gH7jK9" },
      { orderNumber: 1, trackCode: "aB3dE5gH7jK9" },
    ]);
  } finally { delete globalThis.window; }
});

test("accepts a displayed order number or digits and rejects invalid ids", () => {
  assert.equal(parseOrderNumber("#ORD-003"), 3);
  assert.equal(parseOrderNumber("ord-003"), 3);
  assert.equal(parseOrderNumber(" 3 "), 3);
  assert.equal(parseOrderNumber("#ORD-1000"), 1000);
  assert.equal(parseOrderNumber("#ORD-000"), null);
  assert.equal(parseOrderNumber("#ORD-4294967296"), null);
  assert.equal(parseOrderNumber("#ORD-1abc"), null);
  assert.equal(parseOrderNumber(null), null);
});

test("formats order numbers consistently without truncating large ids", () => {
  assert.equal(formatOrderNumber(1), "#ORD-001");
  assert.equal(formatOrderNumber(12), "#ORD-012");
  assert.equal(formatOrderNumber(1000), "#ORD-1000");
});

test("tracking API accepts only an exact 12-character tracking code", async () => {
  process.env.DATABASE_URL = "mysql://test@127.0.0.1:1/test";
  const routeModule = await import("../app/api/orders/track/route.ts");
  const { POST } = routeModule.POST ? routeModule : routeModule.default;
  const prismaModule = await import("../lib/prisma.ts");
  const { prisma } = prismaModule.prisma ? prismaModule : prismaModule.default;
  const original = prisma.order.findUnique;
  prisma.order.findUnique = async () => null;
  try {
    const byNumber = await POST(new Request("http://localhost/api/orders/track", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderNumber: 1 }),
    }));
    assert.equal(byNumber.status, 400, "an order number alone must not reveal another customer's order");
    async function status(trackCode) {
      const response = await POST(new Request("http://localhost/api/orders/track", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trackCode }),
      }));
      return response.status;
    }
    assert.equal(await status("aB3dE5gH7jK9"), 404);
    for (const invalid of ["short", "aB3dE5gH7jK!", " aB3dE5gH7jK9", null]) {
      assert.equal(await status(invalid), 400);
    }
  } finally {
    prisma.order.findUnique = original;
  }
});

test("gives each supported order status a customer-facing label", () => {
  assert.equal(statusLabel("pending"), "รอดำเนินการ");
  assert.equal(statusLabel("preparing"), "กำลังเตรียมอาหาร");
  assert.equal(statusLabel("ready"), "พร้อมรับอาหาร");
  assert.equal(statusLabel("completed"), "รับอาหารแล้ว");
});
