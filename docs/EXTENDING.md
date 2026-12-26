# 增加一个渠道

本项目只读取 Unified Router 的公开快照。若上游尚未支持该平台，请先为上游实现官方授权、目录、额度和签到接口。请勿将平台密钥放入代码或提交到 Git。

1. 在 lib/channels.js 的 channels 表添加渠道 ID、标题、快照类别、是否支持签到、可选的 DSH 路由名。类别决定读取 pack、managed 或 workbuddy 快照。注册前确认该 DSH 路由确由对应上游提供。
2. 对照上游 lib/settings-providers.js 和 lib/web-host.js 的公开输出。映射账号开关、登录态、更新时间、适用模型、余额和截止时间。不要把缺失字段填成免费、有效或无限额。
3. 在 lib/policy.js 中审查计费证据。确认不发生付费回退后才能开放推理。无法确认的渠道只提供签到和展示，同时在持久化入口和 UI 禁止加入白名单。新增账号池需要检查全部启用账号。
4. 签到通过上游 automation.setConfig、automation.run 和 automation.query 完成。只有 verified 为 true、查询未失败且结果为已领才计为平台确认。区分业务日与自然日，不从余额差推定签到成功。
5. 为新渠道增加脱敏测试快照。覆盖免费、付费、过期、日期切换、窗口不匹配、登录过期、禁用以及快照丢失。运行 node --test，再用独立 Profile 验证加载、真实目录和授权范围。

## 主要模块

| 文件 | 职责 |
| --- | --- |
| lib/host.js | 注册 DSH 适配器和设置接口 |
| lib/bridge.js | 只读上游快照、校验本插件请求 |
| lib/channels.js、lib/evidence.js | 快照转换和时间判断 |
| lib/policy.js | 模型准入、额度判断和顺序 |
| lib/router.js | DSH 目录交集、发送前复核、流式调用与记录 |
| lib/state.js | Profile 隔离和文件原子替换 |
| lib/client.js | 中文设置面板和用户主动发起的上游操作 |
