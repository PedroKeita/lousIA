# 为 LousIA 做贡献

[English](../../.github/CONTRIBUTING.md) · [Português](CONTRIBUTING.pt-BR.md) · [Español](CONTRIBUTING.es.md) · [日本語](CONTRIBUTING.ja.md) · **简体中文** · [Русский](CONTRIBUTING.ru.md)

感谢你的帮助。欢迎提交问题报告、想法、翻译和代码。

## 开始之前

- **Bug 和想法：** 请先开一个 issue，在写代码之前先商量好做法。
- **安全问题：** 不要开公开 issue，请按照 [SECURITY.md](../../.github/SECURITY.md) 处理。
- **小修改**（错别字、文档、明显的 bug）：可以直接提交 pull request。

## 准备环境

需要 **Node.js 22 或更高版本**。

```bash
npm install
npm run dev     # 5175 端口的服务器 + 带热重载的页面 http://localhost:5173
npm run demo    # 在另一个终端：运行预设的课程，不用 Claude 也能看到白板
```

## 检查

提交 pull request 前请运行以下命令。CI 也会运行同样的检查：

```bash
npm run check   # 类型检查 + lint（oxlint）+ 格式检查（Prettier）+ 测试（Vitest）
npm run knip    # 未使用的文件、导出和依赖
npm run build   # 页面 + 服务器
```

`npm run format` 可以修正格式。

## 代码结构

参见 [README](README.zh-CN.md) 的"架构"一节。修改代码时最重要的规则：

- **分层：** `server/src/domain` 是纯粹的（不访问磁盘、网络或时钟），`application` 只使用 `domain`，`infrastructure` 从不导入 `interfaces`。由 oxlint 检查。
- **页面只负责绘制。** 由服务器决定每样东西的位置；`web/src/canvas` 用纯函数把白板转换成 Excalidraw 元素。
- **共享协议：** 服务器和页面之间的每条消息都是 [shared/board.ts](../../shared/board.ts) 中的 zod schema。先修改 schema。
- **测试：** 新行为要附带 `tests/` 中的测试，路径与源码对应。优先测试纯函数。
- **token 预算：** 工具说明会随每条消息发给 Claude。超出预算时测试会失败，请保持简短。

## 语言

- 代码、注释、提交信息和英文文档使用**英语**。
- Claude 读取的文字（工具说明、服务器指令、教师技能）和页面上的标签使用**巴西葡萄牙语**。这是有意为之：它们决定了 Claude 的讲课方式。
- 欢迎翻译 README 和本指南。请让每个版本顶部的语言链接保持一致。

## 提交和 pull request

- 使用 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/)：`feat:`、`fix:`、`docs:`、`refactor:`、`test:`、`chore:`、`perf:`、`ci:`。
- 每个 pull request 只做一项修改。说明改了什么、如何测试；如果白板的外观有变化，请附上截图。
- 不要提交密钥、`.env` 文件，以及 `.lousa-cache/` 或 `assets/` 中的文件。

## 许可证

提交贡献即表示你同意你的贡献以 [MIT 许可证](../../LICENSE)发布。
