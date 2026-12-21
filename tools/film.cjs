// Capture only the bundled public example. Assertions are part of the script.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const sample = require("../samples/demo.case.json");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "slideanchor-film-"));
const reels = {};
const errors = [];

function camera(browser) {
  return async function open(file, id, title, mobile = false) {
    const viewport = mobile ? {width:390,height:850} : {width:1120,height:760};
    const page = await browser.newPage({ viewport, offline:true });
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", r => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
    page.on("dialog", d => d.accept());
    page.setDefaultTimeout(8000);
    await page.clock.install({time:new Date("2026-01-01T12:00:00Z")});
    await page.goto(pathToFileURL(path.resolve(root, file)).href);
    await page.waitForSelector(".entry, .marker", {state:"attached"});
    await page.clock.pauseAt(new Date("2026-01-01T12:02:00Z"));
    await page.evaluate(() => document.fonts.ready);
    const reel = reels[id] ??= {id,title,frames:[]};
    async function bounds(selector) {
      const box = await page.locator(selector).boundingBox();
      assert.ok(box, "Missing on screen: " + selector);
      return box;
    }
    async function click(selector) {
      const b = await bounds(selector);
      const at = {x:b.x+b.width/2, y:b.y+b.height/2};
      await page.mouse.click(at.x,at.y);
      return at;
    }
    async function shot(caption, ms, options = {}) {
      const {box, ...rest} = options;
      const png = id+"-"+reel.frames.length+".png";
      const target = box ? await bounds(box) : null;
      await page.screenshot({path:path.join(dir,png),caret:"hide",animations:"disabled"});
      reel.frames.push({png,caption,ms,box:target,...rest});
    }
    async function save(selector, name) {
      const wait = page.waitForEvent("download");
      await click(selector);
      const file = path.join(dir,name);
      await (await wait).saveAs(file);
      return file;
    }
    return {page,shot,click,save};
  };
}

