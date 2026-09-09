---
name: plot-style
description: 统一数据分析图表的视觉风格。生成任何 matplotlib/seaborn 图表前都应使用，保证输出美观一致。
---

# 图表风格规范

生成图表前先执行以下设置，保证所有输出风格统一、可直接用于报告。

## 每次绘图前的固定步骤

```python
import matplotlib
matplotlib.use("Agg")  # 无显示环境必须
import matplotlib.pyplot as plt

plt.rcParams.update({
    "figure.dpi": 150,          # 清晰度
    "savefig.bbox": "tight",    # 防止标签被裁剪
    "font.size": 12,
    "axes.grid": True,
    "axes.grid.axis": "y",      # 仅横向网格
    "axes.spines.top": False,   # 去掉上/右边框
    "axes.spines.right": False,
    "axes.titlesize": 14,
    "figure.facecolor": "white",
})
```

## 命名与配色

- 每张图必须有标题（说明"什么指标、什么对象"），坐标轴必须有带单位的标签；
- 多系列时用默认配色即可，但**同一指标在不同图中保持同色**；
- 中文标签乱码时，执行 `fc-list :lang=zh` 查找可用中文字体并设置 `font.sans-serif`，找不到则改用英文标签并在回复中说明；
- 保存为 PNG 放在当前目录，文件名用英文短横线命名（如 `monthly-sales.png`）。
