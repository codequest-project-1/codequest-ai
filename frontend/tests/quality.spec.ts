import { test, expect } from "@playwright/test";

test("keyboard skip link and narrow layouts keep learning reachable", async ({page}) => {
  await page.goto("http://127.0.0.1:5173");
  await expect(page.getByRole("heading",{name:"Small steps. Real understanding.",exact:true})).toBeVisible();
  await page.keyboard.press("Tab");
  const skip=page.getByRole("link",{name:"Skip to learning content",exact:true});
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region",{name:"Learning content",exact:true})).toBeFocused();
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:900});
    await page.getByRole("button",{name:"Practice lab",exact:true}).click();
    await expect(page.getByRole("textbox",{name:"Python code editor"})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    await page.getByRole("button",{name:"Home base",exact:true}).click();
  }
});

test("unreadable guest drafts allow explicit temporary practice without overwriting storage",async({page})=>{
  await page.goto("http://127.0.0.1:5173");
  await page.evaluate(()=>localStorage.setItem("codequest.drafts.v1","unreadable-draft-data"));
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("Cannot load saved drafts");
  await page.getByRole("button",{name:"Continue without saved drafts",exact:true}).click();
  const editor=page.getByRole("textbox",{name:"Python code editor"});
  await expect(editor).toBeVisible();
  await editor.focus(); await editor.press("ControlOrMeta+a"); await editor.pressSequentially("print(42)");
  await expect(page.getByText("Temporary draft in this page only.",{exact:false})).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem("codequest.drafts.v1"))).toBe("unreadable-draft-data");
});

test("normal runs and traces disable competing execution controls",async({page})=>{
  let releaseRun!:()=>void, releaseTrace!:()=>void;
  const runWait=new Promise<void>(resolve=>releaseRun=resolve);
  const traceWait=new Promise<void>(resolve=>releaseTrace=resolve);
  await page.route("**/api/practice/run",async route=>{
    await runWait;
    await route.fulfill({json:{status:"ok",stdout:"Hello, explorer!\n",stderr:"",passed:true}});
  });
  await page.route("**/api/practice/trace",async route=>{
    await traceWait;
    await route.fulfill({json:{status:"ok",frames:[],message:"Finished.",stdout:"",error:""}});
  });
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  const run=page.getByRole("button",{name:"Run code",exact:true});
  const trace=page.getByRole("button",{name:"Visualize this code",exact:true});
  await run.click();
  await expect(trace).toBeDisabled();
  releaseRun();
  await expect(run).toBeEnabled();
  await trace.click();
  await expect(run).toBeDisabled();
  await expect(page.getByRole("button",{name:"Check code",exact:true})).toBeDisabled();
  await expect(page.getByLabel("Choose a challenge",{exact:true})).toBeDisabled();
  releaseTrace();
  await expect(run).toBeEnabled();
});