async function handoff({open}) {
  const id = "01-handoff", title = "局部交接";
  const {page,click,shot,save} = await open("review.html",id,title);
  const second = ".entry:nth-child(2)";
  await shot("「别发整张图，只发这一处。」",1300,{box:second,tone:"gold"});
  const item = await click(second);
  await shot("选中第二处：粉色斑块",700,{at:item,box:second});
  const zoom = await click("#in");
  await shot("放大，点下有疑问的位置",400,{at:zoom});
  const pin = await click("#slide");
  assert.deepEqual(await page.evaluate(()=>[active().focusX,active().focusY]),[392,421]);
  await shot("放大，点下有疑问的位置",1000,{at:pin,box:"#focus"});
  const flag = await click('[data-status="discuss"]');
  await shot("标成「需讨论」，留一句话",500,{at:flag,tone:"gold"});
  await page.fill("#comment","请复核");
  await shot("标成「需讨论」，留一句话",200,{tone:"gold"});
  await page.fill("#comment","请复核此处的定位");
  await shot("标成「需讨论」，留一句话",900,{box:second,tone:"gold"});
  const outgoing = await click("#export");
  await shot("只发这一处，另外两处留下",500,{at:outgoing});
  await shot("只发这一处，另外两处留下",1400,{box:"#disputes",zoom:1.32});
  const html = await save("#disputes","discussion.html");
  const body = fs.readFileSync(html,"utf8");
  assert.deepEqual(sample.regions.map(r=>body.includes(r.data)),[false,true,false]);
  const peer = await open(html,id,title,true);
  assert.equal(await peer.page.locator(".entry").count(),1);
  assert.equal(await peer.page.inputValue("#comment"),"请复核此处的定位");
  await peer.shot("换成手机视窗，只剩一处",1700,{box:".entry",side:"只发了一处"});
  const at = await peer.click("#in");
  await peer.shot("屏幕变了，原图坐标没变",600,{at,side:"同一处指点"});
  assert.match(await peer.page.textContent("#focus"),/392.*421/);
  await peer.shot("屏幕变了，原图坐标没变",1700,{box:"#focus",side:"同一处指点"});

  const back = "02-receipt", label = "回执核验";
  const review = await open(html,back,label);
  await review.shot("「看过了，位置没问题。」",900,{box:"#focus"});
  const checked = await review.click('[data-status="verified"]');
  await review.page.fill("#comment","已核对指点位置，位于浅色圆点群边缘。");
  await review.shot("「看过了，位置没问题。」",1100,{at:checked,box:"#comment"});
  await review.click("#export");
  await review.shot("只带回意见和坐标，不带图",1500,{box:"#receipt",zoom:1.3});
  const file = await review.save("#receipt","reply.geojson");
  const receipt = JSON.parse(fs.readFileSync(file,"utf8"));
  assert.deepEqual(receipt,JSON.parse(fs.readFileSync(path.join(root,"samples/return.geojson"))));
  assert.equal(receipt.features.length,1);
  assert.ok(!JSON.stringify(receipt).includes("base64"));
  await review.page.close();
  await peer.page.close();
  await page.close();

  const source = await open("review.html",back,label);
  const p = source.page;
  await p.fill("#comment","原有记录，留待下次讨论。");
  await source.click(second);
  const before = await p.evaluate(()=>packet.regions);
  await source.shot("回到原队列，先试一份错回执",1200,{box:"#load",tone:"gold"});
  async function importReply(value) {
    const chooser = p.waitForEvent("filechooser");
    await source.click("#load");
    await (await chooser).setFiles({name:"test.geojson",mimeType:"application/geo+json",
      buffer:Buffer.from(JSON.stringify(value))});
    await p.waitForFunction(()=>!document.getElementById("load").disabled);
  }
  const bad = structuredClone(receipt);
  bad.features[0].properties.imageDigest = "0".repeat(64);
  fs.writeFileSync(path.join(dir,"mismatch.geojson"),JSON.stringify(bad,null,2));
  await importReply(bad);
  assert.match(await p.innerText("#toast"),/不匹配/);
  assert.deepEqual(await p.evaluate(()=>packet.regions),before);
  await source.shot("编号相同，故意换掉图像指纹",1400,{tone:"coral",box:"#toast"});
  await source.shot("拒绝载入，原记录没动",1800,{tone:"coral",box:"#toast",zoom:1.65});
  await p.clock.fastForward(4200);
  await source.shot("再试真正发回的那份",900,{box:"#load"});
  await importReply(receipt);
  const after = await p.evaluate(()=>packet.regions);
  for (const i of [0,2]) assert.deepEqual(after[i],before[i]);
  assert.equal(after[1].status,"verified");
  assert.deepEqual([after[1].focusX,after[1].focusY],[392,421]);
  assert.equal(after[1].comment,receipt.features[0].properties.comment);
  await source.shot("这次，只有第二处变为已核对",1600,{box:second});
  await source.shot("原图指点回来了：X 392、Y 421",1400,{box:"#focus"});
  const first = await source.click(".entry:first-child");
  await source.shot("第一处的旧备注，原封不动",1800,{at:first,box:"#comment"});
  await p.close();
}

(async()=>{
  console.log("Production files:",dir);
  const browser = await chromium.launch();
  const studio = {open:camera(browser)};
  try {
    await handoff(studio);
    await require("./lessons.cjs")(studio);
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
  fs.writeFileSync(path.join(dir,"reels.json"),JSON.stringify(Object.values(reels)));
  execFileSync(process.env.PYTHON || "python",["-B",path.join(__dirname,"render.py"),dir],{stdio:"inherit"});
  for (const file of ["mismatch.geojson","remix.html","retry.html"]) {
    fs.copyFileSync(path.join(dir,file),path.join(root,"samples",file));
  }
  fs.rmSync(dir,{recursive:true});
})().catch(e=>{console.error(e);process.exitCode=1;});
