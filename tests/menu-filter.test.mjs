import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import test from "node:test";

// ทดสอบหน้าเมนูด้วยข้อมูลจำลองเท่านั้น โดยไม่เชื่อมฐานข้อมูลจริง
globalThis.AsyncLocalStorage ??= AsyncLocalStorage;
process.env.DATABASE_URL = "mysql://test@127.0.0.1:1/test";
const pageModule = await import("../app/page.tsx");
const Home = typeof pageModule.default === "function" ? pageModule.default : pageModule.default.default;
const prismaModule = await import("../lib/prisma.ts");
const prisma = prismaModule.prisma ?? prismaModule.default.prisma;
const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external.js");

function findMenu(node, searchParams) {
  if (!node || typeof node !== "object") return null;
  if (typeof node.type === "function" && node.props?.searchParams === searchParams) return node;
  for (const child of [node.props?.children].flat(Infinity)) {
    const found = findMenu(child, searchParams);
    if (found) return found;
  }
  return null;
}

test("menu filters only by an existing, single category id", async () => {
  let foodQuery;
  prisma.category.findMany = async () => [{ id: 1, name: "Rice" }, { id: 3, name: "Noodles" }];
  prisma.food.findMany = async (query) => { foodQuery = query; return []; };

  async function selected(value) {
    const searchParams = Promise.resolve({ category: value });
    const menu = findMenu(Home({ searchParams }), searchParams);
    assert.ok(menu, "menu content must receive the page search parameters");
    await workAsyncStorage.run({ forceStatic: true }, () => menu.type(menu.props));
    return foodQuery.where.categoryId ?? null;
  }

  assert.equal(await selected("3"), 3);
  for (const value of [undefined, "", "0", "-1", "1.5", "01", "2", "1abc", ["1", "3"]]) {
    assert.equal(await selected(value), null);
  }
  await prisma.$disconnect();
});
