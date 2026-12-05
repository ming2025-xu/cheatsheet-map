---
name: cheatsheet-map
description: 把一个主题的零散资料整合重排成一套「速查地图」——多张高密度、三栏排版的知识卡片图（PNG + 可连续滚动的 HTML），每张带示意图、可运行示例、常见坑和自测清单。当用户要求「做一份 X 的速查图/速查表/速查地图/复习图/知识卡片图」「把这几份资料整合成一张图」「照这个风格再做一套 Y 的图」时使用。已用于 Python 与 51 单片机两套成品。
agent_created: true
---

# 速查地图生成

把一个主题的零散资料（多份笔记、教程、源码、截图）整合重排成一套**高密度三栏速查图**：每页一张 PNG（2800px 宽，2 倍高清，可打印贴墙），外加一份可连续滚动、右上角标签可跳转的全套 HTML。

核心价值不是「把资料排成图」，而是**按复习的认知顺序重排内容**：去重、补缺、每个知识点配「是什么 / 怎么用 / 可运行示例 / 常见坑」，每页末尾加自测清单。

## 何时使用

- 用户要求做某主题的速查图 / 速查表 / 速查地图 / 复习图 / 知识卡片图
- 用户给了几张同主题的图或资料，要求「整合整理成一套更好查的」
- 用户说「照上次那套的风格再做一份 X 的」

不适用：单张简单图表、PPT、纯文字文档——那些用别的技能。

## 流程

### 1. 摸清资料（不要跳过）

优先从用户资料库和本地磁盘找一手资料，不要凭记忆写：

- 用 `knowledge_search` 找资料库里的相关空间/文档；命中后用 `library` 技能读取目录结构，把文档清单拉出来。
- 用 `Bash` 列本地目录（如 `G:\学习\...`），**读真实源码**确认引脚、配置、API 名——写错一个寄存器位名整张图就废了。
- 用户提供参考图时，用 `ViewImage` 逐张看，记录它们各自覆盖了什么、缺什么、重叠什么。

### 2. 确认方向（问 2~3 个问题就够）

用 `AskUserQuestion` 确认会显著影响成品的决策，典型是：

- **示例以什么为准**（哪块开发板 / 哪个版本 / 哪个框架）——决定代码能否直接跑
- **内容比重**（如汇编 vs C、原理 vs 实战）
- **图的重点**（接线+代码+时序 / 偏电路 / 偏代码）

不要问「要几页」「要什么配色」这类自己可以定的。

### 3. 规划页面

按**认知递进**排页，不要按资料来源的章节顺序：地基 → 核心机制 → 常用模块 → 进阶与避坑。

- 每页 8~12 张卡片，三列各 1800~2600px 高
- 单页内容超 7500px 就拆成两页，不要硬压
- 每页末尾一张自测清单卡片（18~20 题，答案放括号里）

写 `project.json`（可从 `assets/project.example.json` 复制）：

```json
{
  "title": "Linux 命令速查地图",
  "outPrefix": "Linux命令速查地图",
  "lang": "shell",
  "foot": "示例以 Ubuntu 22.04 / bash 为准",
  "pages": [
    { "id": "p1", "nav": "① 文件与目录", "file": "文件与目录", "sub": "路径 · 目录操作 · 权限" }
  ]
}
```

`lang` 可选 `none` `python` `c51` `c` `javascript` `java` `sql` `shell`，需要新语言时在 `assets/lang.json` 加一项。

### 4. 搭脚手架

```bash
node <skill>/scripts/scaffold.js <项目目录>
```

会生成 `build/template.html`（注入标题与高亮配置）、各页骨架、`out/` `preview/`，并安装 `puppeteer-core`。

### 5. 写内容

编辑 `build/pN.html`。**先读 `references/authoring.md`**——里面是全部组件写法、容量约束（代码行 ≤56 字符、表格首列必须设宽、副标题必须一行）和 SVG 规范。

要点：
- 卡片上方必须紧贴 `<!-- ============ 卡片名 ============ -->`，名字全页唯一
- 每个模块开头用 `.conn` 接线条 / `.pinrow` 说清接线或前置条件
- 示意图用 SVG（引脚图、接线图、时序图、流程图），`viewBox` 宽 420
- 示例代码可直接运行，关键行用 `// ★` 注释标出为什么
- 每个坑用 `.warn` 写「现象 → 原因 → 解决」
- 内容体量不够时，补充主流教程普遍会讲但原资料缺失的部分

### 6. 体检 + 平衡列高

```bash
node <skill>/scripts/check.js   --project <项目目录>            # 全量体检
node <skill>/scripts/balance.js --project <项目目录> p1          # 自动重排三列
node <skill>/scripts/check.js   --project <项目目录> --quiet     # 复查
```

`check.js` 一次查清：列高差、元素溢出、代码裁切、页码换行、导航高亮错位、`<div>` 配对、卡片注释重名。有 ❌ 就修到全绿。

`balance.js` 测量每张卡片高度后求解最优三列分配（优先保持阅读顺序，其次让三列等高），直接重写页面文件。可用 `--pin "1:卡片名"` 强制某卡片落某列，`--dry` 只看方案。**不要手动挪卡片**——`references/pitfalls.md` 里记了手挪导致卡片跑到列容器外的坑。

### 7. 出图 + 目视检查

```bash
node <skill>/scripts/render.js  --project <项目目录>           # PNG + 全套 HTML
node <skill>/scripts/preview.js --project <项目目录> p1 3       # 切 3 段供目视检查
node <skill>/scripts/verify.js  --project <项目目录>           # 校验成品导航与跳转
```

`check.js` 查不出「示意图文字压线」「表格语义错乱」这类问题，**必须用 `ViewImage` 逐段看**。发现缺陷就回到第 5 步改，改完重跑 6→7。

### 8. 交付

用 `present_files` 交付，顺序：全套 HTML 第一（方便屏幕复习），然后各张 PNG。最后用文字说明：每页主题、相比原资料扩展了什么、文件路径。

## 脚本一览

| 脚本 | 作用 |
|---|---|
| `scaffold.js` | 按 `project.json` 生成模板与页面骨架、装依赖 |
| `check.js` | 一站式体检（列高/溢出/裁切/页码/导航/结构），`--json` 输出高度 |
| `balance.js` | 自动求解最优三列分配并重写页面 |
| `render.js` | 出 PNG + 全套 HTML |
| `preview.js` | 切段供目视检查 |
| `verify.js` | 校验成品 HTML 的锚点、高亮、真实点击跳转 |

全部脚本用 `--project <项目目录>` 指定项目；`lib.js` 是公共库，会自动查找 Edge/Chrome（也可用环境变量 `CHROME_PATH` 指定）。

## 参考文件

- `references/authoring.md` —— 页面骨架、组件写法、容量约束、SVG 规范、内容设计规则。**写内容前必读。**
- `references/pitfalls.md` —— 两个真实项目踩过的 20 个坑。**开工前扫一遍。**
- `assets/template.html` —— 版式与样式母版（1400px 三栏）
- `assets/page-skeleton.html` —— 页面骨架
- `assets/lang.json` —— 语法高亮预设
- `assets/project.example.json` —— 项目配置示例
