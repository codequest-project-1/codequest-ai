import { test, expect } from "@playwright/test";
const challenge = {
  id: "variables",
  title: "Collect the bonus",
  task: "Add a bonus.",
  starter: "score = 10\nprint(score)",
  expected: "15",
  hints: ["Add the bonus before printing."],
};
const solution = {
  challenge_id: "variables",
  title: "Collect the bonus",
  code: "score = 10\nscore = score + 5\nprint(score)\n",
  expected_output: "15",
  source: "authored_reference",
  summary: "Update score before displaying it.",
  steps: [
    { line: 1, text: "Store 10 in score." },
    { line: 2, text: "Add 5 and store 15." },
    { line: 3, text: "Display the current value." },
  ],
};

test("reveal correct code, explain it, try it and restore the learner attempt without auto-running", async ({
  page,
}) => {
  await page.route("**/api/practice/challenges", (route) =>
    route.fulfill({ json: [challenge] }),
  );
  await page.route("**/api/tutor/status", (route) =>
    route.fulfill({ json: { configured: false } }),
  );
  await page.route("**/api/practice/challenges/variables/solution", (route) =>
    route.fulfill({ json: solution }),
  );
  let runs = 0;
  await page.route("**/api/practice/run", (route) => {
    runs++;
    return route.fulfill({
      json: { status: "ok", stdout: "15", stderr: "", passed: true },
    });
  });
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", { name: "Practice lab", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Python code editor" });
  await expect(editor).toBeVisible();
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await editor.pressSequentially("print(10)");
  const panel = page.getByRole("region", {
    name: "Reference solution",
    exact: true,
  });
  await panel
    .getByRole("button", { name: "Show correct code", exact: true })
    .click();
  await expect(panel.locator("pre")).toContainText("score = score + 5");
  await expect(
    page.getByText("9/12,000 characters", { exact: false }),
  ).toBeVisible();
  await expect(
    panel.getByRole("heading", {
      name: "How this solution works",
      exact: true,
    }),
  ).toHaveCount(0);
  await panel
    .getByRole("button", { name: "Explain this code", exact: true })
    .click();
  await expect(
    panel.getByText("Add 5 and store 15.", { exact: true }),
  ).toBeVisible();
  for (const width of [390,1440]) {
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    await panel.screenshot({path:`test-results/solution-${width}.png`});
  }
  await panel
    .getByRole("button", { name: "Use solution in editor", exact: true })
    .click();
  await expect(
    page.getByText(`${solution.code.length}/12,000 characters`, {
      exact: false,
    }),
  ).toBeVisible();
  await panel
    .getByRole("button", { name: "Use solution in editor", exact: true })
    .click();
  await panel
    .getByRole("button", { name: "Restore my attempt", exact: true })
    .click();
  await expect(
    page.getByText("9/12,000 characters", { exact: false }),
  ).toBeVisible();
  expect(runs).toBe(0);
  await page.getByRole("button", { name: "Home base", exact: true }).click();
  await expect(page.getByRole("region", {name:"Rewards and badges",exact:true}).getByText("Level 1 · 0 XP", { exact: true })).toBeVisible();
});

test("reference solution loading failure offers retry", async ({ page }) => {
  await page.route("**/api/practice/challenges", (route) =>
    route.fulfill({ json: [challenge] }),
  );
  await page.route("**/api/practice/challenges/variables/solution", (route) =>
    route.fulfill({
      status: 503,
      json: { detail: "Reference service is offline." },
    }),
  );
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", { name: "Practice lab", exact: true }).click();
  const panel = page.getByRole("region", {
    name: "Reference solution",
    exact: true,
  });
  await panel
    .getByRole("button", { name: "Show correct code", exact: true })
    .click();
  await expect(panel.getByRole("alert")).toContainText("offline");
  await expect(
    panel.getByRole("button", { name: "Show correct code", exact: true }),
  ).toBeEnabled();
});
