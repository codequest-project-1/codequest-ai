import { test, expect } from "@playwright/test";
import { lessons } from "../src/data/lessons";

test("complete the course with retries, revisit and refresh persistence", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.goto("http://127.0.0.1:5173");
  await page
    .getByRole("button", { name: "Continue learning", exact: true })
    .click();
  for (const lesson of lessons) {
    await expect(
      page.getByRole("heading", { name: lesson.title, exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button",{name:"3 · Write code",exact:true})).toBeDisabled();
    await page
      .getByRole("button", { name: "I have read this", exact: false })
      .click();
    const cards = page.locator("article").filter({
      has: page.getByRole("button", { name: "Check answer", exact: true }),
    });
    for (const [i, question] of lesson.questions.entries()) {
      const card = cards.nth(i);
      await expect(
        card.getByRole("button", { name: "Check answer", exact: true }),
      ).toBeDisabled();
      await card
        .getByRole("button", { name: "Need a hint?", exact: true })
        .click();
      await expect(
        card.getByText(`Hint: ${question.hint}`, { exact: true }),
      ).toBeVisible();
      await card
        .getByRole("radio")
        .nth((question.correct + 1) % question.options.length)
        .check();
      await card
        .getByRole("button", { name: "Check answer", exact: true })
        .click();
      await expect(card.getByRole("status")).toContainText("Not quite");
      await card.getByRole("radio").nth(question.correct).check();
      await card
        .getByRole("button", { name: "Check answer", exact: true })
        .click();
      await expect(card.getByRole("status")).toContainText(
        question.explanation,
      );
      await card
        .getByRole("button", { name: "Check answer", exact: true })
        .click();
    }
    await expect(
      page.getByRole("heading", {
        name: "Mission complete. Well done!",
        exact: true,
      }),
    ).toBeVisible();
    await page.getByRole("button",{name:"Continue to coding",exact:true}).click();
    await expect(page.getByRole("button",{name:"3 · Write code",exact:true})).toHaveAttribute("aria-pressed","true");
    const exercises=page.getByLabel("Choose a challenge",{exact:true});
    await expect(exercises.locator("option")).toHaveCount(2);
    await expect(exercises).toHaveValue(lesson.id);
    await expect(page.getByRole("textbox",{name:"Python code editor"})).toBeVisible();
    await expect(page.getByText("Question 1 of 2",{exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Next question",exact:true}).click();
    await expect(page.getByText("Question 2 of 2",{exact:true})).toBeVisible();
    if(lesson === lessons[0]){
      for(const width of [390,1440]){
        await page.setViewportSize({width,height:1000});
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
        await page.screenshot({path:`test-results/chapter-coding-${width}.png`,fullPage:true});
      }
    }
    await page
      .getByRole("button", {
        name: lesson.id === lessons.at(-1)!.id ? "Back to learning path" : "Next mission",
        exact: true,
      })
      .click();
  }
  await expect(page.getByText("12/12 complete", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", {name:"Learning path",exact:true}).click();
  await expect(page.getByText("12/12 complete", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Review mission", exact: true }),
  ).toHaveCount(12);
});

test("skipping reading prevents completion; storage corruption recovers", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:5173");
  await page.evaluate(() =>
    localStorage.setItem("codequest.progress.v2", "broken-json"),
  );
  await page.reload();
  await expect(page.getByRole("region", {name:"Rewards and badges",exact:true})).toContainText("Level 1 · 0 XP");
  await page
    .getByRole("button", { name: "Continue learning", exact: true })
    .click();
  await page
    .getByRole("button", { name: "2 · Checkpoint", exact: true })
    .click();
  for (const [i, q] of lessons[0].questions.entries()) {
    const card = page
      .locator("article")
      .filter({
        has: page.getByRole("button", { name: "Check answer", exact: true }),
      })
      .nth(i);
    await card.getByRole("radio").nth(q.correct).check();
    await card
      .getByRole("button", { name: "Check answer", exact: true })
      .click();
  }
  await expect(
    page.getByRole("heading", { name: "Complete the mission", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "1 · Learn & explore", exact: true })
    .click();
  await page
    .getByRole("button", { name: "I have read this", exact: false })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Mission complete. Well done!",
      exact: true,
    }),
  ).toBeVisible();
});

test("responsive dashboard and lesson expose live visualization", async ({
  page,
}) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("http://127.0.0.1:5173");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: `test-results/dashboard-${width}.png`,
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Continue learning", exact: true })
      .click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: `test-results/lesson-${width}.png`,
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Visualize code", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Visualize this code", exact: true }),
    ).toBeVisible();
  }
});
