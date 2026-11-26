import { test, expect } from "@playwright/test";

const challenges = [
  {
    id: "variables",
    title: "Collect the bonus",
    task: "Add 5 to score and print it.",
    starter: "score = 10\nprint(score)",
    expected: "15",
    hints: ["Update score before print.", "Add 5 with an assignment."],
  },
];
test.beforeEach(async ({ page }) => {
  await page.route("**/api/practice/challenges", (route) =>
    route.fulfill({ json: challenges }),
  );
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", { name: "Practice lab", exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Python code editor' })).toBeVisible();
});

test("editor, hints, output matching, errors and unavailable runner", async ({
  page,
}) => {
  const editor = page.getByRole('textbox', { name: 'Python code editor' });
  await editor.focus();
  await editor.press('ControlOrMeta+a');
  await editor.pressSequentially('print(15)');
  await expect(page.getByText('9/12,000 characters', {exact:false})).toBeVisible();
  await page.getByRole("button", { name: "Show a hint", exact: true }).click();
  await expect(
    page.getByText("1. Update score before print.", { exact: true }),
  ).toBeVisible();
  await page.route("**/api/practice/run", async (route) => {
    expect(route.request().postDataJSON().code).toBe("print(15)");
    await route.fulfill({
      json: { status: "ok", stdout: "15\n", stderr: "", passed: true },
    });
  });
  await page.getByRole("button", { name: "Run code", exact: true }).click();
  await expect(page.getByText("Output matched", { exact: true })).toBeVisible();
  await page.route("**/api/practice/run", (route) =>
    route.fulfill({
      json: {
        status: "error",
        stdout: "",
        stderr: "NameError: name 'score' is not defined",
        passed: false,
      },
    }),
  );
  await page.getByRole("button", { name: "Run code", exact: true }).click();
  await expect(
    page.getByText("Python could not find a name.", { exact: false }),
  ).toBeVisible();
  await page.route("**/api/practice/run", (route) =>
    route.fulfill({
      status: 503,
      json: {
        detail:
          "Execution setup required: configure the separate Docker runner.",
      },
    }),
  );
  await page.getByRole("button", { name: "Run code", exact: true }).click();
  await expect(page.getByRole("alert").filter({hasText:'Execution setup required'})).toContainText(
    "Execution setup required",
  );
});

test("practice dashboard fits mobile and desktop", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: `test-results/practice-${width}.png`,
      fullPage: true,
    });
  }
});
