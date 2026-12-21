# SlideAnchor · 只发这一处，把意见带回原图

**“你说的那块粉色，到底是哪一块？”** 同一张组织图里有两处很像。看着截图上的圈，你能在原图里点回同一个位置吗？

SlideAnchor 把指点变成能交给别人的文件。**复核时，发一个局部 HTML，收一份带原图坐标的 GeoJSON；教学时，把一段导览交给学生接管、改写、盲找。** 收件人只需要浏览器，不需要服务器、模型或助手账号。

[打开复核队列](review.html) · [直接挑战](samples/challenge.html) · [接入 QuPath](integrations/qupath/README.md) · [接入 Agent](integrations/python/README.md)

## 01 · “别把整张图发来。我只看第二处。”

![三处待复核视野中选中粉色斑块，放大、指点，单独导出后在手机宽度的页面上仍指向原图 X 392、Y 421](samples/films/01-handoff.gif)

标成「需讨论」，再导出。**另外两张裁片不会写进这个 HTML**，不是把它们从列表里藏起来。收件人在窄屏上放大，指点仍然是原图的 `(392, 421)`。

[看 MP4](samples/films/01-handoff.mp4) · [发件人：三处视野](review.html) · [收件人：只剩一处](samples/discussion.html)

## 02 · “编号都对，为什么拒收？”

![先载入指纹被改动的回执，页面提示不匹配；换成正确回执后只有第二处变为已核对，第一处的备注保留](samples/films/02-receipt.gif)

我们把同一份回执的**裁片指纹**改掉，病例号、视野号和坐标都没动。网页拒绝整份回执。换回正确文件并确认后，第二处的指点、状态和意见回来，第一处原有的备注还在。回执不含图片；校验用于防误配，不验证发送者身份。

**自己试一次：** 在[原队列](review.html)第一处随便写一句，点「载入」，先选[故意改错的回执](samples/mismatch.geojson)，再选[正确回执](samples/return.geojson)。[看 MP4](samples/films/02-receipt.mp4) · [核对规则](integrations/FORMAT.md)

> 四段演示由 Playwright 在断网浏览器中操作实际页面，字幕、点击提示和特写为后期添加。使用 [CAMELYON16 公开裁片](samples/SOURCE.md)和手工地标，不涉及患者复核或医学判断。GitHub 上请下载对应文件再打开；每个演示 HTML 都能单独运行。

## 已经有 Skydive，为什么还需要它？

