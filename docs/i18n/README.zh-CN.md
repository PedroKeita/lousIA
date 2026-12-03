# LousIA

[English](../../README.md) · [Português](README.pt-BR.md) · [Español](README.es.md) · [日本語](README.ja.md) · **简体中文** · [Русский](README.ru.md)

一个 **MCP** 服务器，为 Claude（Desktop 或 Code）提供一块白板。你和 Claude 对话，Claude 调用 LousIA 的工具，本地页面（基于 [Excalidraw](https://github.com/excalidraw/excalidraw)）实时显示正在绘制的图。

![LousIA 实时绘制一节课](../demo.gif)

它使用你的 Claude 订阅运行，不需要 Anthropic API 密钥。最初的设计笔记（葡萄牙语）在 [tutor-lousa-ia.md](../tutor-lousa-ia.md)。

> Claude 读取的工具说明和教学指令是巴西葡萄牙语写的，所以课程默认用葡萄牙语。让 Claude 用其他语言讲课即可切换。

## 快速开始

要求：**Node.js 22 或更高版本**，以及 Claude Desktop 或 Claude Code。

```bash
git clone <本仓库> lousia
cd lousia
npm install
npm run build        # 构建 web/dist（页面）和 dist/server.js（MCP 服务器）
```

把服务器添加到 Claude（见下文），然后说：**"一边在白板上画图，一边讲解 REST API 是怎么工作的"**，并打开 **http://localhost:5175**。

### 推荐：以服务方式运行服务器

只运行一个常驻服务器，所有对话都连接它（不会抢端口，也不用重启 Claude Desktop）：

```bash
npm run service install   # Windows（WinSW，需在管理员终端中运行）、Linux（systemd 用户服务）或 macOS（launchd）
npm run mcp:config        # 显示要粘贴到 Claude Desktop 的配置（通过 mcp-remote）和 Claude Code 的命令
```

在 http://127.0.0.1:5175/health 检查运行状态。PM2、MCP Inspector、Uptime Kuma 和 Tailscale 的用法见 [deploy/README.md](../../deploy/README.md)。

### 另一种方式：让 Claude 启动服务器

**Claude Code**

```bash
claude mcp add lousia -- node "/path/to/lousia/dist/server.js"
```

**Claude Desktop**：打开 `claude_desktop_config.json`（设置 → 开发者 → 编辑配置），添加：

```json
{
  "mcpServers": {
    "lousia": {
      "command": "node",
      "args": ["/path/to/lousia/dist/server.js"],
      "env": { "LOUSA_PORT": "5175" }
    }
  }
}
```

保存后重启 Claude Desktop。

## 配置

所有变量都是可选的，说明见 [.env.example](../../.env.example)。可以在 Desktop 配置的 `env` 块中设置，也可以把 `.env.example` 复制为项目根目录下的 `.env`。服务器启动时读取 `.env`；Desktop 配置中的值优先。

| 变量 | 用途 | 默认值 |
|---|---|---|
| `LOUSA_PORT` | 白板端口 | `5175` |
| `LOUSA_MODOS` | 工具组：`basic`、`languages`、`exam`、`flashcards`、`obsidian` 或 `all` | `basic` |
| `LOUSA_ARCHIVE` | 设为 `1` 时，开始新课程会归档上一节课，并启用 `board_archive` | 关闭 |
| `LOUSA_OBSIDIAN` | Obsidian 仓库（vault）路径 | — |
| `LOUSA_PASTAS_IMAGENS` | 允许使用本地图片的文件夹（用 `;` 分隔） | 无 |
| `LOUSA_DADOS_DIR` / `LOUSA_CACHE_DIR` | 数据文件夹和图片缓存文件夹 | `.lousa-cache` |
| `LOUSA_ORIGENS` | 页面额外允许的 https 来源（例如 `tailscale serve` 的地址） | 无 |

## 工具

| 工具 | 输入 | 作用 |
|---|---|---|
| `board_step` | `nodes?`、`edges?`、`notes?`、`tables?`、`highlight?`、`zoom?` | **主要工具：** 一次调用完成课程的一个完整步骤（一个想法），一次性应用。只要有一部分无效，就什么都不应用。`tables`：`{id, title?, columns（2–5 列；首列为空表示行标签）, rows（最多 12 行）}`；相同 `id` 会替换 |
| `board_clear` | `title` | 开始新课程（设置 `LOUSA_ARCHIVE=1` 时归档上一节课） |
| `board_image` | `id`、`source`（URL 或本地文件）**或** `svg`（最大 20 KB）、`caption`、`size?: "small" \| "medium" \| "large"` | 放置一张图片或 Claude 绘制的 SVG，带说明文字，**作为图中的一个节点** |
| `board_search_image` | `term`（英文） | 在 Wikimedia Commons 搜索可自由使用的图片，返回带 URL 和许可证的候选 |
| `board_delete` | `ids: string[]` | 删除元素（删除节点会连带删除其连线）；不存在的 id 会给出警告 |
| `board_edit` | `id`、`text?`、`size?`、`adjust?: "increase" \| "decrease"`、`color?`、`place?` \| `next_to?` \| `below?` \| `auto?` | 修改文字、大小和颜色，或移动元素（`auto` 让它回到自动布局） |
| `board_highlight` | `id`、`style?: "circle" \| "underline" \| "blink"`，或 `place?` / `x`、`y`（0 到 1）和 `radius?` | 临时高亮（约 3 秒）。使用 `place` 或 `x,y` 时，会圈出元素**内部**的某个点（例如地图上的某个州）。不改变状态 |
| `board_zoom` | `target: id \| "all"`、`level?`（1 = 100%） | 把镜头拉近到某个元素，或回到整块白板 |
| `board_view` | — | 把白板截成图片，供 Claude 检查布局 |
| `board_read` | `detail?: "summary" \| "full"` | 白板摘要：带 id 的元素、连线、笔记、表格，以及**用户的标注**（最新的在前，附带每个标注覆盖、接触或靠近的元素） |
| `board_correction` | `wrong`、`right`、`explanation?`、`language: "en" \| "es"`、`id?` | `languages` 模式：写入**批改**栏 |
| `board_vocabulary` | `word`、`translation`、`example`、`language`、`id?` | `languages` 模式：单词卡 |
| `board_hide` / `board_reveal` | `ids`（reveal 也可用 `"all"`） | `exam` 模式：在不改变布局的情况下用"?"遮住元素，之后再显示 |
| `board_flashcards` | `extras?: {front, back}[]` | `flashcards` 模式：把课程变成间隔重复卡片 |
| `board_archive` | `action: "list" \| "delete"`、`file?`、`all?` | 仅在 `LOUSA_ARCHIVE=1` 时可用：列出或永久删除已归档的课程 |
| `obsidian_search` / `obsidian_save_lesson` | `query` / `summary?` | `obsidian` 模式：搜索你的笔记，并把课程保存为笔记 |

可用的值：
- 节点 `kind`：`actor`、`process`、`data`、`concept`、`external`。
- 笔记 `style`：`keyword`、`list`、`formula`。
- 文字 `size`：`small`、`medium`、`large`、`title`。
- `place`：`center`、`top`、`bottom`、`left`、`right`、`top_left`、`top_right`、`bottom_left`、`bottom_right`。
- 颜色：固定的一组颜色名称（`black`、`grey`、`blue`、`red`、`green`…），不使用十六进制。

Claude **从不传坐标**：布局是自动的（ELK）。错误会带 `isError` 返回，并说明该如何修正。

### 页面上

- **取景：** 每次变化后镜头都会框住整块白板。如果你缩放或拖动，它会暂停 15 秒。
- **标注：** **你**画的内容会作为"标注"发送到服务器，并记录每个标注覆盖或接触的元素。Claude 就是靠它回答"这是什么？"（`board_read`）。
- **手动修改：** 在页面上删除课程元素，服务器上也会删除；移动元素（或调整图片大小）会被保留。
- **素材库：** Excalidraw 的素材库面板（右上角）可以载入 `.excalidrawlib` 文件。

### Obsidian

在 **`LOUSA_OBSIDIAN`** 中设置仓库路径，并启用 `obsidian` 模式。

- **`obsidian_search`：** 按标题（权重更高）和内容搜索你的 `.md` 笔记，返回最相关的 5 条及摘录，供 Claude 引用 `[[笔记名]]`。忽略 `.obsidian/` 和 `.trash/`。
- **`obsidian_save_lesson`：** 创建 `LousIA/YYYY-MM-DD - <标题>.md`，包含摘要、概念、关系、笔记、批改、词汇和抽认卡（*Spaced Repetition* 插件的 `正面::背面` 格式），并在 `LousIA/anexos/` 中保存一张**白板 PNG**。
- **安全：** 只在**仓库内部**读写；指向外部的链接会被忽略，不会覆盖任何笔记。

### 抽认卡

- 卡组保存在 `.lousa-cache/flashcards.json`，每张卡都有 SM-2 复习计划。
- **复习：** 页面上的 **"Revisar (N)"** 按钮会打开今天到期的卡片。
- **Anki：** `http://localhost:5175/api/flashcards.csv` 下载所有卡片（`正面;背面`）。
- **安全：** API 只接受来自 LousIA 自身页面的回答（检查 `Origin`）。

### 图片

- **作为节点：** 图片是图中的一个节点，计入 12 个节点的上限，可以通过 `id` 连线。
- **由谁下载：** 由**服务器**下载、校验并保存到 `.lousa-cache/imagens/<sha256>.<ext>`；页面从 `http://localhost:5175/images/...` 加载。
- **校验：** 只允许公开的 `http(s)`（拒绝私有 IP，包括经 DNS 解析得到的，并重新校验重定向）；类型由内容判断；上限 5 MB、10 秒。
- **SVG：** 经过净化（没有 `script`、`foreignObject`、`on*` 事件、`<style>` 或外部链接），并以阻止一切的 CSP 提供。
- **本地文件：** 只能在 `LOUSA_PASTAS_IMAGENS` 列出的文件夹内（使用完整路径）。

### 保存白板

- 状态保存在 `.lousa-cache/lousa.json`，每次变化都会写入（带防抖和原子写入），启动时加载。
- 文件损坏时：白板从空开始，损坏的文件保存为 `lousa.json.bad`。
- 设置 `LOUSA_ARCHIVE=1` 时，`board_clear` 会把上一节课归档到 `.lousa-cache/historico/`。
- 旧版本保存的文件（葡萄牙语字段名）在打开时会自动转换。

### 节省 token

工具定义会随**每一条**消息发给 Claude，所以 LousIA 尽量让它们保持精简：
- "教师手册"只在服务器指令中发送一次（[instructions.ts](../../server/src/interfaces/mcp/instructions.ts)）。
- `LOUSA_MODOS` 只启用你用到的工具组。
- `board_step` 一次调用应用一个完整的想法。
- 归档默认关闭，这样也会把 `board_archive` 从列表中去掉。
- 如果工具列表超出预算（基本模式 2,600 token），测试会失败。

## 教师技能（Claude Desktop）

[skills/professor-lousia/](../../skills/professor-lousia) 教 Claude 如何在白板上讲课：课程流程、教师语气、学生的指令、按主题类型的讲解思路，以及如何处理每种错误。

1. `npm run skill` 生成 `dist/professor-lousia.zip`。
2. 在 Claude Desktop 中：设置 → 功能 → 技能 → 上传 zip。
3. 修改了文件夹？再次运行 `npm run skill` 并重新上传。

如果技能提到了不存在的工具，测试 [skill.test.ts](../../tests/server/interfaces/mcp/skill.test.ts) 会失败。

## 开发

```bash
npm run dev          # 服务器（5175，自动重载）+ 带热重载的页面 http://localhost:5173
npm run demo         # 在另一个终端：扮演 Claude，讲一节 REST API 课
npm run record:demo  # 把演示录制为 docs/demo.gif（需要 Chrome 和 ffmpeg）
npm run export:anki  # 把抽认卡导出为 Anki（.apkg；需要 Python 和 pip install -r scripts/requirements.txt）
npm run stats        # 学习记录：每月课程、反复出现的错误、抽认卡（Python）
npm test             # Vitest（tests/）
npm run check        # 类型检查 + lint + 格式 + 测试
npm run knip         # 未使用的代码和依赖
```

如果 5175 端口已被另一个 LousIA 占用（同时打开了 Desktop 和 Code，或 `dev` + `demo`），第二个实例会变成**中继**：把自己的白板发布到第一个实例。只有一个页面，显示最新的课程。

提交 pull request 之前，请阅读 [CONTRIBUTING.zh-CN.md](CONTRIBUTING.zh-CN.md)。

## 架构

```
server/src/
  domain/          纯粹的课程规则，不涉及磁盘和网络（board/、layout/、flashcards/）
  application/     BoardStore：操作队列、布局、发布
  infrastructure/  磁盘（storage/）、图片、Obsidian、卡组、日志、.env
  interfaces/      mcp/（工具和指令）、http/（页面、API、WebSocket、中继）、bridge/
  main.ts          入口
web/src/
  app/             App.tsx（Excalidraw 及各部分的连接）
  canvas/          纯函数的场景构建器（节点、箭头、笔记、批改、表格）和场景应用器
  interaction/     镜头、高亮、用户修改（删除、移动、标注）、布局报告
  sync/            WebSocket 连接
  review/          抽认卡复习
shared/board.ts    服务器 ↔ 页面的协议（zod）
tests/             与 server/ 和 web/ 结构对应
```

**分层规则**（由 oxlint 检查）：`domain` 不从外部导入任何东西，`application` 只使用 `domain`，`infrastructure` 从不使用 `interfaces`。

**WebSocket：**
- 服务器总是发送整块已定位好的白板（`{type: "snapshot", version, board}`）。
- 不属于状态的命令：`camera`、`highlight`、`circle`、`export_png`。
- 页面发送手动做出的标注（`{type: "markups"}`）、删除（`{type: "delete"}`）和移动（`{type: "move"}`）。

**日志**总是输出到 stderr，因为 stdout 是 MCP 的通信通道。

## 许可证

[MIT](../../LICENSE) © PedroKeita。第三方组件保留各自的许可证：见 [NOTICE.md](../NOTICE.md)。
