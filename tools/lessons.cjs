"use strict";
const assert = require("node:assert/strict");
const {pathToFileURL} = require("node:url");

async function reopen(page, file, expected) {
  await page.goto(pathToFileURL(file).href);
  await page.waitForSelector(".marker", {state:"attached"});
  assert.deepEqual(await page.evaluate(() => points), expected);
  assert.equal(await page.evaluate(() => quiz), null);
}

async function remix(studio) {
  const {page,shot,click,save} = await studio.open("index.html","03-remix","接管导览");
  const original = await page.evaluate(() => points);
  assert.equal(original.length, 3);
  await shot("收到一条三站导览", 1000, {box:"#count"});
  await shot("镜头自动追到第一站", 400, {at:await click("#play")});
  for (let i=1; i<=14; i++) {
    await page.clock.fastForward(100);
    await shot("镜头自动追到第一站", 100, {videoOnly:![4,7,10,14].includes(i)});
  }
  assert.ok(await page.evaluate(() => motion.playing && selected === 0));

  // Drag the second pink patch in the bundled slide to the center of the view.
  const {start,end} = await page.evaluate(() => {
    const rect = canvas.getBoundingClientRect();
    const position = p => ({x:rect.left+p.x, y:rect.top+p.y});
    return {start:position(screen({x:724,y:376})), end:position(stageCenter())};
  });
  await page.mouse.move(start.x, start.y);
  await shot("等等，右边还有一处", 1000, {at:start, tone:"gold"});
  await page.mouse.down();
  for (let i=1; i<=6; i++) {
    const t = i/6;
    const at = {x:start.x+(end.x-start.x)*t, y:start.y+(end.y-start.y)*t};
    await page.mouse.move(at.x,at.y);
    await shot("拖动画面，接管镜头", 100, {at,tone:"gold",videoOnly:i%2===1});
  }
  await page.mouse.up();
  assert.ok(await page.evaluate(() => motion.detached && !motion.playing));
  await shot("拖动画面，接管镜头", 800, {box:"#status",tone:"gold"});
  await shot("放大这片亮粉色", 800, {at:await click("#in"),tone:"gold"});
  await shot("把它插到第一站之后", 800, {box:"#capture"});
  await click("#capture");
  await page.locator("#name").fill("另一处亮粉色");
  await page.locator("#note").fill("对照下一站：两处粉色斑块旁的浅色圆点有什么不同？");
  await shot("给下一位读者留个问题", 1200, {box:"#note"});
  await click("#editor .primary");
  const edited = await page.evaluate(() => points);
  assert.equal(edited.length, 4);
  assert.equal(edited[1].name, "另一处亮粉色");
  assert.deepEqual(edited.filter((_,i) => i !== 1), original);
  await shot("三站变四站，原路线还在", 1200, {box:"#list .active .jump"});
  await click("#share");
  await shot("重新打包成一个 HTML", 1000, {box:"#sendTour"});
  await reopen(page, await save("#sendTour","remix.html"), edited);
  await shot("对方打开，就是四站", 1100, {box:"#count"});
  const at = await click("#list > :nth-child(2) .jump");
  assert.equal(await page.evaluate(() => selected), 1);
  await shot("第二站，直达你补的细节", 1500, {at,box:"#list .active .jump"});
  await page.close();
}

async function retry(studio) {
  const {page,shot,click,save} = await studio.open("samples/challenge.html","04-retry","盲找挑战");
  const original = await page.evaluate(() => points);
  assert.equal(original.length, 3);
  async function guessAt(point) {
    const at = await page.evaluate(p => {
      const rect = canvas.getBoundingClientRect(), local = screen(p);
      return {x:rect.left+local.x, y:rect.top+local.y};
    },point);
    await page.mouse.click(at.x,at.y);
    return at;
  }
  async function reveal(caption,tone,at) {
    await shot(caption, 300, {at,tone});
    for (let i=1; i<=6; i++) {
      await page.clock.fastForward(100);
      await shot(caption, 100, {tone,videoOnly:i!==3});
    }
    await page.clock.fastForward(150);
    await shot(caption, 800, {box:"#prompt",tone});
  }
  await shot("只给一小块，你找得到吗？", 1400, {box:"#clue",tone:"gold"});
  await reveal("第一站，一次命中","mint",await guessAt(original[0]));
  assert.ok(await page.evaluate(() => quiz.hit));
  await click("#advance");
  await shot("第二站，找这块粉色", 900, {box:"#clue",tone:"gold"});
  const wrong = await guessAt({x:724,y:376});
  assert.ok(await page.evaluate(() => !quiz.done && quiz.missed.has(1)));
  await shot("颜色对了，位置错了", 1200, {at:wrong,box:"#feedback",tone:"coral"});
  await reveal("揭晓：目标在左下方","coral",await click("#answer"));
  assert.ok(await page.evaluate(() => quiz.done && !quiz.hit));
  await click("#advance");
  await shot("最后一站，找紫色小岛", 900, {box:"#clue",tone:"gold"});
  await reveal("第三站，找到了","mint",await guessAt(original[2]));
  assert.ok(await page.evaluate(() => quiz.hit && quiz.i === 2));
  await click("#advance");
  assert.deepEqual(await page.evaluate(() => Array.from(quiz.missed)), [1]);
  await shot("三站走完，只漏了第二站", 1200, {box:"#feedback",tone:"coral"});
  await shot("复习路线只留这一站", 800, {box:"#review"});
  await click("#review");
  await shot("复习路线只留这一站", 700, {box:"#sendReview"});
  await reopen(page, await save("#sendReview","retry.html"), [original[1]]);
  await shot("重开文件，只剩这道错题", 1100, {box:"#list .jump"});
  await click("#list .jump");
  await shot("直达刚才认错的粉色斑块", 1300, {box:"#list .note"});
  await page.close();
}

module.exports = async function lessons(studio) {
  await remix(studio);
  await retry(studio);
};
