import { test, expect } from "@playwright/test";
const learner={id:"community-learner",name:"Learner",email:"private@example.test"};
const initial=()=>({
  xp:0,level:1,level_xp:0,lesson_xp:0,coding_xp:0,
  independent_solves:0,assisted_solves:0,reference_solves:0,streak:0,longest_streak:0,
  daily_goal:{day:"2026-11-22",done:false,description:"Complete a chapter or check one program today.",timezone:"IST"},
  chapters:[{id:"variables",title:"Variables are named boxes",solved:0,total:2,mastered:false,revisit:false}],
  profile:{alias:"Learner",visible:1},
});
const challenge={id:"variables",chapter_id:"variables",title:"Collect the bonus",task:"Add five and print score.",starter:"score = 10\nprint(score)",expected:"15",hints:["Think about storing the update."]};
const podium=[
  {rank:1,name:"Python Explorer",xp:180,level:3,is_me:false},
  {rank:2,name:"LongDisplayNameForLayout",xp:120,level:2,is_me:false},
  {rank:3,name:"Curious Coder",xp:80,level:2,is_me:false},
];

test("Home recovers failed weekly and progress summaries without showing invented data",async({page})=>{
  let weeklyReady=false, statsReady=false;
  await page.route("**/api/auth/me",route=>route.fulfill({json:learner}));
  await page.route("**/api/auth/progress",route=>route.fulfill({json:{}}));
  await page.route("**/api/community/me",route=>!statsReady ? route.fulfill({status:503,json:{detail:"Unavailable"}}) : route.fulfill({json:initial()}));
  await page.route("**/api/practice/weekly",route=>!weeklyReady ? route.fulfill({status:503,json:{detail:"Unavailable"}}) : route.fulfill({json:{challenge:{title:"Recovered quest"},next_week:"2026-11-23"}}));
  await page.goto("http://127.0.0.1:5173");
  await expect(page.getByRole("button",{name:"Leaderboard",exact:true})).toHaveCount(0);
  await expect(page.getByRole("heading",{name:"Twelve missions.",exact:false})).toHaveCount(0);
  const weekly=page.getByRole("region",{name:"Home weekly quest",exact:true});
  await expect(weekly.getByRole("alert")).toContainText("Could not load");
  await page.setViewportSize({width:320,height:1000});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await page.screenshot({path:"test-results/home-recovery-320.png",fullPage:true});
  weeklyReady=true;
  await weekly.getByRole("button",{name:"Retry weekly quest",exact:true}).click();
  await expect(weekly.getByRole("heading",{name:"Recovered quest",exact:true})).toBeVisible();
  const rhythm=page.getByRole("region",{name:"Personal learning progress",exact:true});
  statsReady=true;
  await rhythm.getByRole("button",{name:"Retry learning totals",exact:true}).click();
  await expect(rhythm).toContainText("Your daily goal");
  await rhythm.getByRole("button",{name:"View progress",exact:false}).click();
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  }
});

