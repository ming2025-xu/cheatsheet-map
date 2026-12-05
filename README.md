# cheatsheet-map

把任意主题的零散资料（笔记、教程、源码、截图）整合重排成一套**高密度三栏速查地图**的 WorkBuddy 技能。

每页输出一张 2 倍高清 PNG（2800px 宽，可打印贴墙），外加一份可连续滚动、右上角标签可跳转的全套 HTML。

它不只是「把资料排成图」，而是**按复习的认知顺序重排内容**：去重、补缺，每个知识点配「是什么 / 怎么用 / 可运行示例 / 常见坑」，每页末尾加自测清单。

## 效果

已用于两套成品：

| 项目 | 页数 | 主题 |
|---|---|---|
| Python 速查地图 | 6 张 | 地基 → 容器 → 流程控制与异常 → 函数装饰器模块 → 类与面向对象 → 进阶与避坑 |
| 51 单片机速查地图 | 7 张 | 芯片与最小系统 → C51 与 GPIO → 中断与定时器 → 串口与通信 → 显示与按键 → 传感器与电机 → 进阶与避坑 |

每页 8~12 张卡片，含 SVG 示意图（引脚图、接线图、时序图、流程图）、可直接运行的代码片段、红框标注的坑，以及 18~20 题自测清单。

## 安装

把整个目录放到 WorkBuddy 的用户技能目录下：

```
~/.workbuddy/skills/cheatsheet-map/
```

Windows 路径为 `C:\Users\<用户名>\.workbuddy\skills\cheatsheet-map\`。

装好后在新对话里说一句「**做一份 X 的速查地图**」即可触发。

## 工作流程

1. **摸清资料** —— 从资料库和本地磁盘找一手资料，读真实源码确认引脚、配置、API 名
2. **确认方向** —— 问 2~3 个会显著影响成品的问题（示例以什么为准、内容比重、图的重点）
3. **规划页面** —— 按认知递进排页，每页末尾一张自测清单
4. **搭脚手架** —— `scaffold.js` 生成模板、页面骨架并装依赖
5. **写内容** —— 按 `references/authoring.md` 的组件规范填卡片
6. **体检 + 平衡列高** —— `check.js` 查问题，`balance.js` 自动求解最优三列分配
7. **出图 + 目视检查** —— `render.js` 出图，`preview.js` 切段后逐段看
8. **交付** —— 全套 HTML + 各张 PNG

## 目录结构

```
cheatsheet-map/
├── SKILL.md                      # 技能主文件：触发条件 + 8 步流程
├── scripts/
│   ├── scaffold.js               # 按 project.json 生成模板与页面骨架、装依赖
│   ├── check.js                  # 一站式体检：列高/溢出/裁切/页码/导航/结构
│   ├── balance.js                # 自动求解最优三列分配并重写页面
│   ├── render.js                 # 出 PNG + 全套 HTML
│   ├── preview.js                # 切段供目视检查
│   ├── verify.js                 # 校验成品 HTML 的锚点、高亮、真实点击跳转
│   └── lib.js                    # 公共库：配置读取、浏览器查找、页面拼装
├── references/
│   ├── authoring.md              # 版式与组件规范、容量约束、SVG 规范、内容设计规则
│   └── pitfalls.md               # 两个真实项目踩过的 20 个坑
└── assets/
    ├── template.html             # 版式与样式母版（1400px 三栏）
    ├── page-skeleton.html        # 页面骨架
    ├── lang.json                 # 语法高亮预设（8 套）
    └── project.example.json      # 项目配置示例
```

## 脚本

全部脚本用 `--project <项目目录>` 指定项目，会自动查找 Edge / Chrome（也可用环境变量 `CHROME_PATH` 指定）。

```bash
node scripts/scaffold.js <项目目录>              # 建工程
node scripts/check.js   --project <项目目录>      # 全量体检
node scripts/balance.js --project <项目目录> p1   # 自动平衡三列
node scripts/render.js  --project <项目目录>      # 出图
node scripts/preview.js --project <项目目录> p1 3 # 切 3 段
node scripts/verify.js  --project <项目目录>      # 校验成品
```

`check.js` 一次查清：列高差、元素溢出、代码裁切、页码被挤换行、导航高亮错位、`<div>` 配对、卡片注释重名。

`balance.js` 测量每张卡片高度后求解最优三列分配（优先保持阅读顺序，其次让三列等高），支持 `--pin "1:卡片名"` 强制落列、`--dry` 只看方案。

## 定制

- **换语言高亮**：`project.json` 的 `lang` 字段选预设，内置 `none` `python` `c51` `c` `javascript` `java` `sql` `shell`；需要新语言时在 `assets/lang.json` 加一项
- **改配色**：编辑 `assets/template.html` 里的 `.t-*` 主题色类
- **改版式**：`assets/template.html` 固定 1400px 三栏，改动后需重跑 `check.js` 全量体检

## 依赖

- Node.js 18+
- Edge 或 Chrome（脚本自动查找）
- `puppeteer-core`（`scaffold.js` 会自动安装到项目目录）

## License

MIT
