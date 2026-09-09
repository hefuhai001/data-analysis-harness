# Skill 示例目录

本目录存放可直接导入后台（`/admin/skills`）的示例 Skill。每个 Skill 是一个文件夹：

```
skills/<skill-name>/
├── SKILL.md     # 必需：frontmatter（name/description）+ 给模型看的操作说明
└── *.py|*.sh|*.R  # 可选：脚本文件，导入时内容会合并为 JSON 存入数据库
```

## 导入方法

1. 打开管理后台 → **Skills** → 新增；
2. 「SKILL.md 正文」框：粘贴对应文件夹的 `SKILL.md` 全文（含 `---` frontmatter）；
3. 「脚本」框：把文件夹里每个脚本的内容转成 JSON 对象，键为文件名：
   ```json
   { "profile.py": "…profile.py 的完整内容…" }
   ```
4. 点「创建」后，启用中的 Skill 会自动出现在主代理提示词清单里。

## 编写要点

- `description` 写清「这个 Skill 做什么、什么场景该用」，模型靠它决定是否加载（只占几十 token）；
- 正文用**祈使句步骤**写清脚本怎么调用（脚本会被写入沙箱工作目录的 `.skills/<name>/` 下）；
- 脚本从 stdin/参数接收数据，把结果打印到 stdout，不要写死绝对路径；
- 脚本只依赖沙箱预装环境（python3/pandas、R/tidyverse，缺依赖可指示模型 pip 安装）。

## 安全提醒

Skill 内容由管理员维护、会进入模型上下文并被执行，请只导入可信来源的 Skill。
