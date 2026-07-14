import { expect, test } from "@playwright/test";

test("packed package loads WASM and processes PCM in Vite React", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByTestId("status")).toHaveText(/^ok:\d+:\d+$/, { timeout: 15_000 });
  expect(errors).toEqual([]);
});
