#!/usr/bin/env python3
"""CSV/Excel 数据质量分析脚本：输出列类型、缺失率、唯一值与数值分布。

用法: python3 profile.py <数据文件>
输出: stdout 摘要 + profile_report.md 完整报告
"""
import sys
from pathlib import Path

import pandas as pd


def load(path: str) -> pd.DataFrame:
    suffix = Path(path).suffix.lower()
    if suffix in (".xlsx", ".xls"):
        return pd.read_excel(path)
    return pd.read_csv(path)


def describe_column(s: pd.Series) -> dict:
    info = {
        "dtype": str(s.dtype),
        "缺失数": int(s.isna().sum()),
        "缺失率": f"{s.isna().mean():.1%}",
        "唯一值数": int(s.nunique(dropna=True)),
    }
    if pd.api.types.is_numeric_dtype(s):
        d = s.describe()
        info.update({
            "均值": round(float(d["mean"]), 4),
            "标准差": round(float(d["std"]), 4),
            "最小值": d["min"],
            "最大值": d["max"],
        })
    else:
        top = s.value_counts(dropna=True).head(3)
        info["高频值"] = ", ".join(f"{k}({v})" for k, v in top.items())
    return info


def main() -> None:
    if len(sys.argv) < 2:
        print("用法: python3 profile.py <数据文件>")
        sys.exit(1)
    path = sys.argv[1]
    df = load(path)

    lines = [f"# 数据质量报告：{path}", ""]
    lines += [f"- 行数：{len(df)}", f"- 列数：{df.shape[1]}", f"- 内存占用：{df.memory_usage(deep=True).sum() / 1e6:.1f} MB", ""]

    for col in df.columns:
        lines += [f"## {col}", ""]
        for k, v in describe_column(df[col]).items():
            lines.append(f"- {k}：{v}")
        lines.append("")

    # 数值列相关性
    num = df.select_dtypes("number")
    if num.shape[1] >= 2:
        lines += ["## 数值列相关性（|r|>0.5）", ""]
        corr = num.corr()
        for i, a in enumerate(corr.columns):
            for b in corr.columns[i + 1:]:
                r = corr.loc[a, b]
                if abs(r) > 0.5:
                    lines.append(f"- {a} × {b}：r={r:.2f}")
        lines.append("")

    report = "\n".join(lines)
    Path("profile_report.md").write_text(report, encoding="utf-8")

    # stdout 摘要
    print(f"行数={len(df)} 列数={df.shape[1]}")
    high_na = df.isna().mean()
    bad = high_na[high_na > 0.3]
    if len(bad):
        print("缺失率>30% 的列：", ", ".join(f"{c}({v:.0%})" for c, v in bad.items()))
    print("完整报告已写入 profile_report.md")


if __name__ == "__main__":
    main()