test("coding awards refresh totals, repeats do not grow XP, and only top three plus own rank are displayed",async({page})=>{
  const stats=initial();
  let submissions=0;
  await page.route("**/api/auth/me",route=>route.fulfill({json:learner}));
  await page.route("**/api/auth/progress",route=>route.fulfill({json:{}}));
  await page.route("**/api/auth/drafts**",route=>route.fulfill({json:{}}));
  await page.route("**/api/community/me",route=>route.fulfill({json:stats}));
  await page.route("**/api/community/leaderboard",route=>route.fulfill({json:{entries:podium,me:{rank:21,name:"Learner",xp:stats.xp,level:1,is_me:true},total:21}}));
  await page.route("**/api/practice/challenges",route=>route.fulfill({json:[challenge]}));
  await page.route("**/api/practice/check",async route=>{
    expect(route.request().headers()["x-codequest-owner"]).toBe(learner.id);
    const body=route.request().postDataJSON();
    expect(body).not.toHaveProperty("xp");
    expect(body).not.toHaveProperty("passed");
    const awarded=submissions++===0?30:0;
    stats.xp=30;stats.coding_xp=30;stats.level_xp=30;stats.independent_solves=1;stats.streak=1;stats.longest_streak=1;
    stats.daily_goal.done=true;stats.chapters[0].solved=1;
    await route.fulfill({json:{status:"ok",passed:true,message:"All public cases match.",reward:{awarded,mode:"independent",message:awarded?"+30 XP saved.":"No additional XP."},cases:[10,0,-5].map(score=>({inputs:{score},expected:String(score+5),stdout:String(score+5),error:"",passed:true}))}});
  });
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  await expect(page.getByRole("textbox",{name:"Python code editor"})).toBeVisible();
  await page.getByRole("button",{name:"Check code",exact:true}).click();
  await expect(page.getByText("+30 XP saved.",{exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Check code",exact:true}).click();
  await expect(page.getByText("No additional XP.",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Home base",exact:true}).click();
  await expect(page.getByRole("region",{name:"Rewards and badges",exact:true})).toContainText("Level 1 · 30 XP");
  await expect(page.getByRole("region",{name:"Personal learning progress",exact:true})).toContainText("Daily goal complete");
  const homeBoard=page.getByRole("region",{name:"Home leaderboard",exact:true});
  await expect(homeBoard.getByLabel("Top three learners").locator("article")).toHaveCount(3);
  await expect(homeBoard.getByRole("region",{name:"Your leaderboard rank",exact:true})).toContainText("21st");
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:1000});
    await page.evaluate(()=>window.scrollTo(0,0));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    if(width===1440){
      const weeklyCard=page.getByRole("region",{name:"Home weekly quest",exact:true});
      const bounds=await weeklyCard.boundingBox();
      expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(1000);
      await page.screenshot({path:"test-results/home-leaderboard-layout.png"});
    }
    await homeBoard.screenshot({path:"test-results/home-podium-"+width+".png"});
  }
  await page.getByRole("button",{name:"View progress",exact:false}).click();
  await expect(page.getByRole("heading",{name:"See how far you have come.",exact:true})).toBeVisible();
  await expect(page.getByRole("region",{name:"How progress works",exact:true})).toContainText("25 XP after hints");
  await expect(page.getByText("View chapter mastery",{exact:true})).toBeVisible();
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    await page.screenshot({path:"test-results/progress-dashboard-"+width+".png",fullPage:true});
  }
  await page.getByRole("button",{name:"Home base",exact:true}).click();
  await homeBoard.getByRole("button",{name:"View leaderboard",exact:true}).click();
  await expect(page.getByRole("region",{name:"Your leaderboard rank",exact:true})).toContainText("21st");
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:1000});
    await page.evaluate(()=>window.scrollTo(0,0));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    await page.screenshot({path:"test-results/leaderboard-"+width+".png",fullPage:true});
  }
  await expect(page.getByRole("list",{name:"XP rankings",exact:true})).toHaveCount(0);
  await expect(page.getByLabel("Top three learners").locator("article")).toHaveCount(3);
  await expect(page.getByLabel("Top three learners")).not.toContainText(learner.email);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
});

test("written help is recorded before display and reference requests carry the account identity",async({page})=>{
  let helpRequests=0, referenceRequests=0;
  await page.route("**/api/auth/me",route=>route.fulfill({json:learner}));
  await page.route("**/api/auth/progress",route=>route.fulfill({json:{}}));
  await page.route("**/api/auth/drafts**",route=>route.fulfill({json:{}}));
  await page.route("**/api/community/me",route=>route.fulfill({json:initial()}));
  await page.route("**/api/practice/challenges",route=>route.fulfill({json:[challenge]}));
  await page.route("**/api/practice/challenges/variables/help",route=>{
    expect(route.request().headers()["x-codequest-owner"]).toBe(learner.id);
    helpRequests++;
    return route.fulfill({json:{status:"recorded"}});
  });
  await page.route("**/api/practice/challenges/variables/solution",route=>{
    expect(route.request().headers()["x-codequest-owner"]).toBe(learner.id);
    referenceRequests++;
    return route.fulfill({json:{challenge_id:"variables",title:challenge.title,code:"score = 10\nscore += 5\nprint(score)",summary:"Update then display.",expected_output:"15",steps:[{line:2,text:"Store the updated value."}]}});
  });
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button",{name:"Practice lab",exact:true}).click();
  await page.getByRole("button",{name:"Show a hint",exact:true}).click();
  await expect(page.getByText("1. Think about storing the update.",{exact:true})).toBeVisible();
  expect(helpRequests).toBe(1);
  await page.getByRole("button",{name:"Show correct code",exact:true}).click();
  await expect(page.getByRole("region",{name:"Reference solution",exact:true}).locator("pre")).toContainText("score += 5");
  expect(referenceRequests).toBe(1);
});

test("weekly quest opens its own single exercise and guests receive no ranking promise",async({page})=>{
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button",{name:"Weekly quest",exact:true}).click();
  await expect(page.getByRole("heading",{name:"A fresh quest for this week.",exact:true})).toBeVisible();
  await expect(page.getByLabel("Choose a challenge",{exact:true}).locator("option")).toHaveCount(1);
  await expect(page.getByText("Question 1 of 1",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Next question",exact:true})).toBeDisabled();
  await expect(page.getByText("Guest practice is available.",{exact:false})).toBeVisible();
});
