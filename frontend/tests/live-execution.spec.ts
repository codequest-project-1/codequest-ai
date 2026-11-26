import { test, expect } from "@playwright/test";

test("real while visualization shows each condition, countdown and final output",async({page})=>{
  test.skip(process.env.RUN_LIVE_EXECUTION_TESTS!=="1","Requires Docker/API/worker");
  test.setTimeout(60000);
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  await page.getByLabel("Choose a challenge",{exact:true}).selectOption("while-loops");
  const editor=page.getByRole("textbox",{name:"Python code editor"});
  await expect(editor).toBeVisible();
  await page.getByRole("button",{name:"Show correct code",exact:true}).click();
  await page.getByRole("button",{name:"Use solution in editor",exact:true}).click();
  const panel=page.getByRole("region",{name:"Execution visualizer",exact:true});
  await panel.getByRole("button",{name:"Visualize this code",exact:true}).click();
  await expect(panel.getByText("Step 1 of 12 · Line 1",{exact:true})).toBeVisible({timeout:35000});
  const next=panel.getByRole("button",{name:"Next step",exact:true});
  await next.click();
  await expect(panel.getByText("The while condition is True; Python enters the loop body.",{exact:true})).toBeVisible();
  for(let step=2;step<11;step++)await next.click();
  await expect(panel.getByText("The while condition is False; the loop finishes without another repetition.",{exact:true})).toBeVisible();
  await next.click();
  await expect(panel.getByText("Step 12 of 12 · Line 5",{exact:true})).toBeVisible();
  await expect(panel.locator("pre").last()).toContainText("Go!");
  await expect(next).toBeDisabled();
  await page.screenshot({path:"test-results/live-while-trace.png",fullPage:true});
});

test("real Docker trace shows variable states and rejects unsupported code", async ({
  page,
}) => {
  test.skip(
    process.env.RUN_LIVE_EXECUTION_TESTS !== "1",
    "Requires configured local Docker runner",
  );
  test.setTimeout(60000);
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", { name: "Practice lab", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Python code editor" });
  await expect(editor).toBeVisible();
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await editor.pressSequentially("score = 10\nscore = score + 5\nprint(score)");
  const panel = page.getByRole("region", {
    name: "Execution visualizer",
    exact: true,
  });
  await panel
    .getByRole("button", { name: "Visualize this code", exact: true })
    .click();
  await expect(
    panel.getByText("Step 1 of 3 · Line 1", { exact: true }),
  ).toBeVisible({ timeout: 20000 });
  await expect(panel.getByText("10", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Next step", exact: true }).click();
  await expect(panel.getByText("15", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Next step", exact: true }).click();
  await expect(
    panel.getByText("Step 3 of 3 · Line 3", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/live-trace.png",
    fullPage: true,
  });
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await editor.pressSequentially("import os");
  await panel
    .getByRole("button", { name: "Visualize this code", exact: true })
    .click();
  await expect(panel.getByRole("status")).toContainText("not supported yet", {
    timeout: 20000,
  });
});

test("real three-case checker accepts a reference and rejects a constant answer",async({page})=>{
  test.skip(process.env.RUN_LIVE_EXECUTION_TESTS!=="1","Requires Docker/API/worker");
  test.setTimeout(60000);
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  await page.getByLabel("Choose a challenge",{exact:true}).selectOption("variables");
  await page.getByRole("button",{name:"Show correct code",exact:true}).click();
  await page.getByRole("button",{name:"Use solution in editor",exact:true}).click();
  await page.getByRole("button",{name:"Check code",exact:true}).click();
  await expect(page.getByRole("heading",{name:"All 3 checks passed",exact:true})).toBeVisible({timeout:35000});
  const editor=page.getByRole("textbox",{name:"Python code editor"});
  await editor.focus(); await editor.press("ControlOrMeta+a"); await editor.pressSequentially("score = 10\nprint(15)");
  await page.getByRole("button",{name:"Check code",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Case 2 · Try again",exact:true})).toBeVisible({timeout:35000});
});

test("real editor submission runs in Docker and returns Python feedback", async ({
  page,
}) => {
  test.skip(
    process.env.RUN_LIVE_EXECUTION_TESTS !== "1",
    "Requires the configured local Docker worker and API",
  );
  test.setTimeout(60000);
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", { name: "Practice lab", exact: true }).click();
  await page.getByLabel("Choose a challenge", {exact:true}).selectOption("variables");
  const editor = page.getByRole("textbox", { name: "Python code editor" });
  await expect(editor).toBeVisible();
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await editor.pressSequentially("score = 10\nscore = score + 5\nprint(score)");
  await page.getByRole("button", { name: "Run code", exact: true }).click();
  await expect(page.getByText("Output matched", { exact: true })).toBeVisible({
    timeout: 20000,
  });
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await editor.pressSequentially("print(missing)");
  await page.getByRole("button", { name: "Run code", exact: true }).click();
  await expect(
    page.getByText("Python could not find a name.", { exact: false }),
  ).toBeVisible({ timeout: 20000 });
  await page.screenshot({
    path: "test-results/live-python-error.png",
    fullPage: true,
  });
});
