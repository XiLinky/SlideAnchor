# SlideAnchor 交接格式 v1

图像坐标系为原图左上原点，x 向右、y 向下，单位为整数像素，**不是经纬度或屏幕坐标**。QuPath 使用 level 0，示例使用 1200 × 750 裁片本身，不是原始 WSI。单平面 RGB，无旋转或重投影元数据。裁片可下采样，坐标回投不补回细节。

## 交接包

[可导入的完整 JSON](../samples/demo.case.json) · [无图片的 Agent 输入](python/agent.json) · [打包函数](python/pack.py)

```json
{
  "schema":"slideanchor.case/v1",
  "caseId":"CASE-01", "width":1200, "height":750,
  "regions":[
    {"id":"r1","label":"视野 01","note":"","x":414,"y":220,"w":300,"h":200,
     "data":"data:image/jpeg;base64,..."}
  ]
}
```

- 以 UTF-8 编码。包不超过 48 MiB，包含 1 至 32 个视野。匿名 caseId 和包内唯一 id 各为 1 至 64 位英文字母、数字、下划线或短横线。label 非空，最多 60 字符；note 可选，最多 500 字符。QuPath 脚本另有更严限制。
- 图像尺寸为正整数。矩形范围为半开区间 `[x,x+w) × [y,y+h)`，非空且在图内，单框不得覆盖全图。data 是同向、按框裁剪的 JPEG data URL，长边不超过 1280。不接受网络 URL。按边界等比例缩小时，点回投为 `x + floor(u*w/displayWidth)` 和 `y + floor(v*h/displayHeight)`；u、v 相对当前渲染的裁片左上角。
- 可选复核字段为 status（pending、verified、discuss），comment（最多 1000 字符），focusX 和 focusY（必须同时存在且为框内原图整数坐标）。缺省为待复核、空意见和无指点。状态不是诊断。生成新任务时建议不传意见及状态。
- 只有按约定实现的生产端能保证裁片内容正确。网页无法证明任意第三方传入的 JPEG 与它声明的区域一致，转发 HTML 会保留这些 JPEG 数据。

## 回执

[仅第二个视野的真实导出](../samples/return.geojson)。GeoJSON 结构的 FeatureCollection，顶层 schema 为 `slideanchor.receipt/v1`，每项是一个 Polygon 矩形，不表示地理空间数据。顶点依次为左上、右上、右下、左下、左上。properties 包含：

- caseId、slideWidth、slideHeight、regionId、label、imageDigest：匹配源记录；imageDigest 是**整个 JPEG data URL 字符串**（含前缀）按 UTF-8 计算的 SHA-256 小写十六进制。重编码、转换格式或换图后应重新分发，不能复用旧回执。
- status、comment、可选 focusX / focusY：复核状态、意见与指点；objectType 为 annotation，name 同 label。无图像。网页接收方应打开原交接包，点击「载入」选择回执。
- 回执可仅含部分区域，必须为非空、不重复的子集。浏览器校验每条的编号、尺寸、原图矩形、标签和图像指纹，整批通过且人工确认后，替换这些视野的复核字段，不改其他视野。不是逐字段合并；多人修改同一区域时按最后一次确认覆盖，不自动消解冲突。
- [QuPath 回写](qupath/README.md) 在原项目按 UUID 和原始几何匹配追加注释，不重算 JPEG 指纹，不适用于任意第三方 GeoJSON。指纹只能帮助防止误配，不是签名、认证或安全传输。
