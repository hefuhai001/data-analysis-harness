---
name: csv-profiler
description: 分析 CSV/Excel 数据文件质量，输出列类型、缺失率、唯一值与数值分布报告。当用户想先了解数据概况、检查数据质量时使用。
---

# CSV/Excel 数据质量分析

对当前工作目录下的数据文件生成质量报告。

## 步骤

1. 从 `ls -la` 确认目标文件名（通常用户消息里已给出）；
2. 运行分析脚本（把 `<文件名>` 替换为实际文件名）：

   ```bash
   python3 .skills/csv-profiler/profile.py "<文件名>"
   ```

3. 脚本会把完整报告写入 `profile_report.md` 并在 stdout 打印摘要；
4. 向用户解读报告：指出缺失率过高的列、类型混杂的列、明显的异常值，并给出清洗建议；
5. 把 `profile_report.md` 一并提供给用户下载。

## 注意

- 支持 .csv / .xlsx / .xls，脚本自动识别；
- 文件过大（>500MB）时先用 `head -100` 抽样预览再决定是否全量分析；
- 若缺依赖按报错 `pip install <包名>` 安装。
