# 来源与鸣谢

本仓库由 muqianfg 维护。0.2.0 在原 dsh-free-router 仓库中发布，插件名为 dsh-free-quota。感谢以下项目的作者及贡献者。

| 上游 | 使用范围 |
| --- | --- |
| [sixzjd/dsh-workbuddy-connect](https://github.com/sixzjd/dsh-workbuddy-connect)，@sixzjd/dsh-workbuddy-connect 0.3.21，Copyright (c) 2026 Sun Zhengnan | WorkBuddy 登录、账号存储、地区、目录、转发与 DSH 适配器。国内版和国际版分别挂载。 |
| [KouzakiUmi/dsh-unified-router](https://github.com/KouzakiUmi/dsh-unified-router/tree/16de1349051af46b4ac917f5ece20b0a8de32cc6)，dsh-unified-router 0.10.15，Copyright (c) 2026 Ebony-Vinyl | Qoder 中国版、TRAE、小浣熊的 channel-pack 后端，CodeArts、千问办公、MiniMax Code 和 QuWork 的托管渠道组件。插件清单、加载补丁、设置插槽和 RPC 信封沿用或参考其接入方式。 |

平台独立模型目录、会话参数、历史图片提示、账号调度、签到核验、操作面板、备份命令和测试由本项目集成或重写。0.2.2 的输入栏布局、积分按钮与上下文分段控件参考 Unified Router 的输入栏交互，使用 DSH 原生插槽重新实现。模型列表使用 DSH 的平台分组。原有 Unified Router 插件入口不随本插件启动。构建时移除 channel-pack 对全局状态目录环境变量的覆盖，使数据写入各自账号目录。

本仓库代码和两项上游项目的 MIT 声明见 [LICENSE](LICENSE)。构建脚本在用户本机从 npm 获取锁定版本，提取所用模块及原始许可。公开源码包不包含生成的 vendor 目录。不要将本项目的 MIT 许可扩展到所有第三方材料。

- WorkBuddy 原许可保存在 vendor/wb/LICENSE。
- 渠道模块的原许可、完整来源索引和第三方声明分别保存在 vendor/channels/LICENSE、vendor/channels/NOTICE.md、vendor/channels/vendor/channel-pack/ 和 vendor/channels/lib/third-party-licenses/。
- channel-pack 经 [Ebony-Vinyl/dsh-our-free-model](https://github.com/Ebony-Vinyl/dsh-our-free-model) 的版本整合，包含 Jet 等贡献者的工作。请查看 [上游声明](https://github.com/KouzakiUmi/dsh-unified-router/blob/16de1349051af46b4ac917f5ece20b0a8de32cc6/NOTICE.md)，特别是 Qoder 和千问办公所涉及的 COSY 早期来源条款差异。再分发生成文件前应单独核实相关授权。

本项目与所列平台无官方隶属关系。商标及服务归各自权利人所有。
