import { test, expect } from "@playwright/test";

test("real visualizer error can be explained by the real Groq tutor", async ({
  page,
}) => {
  test.skip(
    process.env.RUN_LIVE_GROQ_TESTS !== "1",
    "Requires Docker, API, worker and configured Groq; uses one provider request",
  );
  test.setTimeout(90000);
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", { name: "Practice lab", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Python code editor" });
  await expect(editor).toBeVisible();
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await editor.pressSequentially("print(missing)");
  const tutor = page.getByRole("region", { name: "AI tutor", exact: true });
  await expect(
    tutor.getByRole("button", { name: "Explain my error", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Visualize this code", exact: true })
    .click();
  await expect(
    tutor.getByRole("button", { name: "Explain my error", exact: true }),
  ).toBeEnabled({ timeout: 35000 });
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/tutor/hint") &&
      response.request().method() === "POST",
    { timeout: 30000 },
  );
  await tutor
    .getByRole("button", { name: "Explain my error", exact: true })
    .click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  const answer = await response.json();
  await expect(tutor.getByText(answer.concept, { exact: true })).toBeVisible();
  await expect(tutor.getByText(answer.hint, { exact: true })).toBeVisible();
});
