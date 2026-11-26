import { test, expect } from "@playwright/test";

test("guest drafts survive challenge changes, navigation, empty code and reload", async ({ page }) => {
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", {name:"Practice lab", exact:true}).click();
  const selector=page.getByLabel("Choose a challenge", {exact:true});
  await expect(selector.locator("option")).toHaveCount(24);
  await expect(page.getByText("Question 1 of 24",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Previous question",exact:true})).toBeDisabled();
  await expect(selector.locator("option").first()).toHaveText("1. Send a greeting");
  await selector.selectOption("variables");
  const editor=page.getByRole("textbox",{name:"Python code editor"});
  await expect(editor).toBeVisible();
  await editor.focus(); await editor.press("ControlOrMeta+a"); await editor.pressSequentially("print(123)");
  await page.getByRole("button",{name:"Next question",exact:true}).click();
  await expect(selector).toHaveValue("variables-practice");
  await expect(page.getByText("Question 4 of 24",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Previous question",exact:true}).click();
  await expect(selector).toHaveValue("variables");
  await expect(page.getByText("Question 3 of 24",{exact:true})).toBeVisible();
  await expect(page.getByText("10/12,000 characters", {exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Home base",exact:true}).click();
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  await selector.selectOption("variables");
  await expect(page.getByText("10/12,000 characters", {exact:false})).toBeVisible();
  await page.reload();
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  await selector.selectOption("variables");
  await expect(page.getByText("10/12,000 characters", {exact:false})).toBeVisible();
  await editor.focus(); await editor.press("ControlOrMeta+a"); await editor.press("Backspace");
  await selector.selectOption("conditions"); await selector.selectOption("variables");
  await expect(page.getByText("0/12,000 characters", {exact:false})).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("codequest.drafts.v1")!)["variables"])).toBe("");
  await selector.selectOption("project-practice");
  await expect(page.getByText("Question 24 of 24",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Next question",exact:true})).toBeDisabled();
  await expect(page.getByRole("button",{name:"Previous question",exact:true})).toBeEnabled();
});

test("checker shows each input, expected output, actual output and clears stale results", async ({page})=>{
  await page.route("**/api/tutor/status", route=>route.fulfill({json:{configured:true,provider:"Groq",model:"test-model"}}));
  await page.route("**/api/practice/check",route=>route.fulfill({json:{
    status:"ok",passed:false,message:"Review your cases.", cases:[
      {inputs:{score:10},expected:"15",stdout:"15",error:"",passed:true},
      {inputs:{score:0},expected:"5",stdout:"15",error:"",passed:false},
      {inputs:{score:-5},expected:"0",stdout:"",error:"NameError: missing",passed:false},
    ]
  }}));
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  await page.getByLabel("Choose a challenge",{exact:true}).selectOption("variables");
  await page.getByRole("button",{name:"Check code",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Case 1 · Passed",exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Case 2 · Try again",exact:true})).toBeVisible();
  await expect(page.getByText("NameError: missing",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Explain my error",exact:true})).toBeEnabled();
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    await page.screenshot({path:`test-results/checks-${width}.png`,fullPage:true});
  }
  const editor=page.getByRole("textbox",{name:"Python code editor"});
  await editor.focus(); await editor.press("End"); await editor.pressSequentially(" ");
  await expect(page.getByRole("heading",{name:"Review your test results",exact:true})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Explain my error",exact:true})).toBeDisabled();
});