想让助手**现在**看屏幕、指位置、帮你操作软件，直接用 [Skydive](https://openai.com/index/meet-skydive/) 即可。想让**明天才上线的同事**只看到你挑出的视野，并把意见落回同一个原图像素，才是 SlideAnchor 发挥作用的地方。

下面按开源项目公开文档说明适用场景。它们可以与 SlideAnchor 分工使用；表中不代表已做原生集成或性能对测。

| 类型与开源项目 | 什么时候直接用它 | 什么时候加上 SlideAnchor |
| --- | --- | --- |
| Skydive 式 · [Opensky](https://github.com/saadkamal/opensky) | 语音或文字指挥桌面助手跨窗口指点、点击、输入 | 接手的人用不同屏幕，也不打算装助手。把任务存成局部 HTML，指点随图走，不依赖窗口位置。 |
| Skydive 式 · [SkydiveKit](https://github.com/weishuyue/SkydiveKit) | 在 Mac 上用普通话操作桌面，跟踪当前目标、随时改口 | 当场操作结束后，只发有争议的几个视野，收回意见时核对裁片和几何位置。 |
| 数字病理 · [QuPath](https://github.com/qupath/qupath) | 分析整张切片、画注释，或用 [View tracker](https://qupath.readthedocs.io/en/stable/docs/reference/commands.html#show-view-tracker) 录制和回放阅片过程 | 整片留在原项目，外部复核者只看矩形选区。配套脚本可预览并追加返回的注释，**尚未在 QuPath 客户端实测**。 |
| 影像叙事 · [Minerva Author](https://github.com/labsyspharm/minerva-author) | 制作和发布[多通道交互影像故事](https://www.minerva.im/usage/) | 让学生接过镜头、插入自己的站点，或把没找对的地方单独做成复习路线。 |
| 多人协作 · [Cytomine](https://github.com/Cytomine/Cytomine) | 用共享平台长期管理和协作分析大幅生物医学影像 | 只需一次异步复核，不打算给对方开平台账号。交接文件即可工作；项目权限、版本治理仍交给平台。 |

## 03 · “等一下，老师刚刚漏了一处。”

![自动导览中拖动画面接管镜头，放大另一处粉色区域，插入带问题的新站点，重新打开导出的 HTML 后三站变四站](samples/films/03-remix.gif)

第一站还在播放，直接拖走镜头。现在可以点「回到导览」，也可以放大右边另一块粉色，插入问题：**“两处粉色斑块旁的浅色圆点有什么不同？”** 打开新文件，问题就在第二站，原来的三站都还在。

[看 MP4](samples/films/03-remix.mp4) · [接管原版三站导览](index.html) · [打开改写后的四站版](samples/remix.html)

## 04 · “刚看过，怎么还点错了？”

![隐藏地标后根据局部线索找图，第二站把右边粉色误认成左下方的目标，揭晓后导出只含第二站的复习路线](samples/films/04-retry.gif)

回到原版三站路线，藏起标记，只给一小块线索。还记得上一段新加的粉色区域吗？**点它，恰好错了。** 揭晓答案，镜头飞回左下方的目标。挑战结束，答错或主动揭晓的站点组成新的复习路线，不必重放已经会的部分。

[看 MP4](samples/films/04-retry.mp4) · [先盲找，再看答案](samples/challenge.html) · [打开这次生成的单站复习页](samples/retry.html)

> **文件边界不同：** 第 03、04 段只改变路线，导览、挑战和复习 HTML 都含完整示例图。要限制对方能看到的图像范围，请走第 01 段的局部复核流程。

## 一分钟跑通交接

在 GitHub 上请下载 HTML 后用现代浏览器打开，网页本身可断网运行。样例是同一张 CAMELYON16 公开裁片上的几何地标，非病灶标注。

1. 打开 [review.html](review.html)，选「粉色斑块」，在图上点一下，选「需讨论」，写下问题。
2. 点「导出复核 → 仅分享需讨论视野」。打开导出的 HTML，应只有这一处。也可直接打开[预制讨论页](samples/discussion.html)。
3. 在讨论页核对位置、填写意见，选择「已核对」，导出「回执 GeoJSON」。在原页点「载入」并确认，只有第二处被更新。也可以载入[已生成的回执](samples/return.geojson)复现。

**有 Skydive 时**，公开样例右上角有「Skydive 演示」口令，让助手定位第二处并录入指定文字，停在导出预览，由人核对。该入口仅对内置公开样例显示。这是基于[桌面界面](https://learn.chatgpt.com/docs/features/skydive)的可选操作范例，不是原生 SDK、账号连接或自动诊断，未以真实 Skydive 会话验证。启用外部助手会改变数据处理边界，勿让它接触患者信息或无关窗口。

## 把自己的视野接进来

**无代码。** 打开 [导览工作台](index.html)，载入普通图像并用图钉标点。点「分享」，填写匿名编号，预览裁片，选择「导出局部复核包 JSON」。在 [复核页](review.html) 载入 JSON，选「导出复核 → 打包全部视野」，即可交给同事一个独立的 HTML。请勿把工作台的整图导览误当成局部复核包。

**QuPath。** 选中单平面 RGB 图像的矩形注释，用[导出脚本](integrations/qupath/export-case.groovy)生成同格式交接包。在原项目用[回写脚本](integrations/qupath/import-review.groovy)载入回执。脚本核对编号、原图尺寸、注释 UUID 和边界，确认后追加，不覆盖原始注释。仅适用于同一项目导出的选区，不能把上面的网页样例直接回写到无关切片。目标版本 QuPath 0.5.1，已核对 API，**未在 QuPath 真机运行**。[试用清单](integrations/qupath/README.md)

**Agent 或检测程序。** 在本机准备普通图像和[矩形列表](integrations/python/agent.json)，无需 LLM 密钥或后端。输入为原图像素，不是缩放后的截图坐标。

```sh
python -m pip install -r integrations/python/requirements.txt
python integrations/python/pack.py samples/tissue.jpg integrations/python/agent.json -o demo.case.json --html demo.html
```

[Python 函数与输入定义](integrations/python/README.md) · [完整交接包](samples/demo.case.json) · [回执字段与匹配规则](integrations/FORMAT.md)

## 录一条自己的路线

在[工作台](index.html)打开图片，点「开始录制」。拖动、放大，在想讲的地方停一下。工作台记录稳定镜头的中心与倍率，跳过沿途移动和相似停留。也可以用图钉精确选点，补备注、调整顺序。点「分享」导出导览或挑战，原文件不会被改写。

同一套流程也适合地图辨位、工业缺陷教学和艺术品细节导览。[查看示例路线](samples/points.json) · [看连续回放](samples/replay.gif)

## 只有截图时

可选的 [Python 定位器](tracker/README.md) 给 Computer Use 工具使用。输入前后两张截图与第一次指点的位置，返回新坐标或拒绝原因。

**中位定位误差 0.11 px** · [实跑记录](tracker/demo.json)。仅限同一公开裁片的三个受控平移、缩放示例，不代表真实操作或临床表现。网页已知自身视窗变换，不依赖这个定位器。

![截图中的手工地标与重新定位结果](tracker/demo.jpg)

## 文件与隐私

- 支持 PNG、JPEG、WebP，不直接解析全分辨率 WSI。书签 JSON 只含路线、文件名、尺寸及可用的图像指纹，适合同一图像的协作。导入有覆盖确认；刷新前请导出。
- **导览、挑战及复习导览 HTML 含完整图片和文件名。** 复核页导出的 HTML 只含所选视野及其文字，但裁片组合仍可能覆盖原图，画面、编号和文字都可能泄露身份。回执不含图像，不代表不含敏感信息。文件未加密、未签名，校验用于防误配，不验证发送者。只用获授权、经人工核实脱敏的材料，只打开可信的 HTML。未导出内容刷新后丢失。
- 局部 JPEG 可能缩小、压缩或丢失上下文，不用于诊断。「已核对」只表示复核工作状态。本项目不自动脱敏，不自动满足任何医学数据合规要求。
- [示例图像来源](samples/SOURCE.md) 为 CAMELYON16，CC0 1.0。代码和自制标注采用 [MIT](LICENSE)，[Lucide 图标许可](web/lucide.LICENSE) 另附。

## 开发

直接打开 `review.html` 或 `index.html` 即可使用。修改 `web/` 源文件或 `samples/` 的输入 JSON 后，在项目根执行：

```sh
node tools/build.cjs
```

构建只需要 Node.js。安装 Playwright、Chromium 和上面的 Python 依赖后，运行下面的离线回归测试。复核测试覆盖原生网页裁片、Python 生成的 HTML、局部分享、错包拒绝及回执合并。QuPath 和 Skydive 不在自动化覆盖范围内。

```sh
node tests/browser.cjs
node tests/review.cjs
python -B -m unittest discover -s integrations/python -v
python -m pip install -r tracker/requirements.txt
python -B tracker/demo.py
python -B -m unittest discover -s tracker -v
```

### 复刻四段演示

另需 Node.js 18+、Playwright 1.45+ 及其 Chromium、Python 3.10+、Pillow、带 `libx264` 的 FFmpeg 和中文字体。默认通过 `fc-match` 查找 Noto Sans CJK SC Bold，也可用 `SLIDEANCHOR_FONT` 指定字体文件。项目根目录下执行：

```sh
node tools/film.cjs
```

[交接剧本](tools/film.cjs)和[教学剧本](tools/lessons.cjs)会操作公开样例，重开导出文件，核对裁片、回执及镜头列表。[渲染器](tools/render.py)将更新 `samples/films/` 中的 GIF 和 MP4。命令也会重新生成 `samples/mismatch.geojson`、`samples/remix.html` 和 `samples/retry.html`。
