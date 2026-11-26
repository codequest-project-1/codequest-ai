import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

async function chooseDisplayName(page:Page, alias:string) {
  await expect(page.getByRole("heading",{name:"Choose your display name",exact:true})).toBeVisible();
  await page.getByLabel("Display name",{exact:true}).fill(alias);
  await page.getByRole("button",{name:"Save display name and continue",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Small steps. Real understanding.",exact:true})).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  test.skip(
    !process.env.AUTH_TEST_API,
    "Run through scripts/test_accounts_browser.py for an isolated account database",
  );
  await page.route(/\/api\/(?:auth|community)\//, async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname + url.search;
    const response = await route.fetch({
      url: process.env.AUTH_TEST_API + path,
    });
    await route.fulfill({ response });
  });
  await page.goto("http://127.0.0.1:5173");
});

test.afterEach(async ({page})=>{
  // Finish in-flight proxy handlers before their test response context is disposed.
  await page.unrouteAll({behavior:"wait"});
});

test("sign up, refresh session, save progress, sign out and sign in with separate users", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page
    .getByRole("button", { name: "Sign in / Sign up", exact: true })
    .click();
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  await page.getByLabel("Your name", { exact: true }).fill("Explorer One");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("explorer-one@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("example-long-passphrase");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("different-passphrase");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("passwords do not match");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("example-long-passphrase");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.getByRole("heading",{name:"Choose your display name",exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading",{name:"Choose your display name",exact:true})).toBeVisible();
  await page.getByLabel("Display name",{exact:true}).fill("private@example.test");
  await page.getByRole("button",{name:"Save display name and continue",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("display name");
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    await page.screenshot({path:"test-results/display-name-"+width+".png",fullPage:true});
  }
  await chooseDisplayName(page,"ExplorerOne");
  await expect(page.getByText("Explorer One", { exact: true })).toBeVisible();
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
  await expect(
    page.getByRole("heading", {
      name: "Mission complete. Well done!",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button",{name:"Continue to coding",exact:true}).click();
  await expect(page.getByText("Question 1 of 2",{exact:true})).toBeVisible();
  const chapterEditor=page.getByRole("textbox",{name:"Python code editor"});
  await expect(chapterEditor).toBeVisible();
  await chapterEditor.focus();
  await chapterEditor.press("ControlOrMeta+a");
  await chapterEditor.pressSequentially('print("chapter attempt")');
  await expect(page.getByText("Saved to your account",{exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Review checkpoint",exact:true}).click();
  await page.reload();
  await expect(page.getByText("Explorer One", { exact: true })).toBeVisible();
  await expect(page.getByText("1 of 12 missions complete", { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Rewards and badges", exact: true })
      .getByText("Level 1 · 40 XP", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("codequest.progress.v2") || "{}"),
    ),
  ).toEqual({});
  expect(await page.evaluate(() => document.cookie)).not.toContain(
    "codequest_session",
  );
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByText("0 of 12 missions complete", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Sign in / Sign up", exact: true })
    .click();
  await page
    .getByLabel("Email address", { exact: true })
    .fill("explorer-one@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("incorrect-passphrase");
  await page
    .getByRole("button", { name: "Sign in to CodeQuest", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("incorrect");
  await page
    .getByLabel("Password", { exact: true })
    .fill("example-long-passphrase");
  await page
    .getByRole("button", { name: "Sign in to CodeQuest", exact: true })
    .click();
  await expect(page.getByText("1 of 12 missions complete", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page
    .getByRole("button", { name: "Sign in / Sign up", exact: true })
    .click();
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  await page.getByLabel("Your name", { exact: true }).fill("Explorer Two");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("explorer-two@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("another-example-passphrase");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("another-example-passphrase");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await chooseDisplayName(page,"ExplorerTwo");
  await expect(page.getByText("Explorer Two", { exact: true })).toBeVisible();
  await expect(page.getByText("0 of 12 missions complete", { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Rewards and badges", exact: true })
      .getByText("Level 1 · 0 XP", { exact: true }),
  ).toBeVisible();
});

test("auth page fits mobile and desktop", async ({ page }) => {
  await page
    .getByRole("button", { name: "Sign in / Sign up", exact: true })
    .click();
  for(const mode of ["Sign in","Sign up"]){
  await page.getByRole("button",{name:mode,exact:true}).click();
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: `test-results/${mode === "Sign in" ? "signin" : "signup"}-${width}.png`,
      fullPage: true,
    });
  }
  }
});

test("leaderboard starts automatically after display-name setup and shows only top three plus own rank",async({page})=>{
  test.setTimeout(60000);
  await page.getByRole("button",{name:"Sign in / Sign up",exact:true}).click();
  await page.getByRole("button",{name:"Sign up",exact:true}).click();
  await page.getByLabel("Your name",{exact:true}).fill("Private Account Name");
  await page.getByLabel("Email address",{exact:true}).fill("leaderboard@example.test");
  await page.getByLabel("Password",{exact:true}).fill("leaderboard-test-passphrase");
  await page.getByLabel("Confirm password",{exact:true}).fill("leaderboard-test-passphrase");
  await page.getByRole("button",{name:"Create account",exact:true}).click();
  await chooseDisplayName(page,"Quest Tester");
  await page.getByRole("button",{name:"Home base",exact:true}).click();
  await page.getByRole("button",{name:"View leaderboard",exact:true}).click();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("region",{name:"Your leaderboard rank",exact:true})).toContainText("Quest Tester");
  await page.getByRole("button",{name:"Home base",exact:true}).click();
  await page.getByRole("button",{name:"Continue learning",exact:true}).click();
  await page.getByRole("button",{name:"I have read this",exact:false}).click();
  const cards=page.locator("article").filter({has:page.getByRole("button",{name:"Check answer",exact:true})});
  await cards.nth(0).getByRole("radio").nth(0).check();
  await cards.nth(0).getByRole("button",{name:"Check answer",exact:true}).click();
  await cards.nth(1).getByRole("radio").nth(1).check();
  await cards.nth(1).getByRole("button",{name:"Check answer",exact:true}).click();
  await expect(page.getByRole("button",{name:"Continue to coding",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Home base",exact:true}).click();
  await page.getByRole("button",{name:"View leaderboard",exact:true}).click();
  await expect(page.getByRole("region",{name:"Your leaderboard rank",exact:true})).toContainText("40 XP");
  const ranking=page.getByLabel("Top three learners");
  await expect(ranking).not.toContainText("Private Account Name");
  await expect(ranking).not.toContainText("leaderboard@example.test");
  await page.getByLabel("Leaderboard display name",{exact:true}).fill("Quest Tester Renamed");
  await page.getByRole("button",{name:"Save display name",exact:true}).click();
  await expect(page.getByRole("region",{name:"Your leaderboard rank",exact:true})).toContainText("Quest Tester Renamed");
  await expect(page.getByRole("list",{name:"XP rankings",exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Home base",exact:true}).click();
  await expect(page.getByRole("region",{name:"Rewards and badges",exact:true})).toContainText("40 XP");
});

test("account drafts reload independently of guest code and recover after a save failure", async ({page}) => {
  await page.evaluate(()=>localStorage.setItem("codequest.drafts.v1",JSON.stringify({variables:"print('guest')"})));
  await page.getByRole("button",{name:"Sign in / Sign up",exact:true}).click();
  await page.getByRole("button",{name:"Sign up",exact:true}).click();
  await page.getByLabel("Your name",{exact:true}).fill("Draft Learner");
  await page.getByLabel("Email address",{exact:true}).fill("draft@example.test");
  await page.getByLabel("Password",{exact:true}).fill("draft-test-passphrase");
  await page.getByLabel("Confirm password",{exact:true}).fill("draft-test-passphrase");
  await page.getByRole("button",{name:"Create account",exact:true}).click();
  await chooseDisplayName(page,"DraftLearner");
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  const selector=page.getByLabel("Choose a challenge",{exact:true});
  await selector.selectOption("variables");
  const editor=page.getByRole("textbox",{name:"Python code editor"});
  await expect(editor).toBeVisible();
  let fail=true;
  await page.route("**/api/auth/drafts/variables",async route=>{
    if(fail) return route.fulfill({status:503,json:{detail:"Unavailable"}});
    const response=await route.fetch({url:process.env.AUTH_TEST_API + "/api/auth/drafts/variables"});
    return route.fulfill({response});
  });
  await editor.focus(); await editor.press("ControlOrMeta+a"); await editor.pressSequentially("print(456)");
  await expect(page.getByText("Draft could not save.",{exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Home base",exact:true}).click();
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  await selector.selectOption("variables");
  await expect(page.getByText("10/12,000 characters",{exact:false})).toBeVisible();
  await expect(page.getByText("Draft could not save.",{exact:false})).toBeVisible();
  fail=false;
  await page.getByRole("button",{name:"Retry saving",exact:true}).click();
  await expect(page.getByText("Saved to your account",{exact:false})).toBeVisible();
  await selector.selectOption("conditions"); await selector.selectOption("variables");
  await expect(page.getByText("10/12,000 characters",{exact:false})).toBeVisible();
  await page.reload();
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  await selector.selectOption("variables");
  await expect(page.getByText("10/12,000 characters",{exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Sign out",exact:true}).click();
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  await selector.selectOption("variables");
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("codequest.drafts.v1")!).variables)).toBe("print('guest')");
  await expect(page.getByText("14/12,000 characters",{exact:false})).toBeVisible();
});
