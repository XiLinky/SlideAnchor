# 从 Agent 坐标生成离线复核页

Agent 或标注工具只给出矩形坐标，原图留在本机。打包脚本在本地裁出矩形、压缩为 JPEG，再把各区域和原图坐标嵌入可双击打开的复核页。**无需接入 Skydive API**，也不会代替你操作桌面。

## 直接运行

使用 Python 3.10+，在项目根目录执行：

```sh
python -m pip install -r integrations/python/requirements.txt
python integrations/python/pack.py samples/tissue.jpg integrations/python/agent.json -o demo.case.json --html demo.html
```

打开 `demo.html` 即可复核。已有复核页的接收者也可以只导入 `demo.case.json`。只需 JSON 时省略 `--html`，无需模板。指定其他本地模板时用 `--template`，只使用可信的 SlideAnchor 复核页。

## Agent 应输出什么

[agent.json](agent.json) 是可运行的完整样例。如下是最小输入：

```json
{
  "caseId": "CAM16-DEMO", "width": 1200, "height": 750,
  "regions": [
    {"id":"r1","x":414,"y":220,"w":300,"h":200,"label":"浅色圆点","note":"请复核圆点位置。"}
  ]
}
```

- 坐标从**源图左上角**开始，以原始像素为单位，向右、下为正。矩形包含左上、不含右下。若 Agent 在缩放视窗上标框，先换算回源图坐标。尺寸核对不能识别同尺寸的错误文件，请再核对编号和内容。
- 支持单帧、正向 PNG/JPEG/WebP，不直接解码 WSI。宽高须与输入图片一致，坐标和边长为整数，矩形不得为空、越界或恰好覆盖整张图。裁片长边最多 1280 像素，原图坐标不变。
- `caseId` 与区域 `id` 由 1–64 个英文字母、数字、下划线或短横线组成。每包 1–32 个区域，编号不重复，`label` 为 1–60 字符，`note` 可省略，最多 500 字符。JSON 包最多 48 MiB。
- 输出不带原文件名或 EXIF。**裁片可含敏感像素，多个框合起来仍可能覆盖全图。** 编号、名称、备注均可读，交接前请人工脱敏并确认授权。示例来自[公开训练图](../../samples/SOURCE.md)，不是病灶标注。

## 直接在 Python 里调用

```python
import json
from pathlib import Path
from integrations.python.pack import build_case, render_html

spec = json.loads(Path("integrations/python/agent.json").read_text(encoding="utf-8"))
case = build_case("samples/tissue.jpg", spec)
Path("review-copy.html").write_text(render_html(case), encoding="utf-8")
```

测试：`python -B -m unittest discover -s integrations/python -v`。
