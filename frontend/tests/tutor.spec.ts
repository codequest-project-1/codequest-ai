import { test, expect } from "@playwright/test";

const challenge = {
  id: "variables",
  title: "Collect the bonus",
  task: "Add a bonus and print the score.",
  starter: "score = 10\nprint(score)",
  expected: "15",
  hints: ["Update score first.", "Add the bonus before printing."],
};
test.beforeEach(async ({ page }) => {
  await page.route("**/api/practice/challenges", (route) =>
    route.fulfill({ json: [challenge] }),
  );
  await page.route("**/api/tutor/status", (route) =>
    route.fulfill({
      json: { configured: true, provider: "Groq", model: "openai/gpt-oss-20b" },
    }),
  );
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", { name: "Practice lab", exact: true }).click();
});

test("progressive AI hints use current code and clear on edits", async ({
  page,
}) => {
  const levels: number[] = [];
  await page.route("**/api/tutor/hint", async (route) => {
    const body = route.request().postDataJSON();
    levels.push(body.level);
    expect(body.code).toBe(challenge.starter);
    expect(body.execution).toBeNull();
    await route.fulfill({
      json: {
        provider: "Groq",
        model: "openai/gpt-oss-20b",
        level: body.level,
        concept: "Variable updates",
        hint: `Consider how score changes. Clue ${body.level}.`,
        next_step: "Update the stored value before printing.",
        line: 2,
      },
    });
  });
  const panel = page.getByRole("region", { name: "AI tutor", exact: true });
  await panel
    .getByRole("button", { name: "Ask AI for a hint", exact: true })
    .click();
  await expect(
    panel.getByText("Variable updates", { exact: true }),
  ).toBeVisible();
  await panel
    .getByRole("button", { name: "Get a more specific hint", exact: true })
    .click();
  await panel
    .getByRole("button", { name: "Explain the approach", exact: true })
    .click();
  await expect(
    panel.getByRole("button", {
      name: "All three hint levels explored",
      exact: true,
    }),
  ).toBeDisabled();
  expect(levels).toEqual([1, 2, 3]);
  const editor = page.getByRole("textbox", { name: "Python code editor" });
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await editor.pressSequentially("print(15)");
  await expect(
    panel.getByText("Variable updates", { exact: true }),
  ).toHaveCount(0);
  await expect(
    panel.getByRole("button", { name: "Ask AI for a hint", exact: true }),
  ).toBeEnabled();
});

test("AI error explanation sends latest run context; rate limit is visible", async ({
  page,
}) => {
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
  const panel = page.getByRole("region", { name: "AI tutor", exact: true });
  await expect(
    panel.getByRole("button", { name: "Explain my error", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Run code", exact: true }).click();
  await page.route("**/api/tutor/hint", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.mode).toBe("explain_error");
    expect(body.execution.stderr).toContain("NameError");
    await route.fulfill({
      status: 429,
      headers: { "Retry-After": "20" },
      json: {
        detail: "Groq usage limit reached. Written hints are still available.",
      },
    });
  });
  await panel
    .getByRole("button", { name: "Explain my error", exact: true })
    .click();
  await expect(panel.getByRole("alert")).toContainText("usage limit");
  await expect(
    panel.getByRole("button", { name: "Ask AI for a hint", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Show a hint", exact: true }).click();
  await expect(
    page.getByText("1. Update score first.", { exact: true }),
  ).toBeVisible();
});

test("missing key is clear and written hints still work; responsive tutor", async ({
  page,
}) => {
  await page.route("**/api/tutor/status", (route) =>
    route.fulfill({
      json: {
        configured: false,
        provider: "Groq",
        model: "openai/gpt-oss-20b",
      },
    }),
  );
  await page.getByRole("button", { name: "Home base", exact: true }).click();
  await page.getByRole("button", { name: "Practice lab", exact: true }).click();
  const panel = page.getByRole("region", { name: "AI tutor", exact: true });
  await expect(
    panel.getByText("AI setup is pending.", { exact: false }),
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Ask AI for a hint", exact: true }),
  ).toBeDisabled();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: `test-results/tutor-${width}.png`,
      fullPage: true,
    });
  }
});

test("late AI reply cannot overwrite edited code context", async ({ page }) => {
  let release!: () => void;
  let requested!: () => void;
  const requestSeen = new Promise<void>((resolve) => {
    requested = resolve;
  });
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/tutor/hint", async (route) => {
    requested();
    await hold;
    await route
      .fulfill({
        json: {
          provider: "Groq",
          level: 1,
          concept: "Old advice",
          hint: "Old code",
          next_step: "Old step",
          line: null,
        },
      })
      .catch(() => {});
  });
  const panel = page.getByRole("region", { name: "AI tutor", exact: true });
  await panel
    .getByRole("button", { name: "Ask AI for a hint", exact: true })
    .click();
  await requestSeen;
  const editor = page.getByRole("textbox", { name: "Python code editor" });
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await editor.pressSequentially("print(15)");
  release();
  await expect(
    panel.getByRole("button", { name: "Ask AI for a hint", exact: true }),
  ).toBeEnabled();
  await expect(panel.getByText("Old advice", { exact: true })).toHaveCount(0);
});

