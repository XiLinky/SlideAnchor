# 演示图与标注来源

[tissue.jpg](tissue.jpg) 来自 Computational Pathology Group, Radboud University Medical Center 的 [CAMELYON16 公开数据集](https://camelyon-dataset.s3.amazonaws.com/CAMELYON16/README.md)。原图为训练集 [tumor_098.tif](https://camelyon-dataset.s3.amazonaws.com/CAMELYON16/images/tumor_098.tif)，按[数据方声明](https://camelyon-dataset.s3.amazonaws.com/CAMELYON16/license.txt)采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。图像沿用 CC0，不因本项目代码许可而改变。

裁剪方式：以全分辨率为第 0 层，在第 5 层（3072 × 3584）解码原始图块，以该层左上角为原点，截取 `[1260, 2460) × [1510, 2260)` 的矩形。未旋转、未缩放、未调色。导出为 1200 × 750 RGB JPEG（质量 95，4:4:4），不传递原图元数据。文件 SHA-256：`1cd513769db9293d8a4d5763c2d8102cb0f6fa671fbe886827e609366f955aba`。

[points.json](points.json) 是本项目目视选取的三个演示地标，以裁剪后图像的左上角为 `(0, 0)`，横轴向右、纵轴向下，单位为原图像素，不是当前屏幕像素。地标仅用于测试平移和缩放后的位置恢复，**不是 CAMELYON 官方标注，也不表示病变、诊断结论或专家意见**。
