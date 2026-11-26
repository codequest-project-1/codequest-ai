import { test, expect } from "@playwright/test";

test("missions unlock sequentially and rewards survive reload without duplication", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", {name:"Learning path",exact:true}).click();
  await expect(
    page.getByRole("button", {
      name: "Complete mission 1 to unlock",
      exact: true,
    }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Open mission", exact: true }),
  ).toHaveCount(1);
  await page.getByRole("button", {name:"Home base",exact:true}).click();
  await page
    .getByRole("button", { name: "Continue learning", exact: true })
    .click();
  await page
    .getByRole("button", { name: "I have read this", exact: false })
    .click();
  await page
    .getByRole("radio", { name: 'print("Hello")', exact: true })
    .check();
  await page
    .getByRole("button", { name: "Check answer", exact: true })
    .first()
    .click();
  await page.getByRole("radio", { name: "Python ignores it", exact: true }).check();
  await page
    .getByRole("button", { name: "Check answer", exact: true })
    .nth(1)
    .click();
  await page
    .getByRole("button", { name: "Check answer", exact: true })
    .nth(1)
    .click();
  await page.getByRole("button", { name: "Home base", exact: true }).click();
  const rewards = page.getByRole("region", {
    name: "Rewards and badges",
    exact: true,
  });
  await expect(
    rewards.getByText("Level 1 · 40 XP", { exact: true }),
  ).toBeVisible();
  await expect(rewards.getByText("Badge earned", { exact: true })).toHaveCount(
    1,
  );
  await page.getByRole("button", {name:"Learning path",exact:true}).click();
  await expect(
    page.getByRole("button", {
      name: "Complete mission 1 to unlock",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "Complete mission 2 to unlock",
      exact: true,
    }),
  ).toBeDisabled();
  await page.reload();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: `test-results/rewards-${width}.png`,
      fullPage: true,
    });
  }
  await expect(
    page
      .getByRole("region", { name: "Rewards and badges", exact: true })
      .getByText("Level 1 · 40 XP", { exact: true }),
  ).toBeVisible();
});
