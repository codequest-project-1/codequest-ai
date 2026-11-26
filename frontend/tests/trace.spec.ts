import { test, expect } from "@playwright/test";
const challenge = {
  id: "variables",
  title: "Collect the bonus",
  task: "Add a bonus.",
  starter: "score = 10\nscore = score + 5\nprint(score)",
  expected: "15",
  hints: ["Think about score."],
};
test.beforeEach(async ({ page }) => {
  await page.route("**/api/practice/challenges", (route) =>
    route.fulfill({ json: [challenge] }),
  );
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", { name: "Practice lab", exact: true }).click();
});

test("step through actual-shaped snapshots, replay, and clear trace on editor changes", async ({
  page,
}) => {
  await page.route("**/api/practice/trace", async (route) => {
    expect(route.request().postDataJSON().code).toBe(challenge.starter);
    await route.fulfill({
      json: {
        status: "ok",
        message: "Program finished.",
        error: "",
        stdout: "15\n",
        frames: [
          {
            line: 1,
            variables: { score: "10" },
            changed: ["score"],
            stdout: "",
            explanation: "Stored score = 10.",
          },
          {
            line: 2,
            variables: { score: "15" },
            changed: ["score"],
            stdout: "",
            explanation: "Stored score = 15.",
          },
          {
            line: 3,
            variables: { score: "15" },
            changed: [],
            stdout: "15\n",
            explanation: "Printed score.",
          },
        ],
      },
    });
  });
  const panel = page.getByRole("region", {
    name: "Execution visualizer",
    exact: true,
  });
  await panel
    .getByRole("button", { name: "Visualize this code", exact: true })
    .click();
  await expect(
    panel.getByText("Step 1 of 3 · Line 1", { exact: true }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Next step", exact: true }).click();
  await expect(
    panel.getByText("Stored score = 15.", { exact: true }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Play trace", exact: true }).click();
  await expect(
    panel.getByText("Step 3 of 3 · Line 3", { exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Next step", exact: true }),
  ).toBeDisabled();
  await panel
    .getByRole("button", { name: "Restart trace", exact: true })
    .click();
  await expect(
    panel.getByText("Step 1 of 3 · Line 1", { exact: true }),
  ).toBeVisible();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: `test-results/trace-${width}.png`,
      fullPage: true,
    });
  }
  const editor = page.getByRole("textbox", { name: "Python code editor" });
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await editor.pressSequentially("print(1)");
  await expect(
    panel.getByText("Step 1 of 3 · Line 1", { exact: true }),
  ).toHaveCount(0);
  await expect(
    panel.getByRole("button", { name: "Visualize this code", exact: true }),
  ).toBeEnabled();
});

test("unsupported features and runtime failures are explained without fabricated snapshots", async ({
  page,
}) => {
  await page.route("**/api/practice/trace", (route) =>
    route.fulfill({
      json: {
        status: "unsupported",
        frames: [],
        message: "FunctionDef is not supported yet.",
        stdout: "",
        error: "",
      },
    }),
  );
  const panel = page.getByRole("region", {
    name: "Execution visualizer",
    exact: true,
  });
  await panel
    .getByRole("button", { name: "Visualize this code", exact: true })
    .click();
  await expect(panel.getByRole("status")).toContainText(
    "FunctionDef is not supported yet",
  );
  await expect(
    panel.getByRole("button", { name: "Next step", exact: true }),
  ).toHaveCount(0);
  await page.route("**/api/practice/trace", (route) =>
    route.fulfill({
      status: 503,
      json: { detail: "Execution worker is offline." },
    }),
  );
  await panel
    .getByRole("button", { name: "Generate new trace", exact: true })
    .click();
  await expect(panel.getByRole("alert")).toContainText(
    "Execution worker is offline",
  );
});
