import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { calculatePortionNutrition, sumMealNutrition } from "../app/lib/journal.ts";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request("http://localhost/", { headers: { accept: "text/html" } }), {
    ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
  }, { waitUntil() {}, passThroughOnException() {} });
}

test("server-renders the Forma pilot shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /<html lang="ru">/i);
  assert.match(html, /<title>Forma — путь к здоровой форме<\/title>/i);
  assert.match(html, /Ваш день,[\s\S]*по шагам\./i);
  assert.match(html, /Безопасность важнее темпа/i);
  assert.match(html, /href="\/favicon\.svg"/i);
  assert.match(html, /href="\/manifest\.webmanifest"/i);
  assert.doesNotMatch(html, /Your site is taking shape|Building your site|codex-preview/i);
});

test("pilot essentials are present in the product source", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /forma80-onboarding-complete/);
  assert.match(page, /Я понимаю границы пилота/);
  assert.match(page, /Удалить все данные/);
  assert.match(page, /Отзыв о пилоте/);
  assert.match(page, /Добавить своё блюдо/);
  assert.match(page, /customDishCalories/);
  assert.match(page, /Любимые блюда/);
  assert.match(page, /Мои продукты/);
  assert.match(page, /forma80-saved-products/);
  assert.match(page, /saveProductToLibrary/);
  assert.match(page, /Составить рецепт/);
  assert.match(page, /Мои рецепты/);
  assert.match(page, /forma80-saved-recipes/);
  assert.match(page, /saveRecipeToToday/);
  assert.match(page, /Как вы питаетесь\?/);
  assert.match(page, /Пищевая аллергия/);
  assert.match(page, /forma80-food-allergens/);
  assert.match(page, /dietProfileExclusions/);
  assert.match(page, /Аллергены в продукте/);
  assert.match(page, /Питание за день/);
  assert.match(page, /Где тренируемся\?/);
  assert.match(page, /Беречь колени/);
  assert.match(page, /gymWorkoutExercises/);
  assert.match(page, /Войти и синхронизировать/);
  assert.match(page, /fetch\("\/api\/account"/);
  assert.match(page, /fetch\("\/api\/sync"/);
  assert.match(page, /Данные хранятся локально/);
});

test("account sync API is protected and backed by D1", async () => {
  const route = await readFile(new URL("../app/api/sync/route.ts", import.meta.url), "utf8");
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  assert.match(route, /getChatGPTUser/);
  assert.match(route, /MAX_STATE_BYTES/);
  assert.match(route, /userStates/);
  assert.match(route, /export async function DELETE/);
  assert.match(schema, /user_states/);
  assert.match(schema, /stateJson/);
});

test("web app manifest uses Forma branding", async () => {
  const manifest = JSON.parse(await readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
  assert.equal(manifest.short_name, "Forma");
  assert.equal(manifest.lang, "ru");
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.some((icon) => icon.src === "/app-icon.svg"));
});

test("calculates nutrition for a custom dish portion", () => {
  assert.deepEqual(calculatePortionNutrition(250, 180, 8), { calories: 450, protein: 20 });
  assert.deepEqual(calculatePortionNutrition(135, 127.5, 0), { calories: 172, protein: 0 });
});

test("sums meals for the daily nutrition summary", () => {
  const base = { id: "meal", type: "lunch", title: "Блюдо", components: [], calories: 0, protein: 0 };
  assert.deepEqual(sumMealNutrition([{ ...base, calories: 450, protein: 20 }, { ...base, id: "meal-2", type: "dinner", calories: 380, protein: 28 }]), { calories: 830, protein: 48 });
});
