# QuPath：只交接选区，把意见带回原片

适用于 **QuPath 0.5.1** 的 Groovy 脚本，使用内置 Script Editor，无需 Python 或额外插件。仅面向单平面 RGB 图像和矩形注释。已对照该版本的公开源码核查主要 API，本环境未安装 QuPath，**未完成真机验收**。先在公开图像和项目副本上试用。

## 操作

1. 在 QuPath 项目里用矩形工具框选视野，保存项目数据。选中需要交接的矩形注释。在 **Automate → Show script editor** 中打开 [export-case.groovy](export-case.groovy)，仅对当前图像运行。输入不包含姓名或病历号的交接编号，例如随机生成的 `teach-K7Q`。选一个不存在的 JSON 文件。
2. 在 SlideAnchor 的复核页面点「载入」，选择这个 JSON。核对局部图、填写复核状态和意见，必要时点击局部图记录指点。导出 **GeoJSON 回执**。回执不含图像，不需要把整张切片发给对方。
3. 回到**原项目中原切片**，不要删除、重画或移动原矩形。在 Script Editor 运行 [import-review.groovy](import-review.groovy)，手工输入相同交接编号，选 GeoJSON。核对预览后确认，新注释会加入当前图像。查看备注与坐标，人工核对后再保存。不要以原生 GeoJSON 导入替代这个步骤，否则会绕过身份与几何校验。

回写时，交接编号、全图宽高、原注释 UUID、原始矩形边界必须都匹配。任一项不符则整批拒绝，不根据相同尺寸猜测切片。其他来源没有对应原注释 UUID 的回执不能用本脚本回写。只追加 `verified` 与 `discuss`，不修改原注释；说明中保留来源、意见及可选的全分辨率指点。相同交接编号和原注释 UUID 在当前图像中已导入过则跳过，新一轮请换交接编号。预览最多展示前八项，确认针对整批。

## 数据范围

- 输出 `slideanchor.case/v1`，编号限 1–64 位英文字母、数字、下划线和连字符。坐标采用 level 0 像素、左上原点，向右、向下递增。矩形取半开区间 `[x,x+w) × [y,y+h)`，分数边缘向内取整，不加边、不含覆盖层。视野 ID 是原注释 UUID，标题为自动编号，不导出原注释名称、描述、切片路径或患者元数据。
- 每包 1–32 个矩形；只取 Z0、T0。拒绝出界、过窄或过大的选区，单框最长边不超过 16384 像素且面积不超过 6400 万像素。输出 JPEG 长边最多 1280 像素，JSON 不超过 16 MiB，回执不超过 1 MiB。缩略 JPEG 会丢失细节，指点的整数坐标不是亚像素精度保证。非临床诊断用途。
- 选区中可能含有直接烧录的身份信息。编号、UUID、坐标、病例关联和意见也可能构成可关联的个人数据。文件**未加密、未签名**；编号和几何校验防误操作，不验证发送人身份。不上传到未获批准的服务。仅处理获授权和经核实已脱敏的材料，按机构批准的方式传输、保管和删除。本工具不自动满足 GDPR 或其他隐私法规。

## 真机验收清单

在测试项目内保存两个矩形，交接后给其中一个填写「需讨论」并指点，另一个保留「待复核」。预期只有一个新注释且说明含指点；重新回写不新增；输错编号、移动原矩形或换至同尺寸不同注释的图像应拒绝。取消确认也不应有新增注释。

源码定位：[Dialogs](https://github.com/qupath/qupath/blob/v0.5.1/qupath-gui-fx/src/main/java/qupath/lib/gui/dialogs/Dialogs.java) · [ImageServer](https://github.com/qupath/qupath/blob/v0.5.1/qupath-core/src/main/java/qupath/lib/images/servers/ImageServer.java) · [PathObject](https://github.com/qupath/qupath/blob/v0.5.1/qupath-core/src/main/java/qupath/lib/objects/PathObject.java) · [PathObjectHierarchy](https://github.com/qupath/qupath/blob/v0.5.1/qupath-core/src/main/java/qupath/lib/objects/hierarchy/PathObjectHierarchy.java)。
