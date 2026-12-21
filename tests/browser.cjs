// Run with Node.js and Playwright installed, from any directory.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const os = require("node:os");
const root = path.resolve(__dirname,"..");

async function check(browser,width,height) {
  const p = await browser.newPage({ viewport:{ width, height }, offline:true });
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  p.on("console", m => { if (m.type()==="error") errors.push(m.text()); });
  p.on("request", r => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
  p.on("dialog", d => d.accept());
  p.setDefaultTimeout(30000);
  await p.goto(pathToFileURL(path.join(root,"index.html")).href);
  await p.waitForSelector(".marker");
  const source = JSON.parse(fs.readFileSync(path.join(root,"samples/points.json")));
  assert.deepEqual(await p.evaluate(()=>points),source.points);
  assert.equal(await p.locator(".marker").count(),3);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  const old = await p.locator("#slide").screenshot();
  assert.ok(old.length>30000);
  const pixels = await p.evaluate(()=>{
    const {data} = ctx.getImageData(0,0,canvas.width,canvas.height);
    const values = new Set();
    for (let i=0;i<data.length;i+=400) values.add(data[i]);
    return values.size;
  });
  assert.ok(pixels>50);
  await p.click("#play");
  await p.waitForFunction(()=>motion.time>0.4);
  assert.notDeepEqual(await p.locator("#slide").screenshot(),old);
  await p.click("#in");
  assert.ok(await p.evaluate(()=>!motion.playing && motion.detached));
  await p.click("#play");
  await p.waitForFunction(()=>motion.playing && !motion.detached);
  await p.click("#play");
  await p.click("#record");
  await p.click("#out");
  await p.waitForFunction(()=>recording.count>0);
  await p.click("#record");
  assert.ok(await p.evaluate(()=>points.length>3));
  await p.click("#revert");
  assert.equal(await p.textContent("#count"),"3");
  await p.click("#fit");
  await p.click("#pin");
  await p.locator("#slide").scrollIntoViewIfNeeded();
  const stage = await p.locator("#slide").boundingBox();
  const x = stage.x+stage.width/2, y = stage.y+stage.height/2;
  await p.mouse.click(x,y);
  const tricky = "</script><script>window.bad=1</script>";
  await p.fill("#name",tricky);
  await p.click("#editor .primary");
  assert.equal(await p.textContent("#count"), "4");
  const download = p.waitForEvent("download");
  await p.click("#save");
  const file = await (await download).path();
  const data = JSON.parse(fs.readFileSync(file));
  assert.ok(Math.abs(data.points.find(d=>d.name===tricky).x-600)<=1 && Math.abs(data.points.find(d=>d.name===tricky).y-375)<=1);
  await p.locator(".active .row [data-icon]").click();
  await p.click("#remove");
  assert.equal(await p.textContent("#count"),"3");
  await p.setInputFiles("#jsonInput",file);
  await p.waitForFunction(()=>document.querySelector("#count").textContent==="4");
  await p.setInputFiles("#jsonInput",{name:"wrong.json",mimeType:"application/json",
    buffer:Buffer.from(JSON.stringify({...source,width:1}))});
  await p.waitForFunction(()=>document.querySelector("#toast").textContent.includes("不匹配"));
  assert.equal(await p.textContent("#count"),"4");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(),"sa-share-"));
  async function share(button,name) {
    await p.click(button==="#sendReview"?"#review":"#share");
    const wait=p.waitForEvent("download");
    await p.click(button);
    const dest=path.join(temp,name);
    await (await wait).saveAs(dest);
    return dest;
  }
  async function openExport(file) {
    await p.goto(pathToFileURL(file).href);
    await p.waitForFunction(()=>image && points.length>0);
    assert.equal(await p.evaluate(()=>window.bad), undefined);
    assert.equal(await p.evaluate(()=>performance.getEntriesByType("resource").filter(e=>e.name.startsWith("file:")).length),0);
  }
  const challenge = await share("#sendQuiz","quiz.html");
  await openExport(challenge);
  await p.waitForSelector("#clue");
  assert.equal(await p.evaluate(()=>points.some(d=>d.name.startsWith("</script>"))),true);
  await p.locator("#slide").click({position:{x:65,y:155}});
  assert.ok(await p.evaluate(()=>!quiz.done));
  const target=await p.evaluate(()=>screen(points[0]));
  await p.locator("#slide").click({position:target});
  assert.ok(await p.evaluate(()=>quiz.hit));
  await p.click("#advance");
  await p.click("#answer");
  assert.ok(await p.evaluate(()=>quiz.done && !quiz.hit));
  for (let i=2;i<4;i++) {
    await p.click("#advance");
    await p.locator("#slide").click({position:await p.evaluate(()=>screen(points[quiz.i]))});
  }
  await p.click("#advance");
  const review=await share("#sendReview","review.html");
  const reader=await browser.newPage({offline:true});
  await reader.goto(pathToFileURL(review).href);
  await reader.waitForSelector(".marker");
  assert.ok(await reader.evaluate(()=>points.length===2 && !quiz));
  await reader.close();
  await p.click("#tourMode");
  await p.click("#capture");
  await p.fill("#name","接力镜头");
  await p.click("#editor .primary");
  const again=await share("#sendTour","relay.html");
  await openExport(again);
  assert.ok(await p.evaluate(()=>points.length===5 && points.some(d=>d.name==="接力镜头") && !quiz));
  await p.setInputFiles("#imageInput",path.join(root,"samples/tissue.jpg"));
  await p.waitForFunction(()=>document.querySelector("#count").textContent==="0");
  await p.setInputFiles("#jsonInput",path.join(root,"samples/points.json"));
  await p.waitForFunction(()=>document.querySelector("#count").textContent==="3");
  const own=await share("#sendTour","own.html");
  await openExport(own);
  assert.ok(await p.evaluate(()=>!project.example && project.data.startsWith("data:image/png;base64,")));
  assert.equal(await p.evaluate(()=>points.length),3);
  for (const file of [challenge,again,own,review]) fs.unlinkSync(file);
  fs.rmdirSync(temp);
  assert.deepEqual(errors,[]);
  console.log("Passed offline:",width,height);
  await p.close();
}

(async()=>{
  const browser=await chromium.launch();
  try {
    await check(browser,1360,830);
    await check(browser,390,844);
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
