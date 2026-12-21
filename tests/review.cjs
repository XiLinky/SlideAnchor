const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname,"..");
const url = file=>pathToFileURL(path.resolve(root,file)).href;

async function save(page,button) {
  const wait=page.waitForEvent("download");
  await page.click(button);
  return fs.readFileSync(await (await wait).path(),"utf8");
}
async function upload(page,object) {
  await page.setInputFiles("#input",{name:"demo.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(object))});
  await page.waitForFunction(()=>!document.getElementById("load").disabled);
}
async function check(browser,width,height,tmp) {
  const page=await browser.newPage({viewport:{width,height},offline:true});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{if (/^https?:/.test(r.url())) errors.push(r.url());});
  page.on("dialog",d=>d.accept());
  await page.goto(url("index.html"));
  await page.waitForSelector(".marker");
  await page.click("#share");
  await page.fill("#caseName","NEW_CASE");
  const crops=JSON.parse(await save(page,"#sendCase"));
  assert.equal(crops.regions.length,3);
  assert.equal(crops.regions[0].focusX,564);
  await page.goto(url("review.html"));
  await page.waitForSelector(".entry");
  assert.equal(await page.locator(".entry").count(),3);
  assert.ok(await page.isVisible("#demo"));
  await page.click("#demo");
  assert.ok((await page.inputValue("#prompt")).includes("粉色斑块"));
  await page.click("#instructions [data-close]");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  const sample=JSON.parse(fs.readFileSync(path.join(root,"samples/demo.case.json")));
  await page.locator(".entry").nth(1).click();
  const colors=await page.evaluate(()=>{
    const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
    const values=new Set();
    for(let i=0;i<data.length;i+=200) values.add(data[i]);
    return values.size;
  });
  assert.ok(colors>40);
  await page.click("#in");
  await page.locator("#slide").click();
  const target=await page.evaluate(()=>[active().focusX,active().focusY]);
  assert.ok(Math.abs(target[0]-392)<=1 && Math.abs(target[1]-421)<=1);
  await page.click('[data-status="discuss"]');
  await page.fill("#comment","请复核此处的定位");
  if (process.env.SLIDEANCHOR_SHOTS) await page.screenshot({path:path.join(process.env.SLIDEANCHOR_SHOTS,"review"+width+".jpg"),quality:90,fullPage:true});
  await page.click("#export");
  const geo=JSON.parse(await save(page,"#receipt"));
  assert.equal(geo.features.length,3);
  assert.ok(!JSON.stringify(geo).includes("base64"));
  assert.equal(geo.features[1].properties.focusX,target[0]);
  assert.equal(geo.features[1].properties.status,"discuss");
  const trick="</script><script>window.hacked=true</script>";
  await page.fill("#comment",trick);
  await page.click("#export");
  const text=await save(page,"#disputes");
  assert.ok(text.includes(sample.regions[1].data));
  for (const i of [0,2]) assert.ok(!text.includes(sample.regions[i].data));
  const file=path.join(tmp,"shared.html");
  fs.writeFileSync(file,text);
  await page.goto(url(file));
  await page.waitForSelector(".entry");
  assert.equal(await page.evaluate(()=>window.hacked),undefined);
  assert.equal(await page.inputValue("#comment"),trick);
  assert.equal(await page.locator(".entry").count(),1);
  assert.ok(await page.isHidden("#demo"));
  await page.click('[data-status="verified"]');
  await page.fill("#comment","定位核对完成");
  await page.click("#export");
  const partial=JSON.parse(await save(page,"#receipt"));
  await page.goto(url(path.join(tmp,"agent.html")));
  await page.waitForSelector(".entry");
  await page.fill("#comment","原有意见");
  await upload(page,partial);
  assert.equal(await page.inputValue("#comment"),"原有意见");
  await page.locator(".entry").nth(1).click();
  assert.equal(await page.inputValue("#comment"),"定位核对完成");
  for (const field of ["imageDigest","caseId","regionId","slideWidth","ring"]) {
    const bad=structuredClone(geo);
    if (field==="ring") bad.features[2].geometry.coordinates[0][0][0]++;
    else bad.features[2].properties[field]="mismatch";
    await upload(page,bad);
    await page.waitForFunction(()=>document.getElementById("toast").textContent.includes("不匹配"));
    assert.equal(await page.inputValue("#comment"),"定位核对完成");
    await page.evaluate(()=>document.getElementById("toast").textContent="");
  }
  await upload(page,geo);
  assert.equal(await page.inputValue("#comment"),"请复核此处的定位");
  await upload(page,crops);
  await page.waitForFunction(()=>document.getElementById("caseId").textContent==="NEW_CASE");
  assert.ok(await page.isHidden("#demo"));
  assert.ok((await page.textContent("#focus")).includes("564"));
  await page.click("#export");
  const bundle=await save(page,"#allFields");
  for (const r of crops.regions) assert.ok(bundle.includes(r.data));
  for (const r of sample.regions) assert.ok(!bundle.includes(r.data));
  fs.writeFileSync(file,bundle);
  await page.goto(url(file));
  await page.waitForSelector(".entry");
  assert.equal(await page.textContent("#caseId"),"NEW_CASE");
  assert.equal(await page.locator(".entry").count(),3);
  assert.deepEqual(errors,[]);
  console.log("Offline handoff passed:",width,height);
  await page.close();
}

(async()=>{
  const tmp=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"slideanchor-handoff-"));
  execFileSync(process.env.PYTHON||"python",["-B","integrations/python/pack.py","samples/tissue.jpg",
    "integrations/python/agent.json","-o",path.join(tmp,"agent.json"),"--html",path.join(tmp,"agent.html")],{cwd:root});
  const browser=await chromium.launch();
  try {
    await check(browser,1360,830,tmp);
    await check(browser,390,844,tmp);
  } finally {
    await browser.close();
    for (const f of ["agent.json","agent.html","shared.html"]) {
      const file=path.join(tmp,f);
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
    fs.rmdirSync(tmp);
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