test("written first-clue fallback is labelled honestly and still allows a later AI hint",async({page})=>{
  await page.route("**/api/tutor/hint",async route=>{
    const level=route.request().postDataJSON().level;
    await route.fulfill({json:{
      level, source:level===1?"authored_fallback":"ai",
      concept:"Follow the stored value",hint:"An update must store its result before it can be displayed.",
      next_step:"Predict the value at the output line.",line:null
    }});
  });
  const panel=page.getByRole("region",{name:"AI tutor",exact:true});
  await panel.getByRole("button",{name:"Ask AI for a hint",exact:true}).click();
  await expect(panel.getByText("Written clue · Level 1",{exact:true})).toBeVisible();
  await expect(panel.getByText("Here is a written clue",{exact:false})).toBeVisible();
  await panel.getByRole("button",{name:"Get a more specific hint",exact:true}).click();
  await expect(panel.getByText("AI hint · Level 2",{exact:true})).toBeVisible();
});

test("visualizer errors enable Explain my error and code edits clear the old error", async ({
  page,
}) => {
  const panel = page.getByRole("region", { name: "AI tutor", exact: true });
  await expect(
    panel.getByText("Run code or use Visualize this code first.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Explain my error", exact: true }),
  ).toBeDisabled();
  await page.route("**/api/practice/trace", (route) =>
    route.fulfill({
      json: {
        status: "error",
        frames: [],
        message: "Python stopped.",
        stdout: "",
        error: "NameError: name 'missing' is not defined",
      },
    }),
  );
  await page
    .getByRole("button", { name: "Visualize this code", exact: true })
    .click();
  await expect(
    panel.getByRole("button", { name: "Explain my error", exact: true }),
  ).toBeEnabled();
  await expect(
    panel.getByText("An error was found in the latest execution.", {
      exact: false,
    }),
  ).toBeVisible();
  await page.route("**/api/tutor/hint", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.mode).toBe("explain_error");
    expect(body.execution.stderr).toContain("NameError");
    expect(body.execution.status).toBe("error");
    await route.fulfill({
      json: {
        provider: "Groq",
        level: 1,
        concept: "Understanding a NameError",
        hint: "Python could not find the name missing.",
        next_step: "Check the spelling of the name.",
        line: 1,
      },
    });
  });
  await panel
    .getByRole("button", { name: "Explain my error", exact: true })
    .click();
  await expect(
    panel.getByText("Understanding a NameError", { exact: true }),
  ).toBeVisible();
  const editor = page.getByRole("textbox", { name: "Python code editor" });
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await editor.pressSequentially("print(1)");
  await expect(
    panel.getByRole("button", { name: "Explain my error", exact: true }),
  ).toBeDisabled();
  await expect(
    panel.getByText("Understanding a NameError", { exact: true }),
  ).toHaveCount(0);
});

test("successful code with wrong output uses hints rather than an error explanation", async ({
  page,
}) => {
  const panel = page.getByRole("region", { name: "AI tutor", exact: true });
  await page.route("**/api/practice/run", (route) =>
    route.fulfill({
      json: { status: "ok", stdout: "10\n", stderr: "", passed: false },
    }),
  );
  await page.getByRole("button", { name: "Run code", exact: true }).click();
  await expect(
    panel.getByRole("button", { name: "Explain my error", exact: true }),
  ).toBeDisabled();
  await expect(
    panel.getByText("The latest execution has no Python error.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Ask AI for a hint", exact: true }),
  ).toBeEnabled();
});
