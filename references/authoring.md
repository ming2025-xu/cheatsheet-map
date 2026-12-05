# 版式与组件规范

版面固定为 **1400px 宽、三列**。每列约 448px，卡片内容区约 424px。所有尺寸都按这个基准设计，不要改 `.sheet` 宽度或列数。

## 页面骨架

```html
<section class="sheet" id="p1">
  <div class="head">
    <div>
      <h1>总标题 <b>① 本页主题</b></h1>
      <div class="sub">副标题：控制在 60 字以内，必须一行显示</div>
    </div>
    <div class="nav">
      <span class="pill on">① 本页主题</span><span class="pill">② …</span>
      <span class="tag">1 / 6</span>
    </div>
  </div>
  <div class="body">
    <div class="col"> <!-- 卡片… --> </div>
    <div class="col"> <!-- 卡片… --> </div>
    <div class="col"> <!-- 卡片… --> </div>
  </div>
  <div class="foot">
    <span>左脚注</span><span>右脚注：示例以什么环境为准</span>
  </div>
</section>
```

**每张卡片上方必须紧贴一行注释**，名字全页唯一，`balance.js` 靠它识别卡片：

```html
<!-- ============ 卡片名 ============ -->
<div class="card t-blue">
  <div class="card-h"><span>卡片标题</span><span class="en">english tag</span></div>
  <div class="card-b"> … </div>
</div>
```

## 卡片主题色

`card` 上加 `t-*` 类决定该卡主色：`t-navy` `t-blue` `t-teal` `t-green` `t-olive` `t-purple` `t-magenta` `t-red` `t-orange` `t-brown` `t-slate`。同页相邻卡片换色，整页不超过 5 种。

## 组件速查

| 组件 | 写法 | 用途 |
|---|---|---|
| 段落 | `<p class="p">` | 正文 |
| 小字 | `<p class="s">` | 补充/次要信息 |
| 卡片内小标题 | `<h4>` | 自动取卡片主色 |
| 表格 | `<table class="compact">` | 默认紧凑；`class="grid"` 居中；`td.mono` 等宽 |
| 代码块 | `<pre class="code">` | 自动语法高亮；`tight` 收紧行距，`sm` 缩小字号 |
| 行内代码 | `<code>` 或 `<span class="ic">` | 表格/小盒内会自动换行 |
| 要点 | `<div class="note"><b>要点</b>：…</div>` | 灰底左边框 |
| 技巧 | `<div class="tip"><b>技巧</b>：…</div>` | 黄底虚线框 |
| 坑 | `<div class="warn"><b>坑</b>：现象 → 原因 → 解决</div>` | 红底框 |
| 键值表 | `<dl class="kv"><dt>名</dt><dd>释义</dd></dl>` | 两列对齐 |
| 项目符号 | `<ul class="bul">` / `<ol class="num">` | |
| 并排小盒 | `<div class="two">` 内放 `<div class="mini">` | 代码密集时改 `.two.v` 纵向堆叠 |
| 徽标 | `<span class="badge g|r|b|y">` | 绿/红/蓝/黄标签 |
| 位图 | `<div class="bits">` 内放 `<div class="bn">位名</div><div class="bv hi">值</div>` | 寄存器位域 |
| 接线条 | `<div class="conn"><span class="tg">接线</span> …</div>` | 模块开头讲清哪根线接哪 |
| 引脚标签 | `<div class="pinrow"><span class="pin">P3^7</span></div>` | 一行引脚清单 |
| 步骤条 | `<div class="steps"><div>第一步</div>…</div>` | 自动编号 |
| 波形容器 | `<div class="wave">` 内放 SVG | 时序图 |
| 分隔线 | `<hr class="sep">` | |

## 容量约束（超了就会难看）

- **代码行**：≤ 56 个字符。超过会自动折行（不会裁切），但观感变差。
- **表格首列**：必须显式给宽度，如 `<th style="width:74px">`。过窄会让「8 位自动重装」这类文字换行混乱。
- **表格单元格**：别放超过 2 个 `<code>`，否则撑宽列。
- **副标题 `.sub`**：必须一行。超过会把右上角页码 `.tag` 挤成竖排（`check.js` 会报）。
- **卡片高度**：建议 500~1200px。超过 1500px 考虑拆成两张；单张不到 300px 考虑合并。
- **每页总高**：三列各 1800~2600px 比较合适。三列高度差控制在 300px 内。

## SVG 示意图规范

- `viewBox` 宽度用 `0 0 420 H`（约等于卡片内容区），`width="100%"`，不写死像素宽。
- 字号 10~12px，线宽 1~1.6，文字用 `#1c2430` / `#5a6675`，强调色用 `#c2571a`（橙）或 `#b03636`（红）。
- 文字不要压线：给文字留 2px 以上间隙，或用 `paint-order="stroke"` + 白描边。
- 常见图型：引脚图、接线图、时序波形、流程图、内存分区图、行列矩阵。
- 复杂图宁可拆成两张卡片，也不要缩到看不清。

## 语法高亮

`project.json` 的 `lang` 字段选预设（见 `assets/lang.json`）：`none` `python` `c51` `c` `javascript` `java` `sql` `shell`。预设里 `cmt` 注释、`str` 字符串、`num` 数字、`dec` 装饰器/预处理、`kw` 关键字、`bi` 内置名。领域专有词汇（如寄存器名、API 名）应加进 `bi`，而不是塞进 `kw`。需要新语言时直接在 `assets/lang.json` 里加一项。

## 内容设计规则

一张卡片只解决一个问题，按这个顺序组织：

1. **是什么 / 什么时候用** —— 一句话
2. **怎么用** —— 表格或键值表给全貌
3. **示例** —— 可直接运行的完整片段，关键行用 `// ★` 注释标出为什么这么写
4. **坑** —— 红框写「现象 → 原因 → 解决」，不只列错误

每页末尾放一张**自测清单**卡片（18~20 题，括号内给答案要点），答不出就回到对应卡片——这是「复习」用途的关键。

页面顺序按**认知递进**排：地基 → 核心机制 → 常用模块 → 进阶与避坑。不要按资料来源的章节顺序排。
