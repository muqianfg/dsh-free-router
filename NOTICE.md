# 来源与署名

Free Router 是 [muqianfg/dsh-free-router](https://github.com/muqianfg/dsh-free-router) 的独立配套扩展，基于 **[KouzakiUmi/dsh-unified-router](https://github.com/KouzakiUmi/dsh-unified-router)** 二次开发。上游版本为 0.10.15，核对的 [源代码提交](https://github.com/KouzakiUmi/dsh-unified-router/tree/16de1349051af46b4ac917f5ece20b0a8de32cc6) 与 [MIT 许可证](https://github.com/KouzakiUmi/dsh-unified-router/blob/16de1349051af46b4ac917f5ece20b0a8de32cc6/LICENSE) 均可追溯。

**Copyright (c) 2026 Ebony-Vinyl**。原版权声明和完整 MIT 授权条款保留在 [LICENSE](LICENSE)。

| 本仓库内容 | 使用或改写的上游内容 |
| --- | --- |
| lib/evidence.js | lib/quota-evidence.js 的时间新鲜度、东八区自然日和账号状态函数 |
| lib/bridge.js | lib/rpc.js 的 sharedTransport、lib/web-host.js 的请求信封与同源检查。将内部通道限定为只读快照 |
| lib/channels.js、lib/policy.js | lib/channel-specs.js 和 lib/settings-providers.js 的渠道、资源名及公开字段。重新实现跨渠道准入和排序 |
| lib/client.js、插件清单、加载补丁 | 上游的设置插槽接入模式和公开 RPC 协议。面板、交互和路由管理为本项目实现 |

上游继续负责账号、模型目录、额度采集、签到调度与平台请求。安装脚本从 npm 单独安装它。本项目不打包上游 vendor、授权材料、图标或其他平台资源。上游其他依赖遵循其[第三方声明](https://github.com/KouzakiUmi/dsh-unified-router/blob/main/NOTICE.md)。

宿主为 [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)。本项目独立维护，未经上游、DeepSeek 或各渠道官方背书。
