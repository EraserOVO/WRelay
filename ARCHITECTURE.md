# WRelay 架构说明

> 面向项目维护者，帮助快速理解"每一块是干什么的、以后改东西应该去哪里"。
> 以当前实际代码为准。

---

## 1. 项目整体结构

`plugins/discord_gaps.py` 提供按账号、频道、消息和目标群保存待确认投递的 SQLite 存储；实时转发与补发在渲染和发送前登记目标，公共发送入口在确认成功后清除对应目标，较新消息的完成不会删除较旧缺口。连接、手动触发或定期检查补发时处理当前启用目标的持久缺口，并在发送前重新确认目标仍有欠账；停用目标的记录保留。扫描批次登记与其扫描游标推进在同一事务中完成，并拒绝使用过期游标的并发更新。

高级运行状态备份通过 SQLite 一致性快照包含 Discord 补发数据库，压缩临时快照中的空闲页，并在恢复前校验结构和记录；维护任务定期检查数据库。恢复旧版游标备份且缺少此数据库时，恢复前快照保存原数据库，再建立空数据库，避免旧游标与新扫描状态混用。备份 ZIP 和解压内容均受 32 MB 上限约束。

实时路径为各启用目标按现有投递游标初始化扫描起点，首次没有游标时以当前消息为起点；送达及筛选跳过会写入按目标的已处理记录。缺口登记在同一事务内排除已有回执的目标，公共发送入口也会在申请发送前检查回执；若进程在保存回执后、更新旧游标前退出，重复事件会跳过已确认目标并补齐游标。扫描登记批次时排除已处理的消息，避免重扫实时成功的消息；扫描完成后清理扫描范围内的已处理记录。

账号配置由 `plugins/bot_profiles.py` 拆分保存在 `data/bot_profiles/official_<AppID>.json` / `personal_<QQ号>.json`，
`settings.json` 保留索引、接收群注册和绑定、授权、定时计划与全局服务。`config._load_settings` 在账号上下文中组合视图；
面板请求、私聊管理、Discord 实时/补发/重试及 RSS 轮询传递同一账号上下文。空路由保持为空，损坏文件按账号暂停。
RSS 缓存、队列和时间窗放在 `data/bot_profile_runtime/<配置名>/`，文件路径、解析缓存、轮询状态、投递计数、YouTube 来源冷却及队列状态通过任务上下文传递，`profile_runtime.RSSProfiles` 为各账号独立调度任务并按账号锁住队列操作，
不改写现有频道 × 群游标或投递幂等身份。下文旧版 `settings.json` 的来源/路由字段现归属账号配置视图，
旧版 `data/<RSS状态>.json` 路径仅供迁移；具体存储、导入 API 和恢复规则见 [Bot 独立配置](docs/BOT_PROFILES.md)。
单账号配置视图按主配置和该账号文件的内容版本缓存，读取返回深拷贝；两次版本检查之间发生更改时不发布缓存，文件损坏或不可读仍按账号失败。跨账号汇总视图继续直接读取。
面板总览与各链路页按当前工作区 Bot ID 查询数据。Discord 频道与 RSS 来源的启用数及总数，只统计连到启用转发组和启用接收群的项目；RSS 状态、统计、消息追踪和待重试计数也按当前账号查询。RSS 状态 API 未指定 Bot ID 时才返回跨账号汇总。机器人进程、PID 和启停控制仍是共享进程级状态，QQ 连接清单由面板再按当前 Bot 筛选显示。

个人 QQ 出站层由 `plugins/personal_qq.py` 与 `personal_qq_config.py` 提供，
`bot.py` 并列注册官方 QQ 与 OneBot v11 适配器。自定义 `/onebot/v11/ws` 反向入口
按 QQ 号独立令牌鉴权，校验实际登录账号和在线状态后向 sender 暴露连接。
第二期解析 message 入站事件，忽略通知及请求事件，不启用 OneBot HTTP 或正向 WS。不同账号可混用 NapCat / SnowLuma，
同一 UIN 仅一个连接，不在账号间自动回退。

`sender.py` 严格区分原 OpenID 与 `personal:<群号>`，个人目标须绑定 `personal:<QQ号>`，
允许 Discord/X/Bilibili/YouTube/Steam，以及内部 `qq_manual:`、`scheduled:`、`personal-link:` 来源。个人号在线可恢复 RSS 轮询，验证完成后调用
原有 Discord 补发入口；不恢复 `plugins/discord_history.py` 自动补发。
`personal_qq_inbound.py` 单独处理已验证 OneBot 的个人号事件，官方 Bot 保留既有事件处理器。
私聊 `/注册` 只追加默认禁用的命名空间用户；管理和手动转发均核对 `qq_user_openids`，
群内手动转发还要求当前账号绑定、启用群及同属启用 QQ 转发组，媒体处理后复查授权和目标。
普通消息只在有界内存保存十分钟，不自动转发；引用仅使用当前账号和会话内已观察的普通消息，断线清理内容缓存。
管理命令复用 `manage._dispatch`，重启标记绑定个人号与授权用户；Bilibili 解析复用原有开关、群绑定、去重及 360P 视频服务。
定时循环在验证通过后启动，计划使用 `scheduled:<计划ID>` 与预定触发时间作为投递身份。

个人媒体转换为 OneBot 数组段，二进制使用 base64，远程媒体仅允许 HTTP(S)。
发送前原子占位 `data/personal_qq_uncertain.json`，超时或断线保留并抛出 `DeliveryUnknown`，
禁止未知结果自动重发或降级；成功片段身份不含协议端及账号，复用投递数据库。
令牌存在 `data/personal_qq.json`，不进入普通备份；待确认文件进入高级运行状态备份并校验结构。

`panel/personal_qq_api.py` 管理配置并代理已认证 Bot 接口；`panel/web/personal-qq.js` / `.css`
提供连接、群发现和待确认界面。运行及编译依赖包含 `nonebot-adapter-onebot==2.4.6`；其 MessagePack 依赖固定为 `msgpack==1.2.3`，并由安装包构建检查确保使用修复版本。
身份约束、接入步骤与隔离验证见 [docs/PERSONAL_QQ.md](docs/PERSONAL_QQ.md)。

```
WRelay/
├── bot.py                    机器人入口（NoneBot 启动、适配器注册、日志轮转）
├── plugins/                  NoneBot 插件目录（所有转发逻辑都在这里）
│   ├── steam.py              Steam 轮询、账号隔离和持久队列投递
│   ├── steam_data.py         Steam 游戏、主页、公告和新闻数据解析
│   ├── steam_state.py        Steam 基线、价格与发行状态比较
│   ├── config.py             配置读取 + 内存缓存（settings.json 的消费者）
│   ├── relay.py              Discord → QQ 实时转发主逻辑
│   ├── x_rss.py              X/Twitter RSS → QQ 轮询与投递
│   ├── x_rate_limit.py       X RSS 限速、队列裁剪与时间窗纯逻辑
│   ├── bilibili.py           Bilibili RSS → QQ 轮询与投递
│   ├── youtube.py            YouTube 频道 RSS → QQ 轮询与投递
│   ├── youtube_parser.py     YouTube 频道地址归一化、Feed 解析与游标
│   ├── scheduled_message.py  QQ 定时消息投递
│   ├── x_rss_parser.py       RSS 内容解析
│   ├── bilibili_parser.py    Bilibili RSS 内容解析 + 手动转发链接识别与 opus 归一
│   ├── command.py            QQ 私聊 /转发 命令（手动转发）
│   ├── manage.py             QQ 私聊中文斜杠管理命令
│   ├── registration.py       QQ 注册指令（/注册 / /注册群）+ 申请存储（异步处理器在线程池写入）
│   ├── fetch.py              Discord 消息抓取 + 渲染（统一解析层；REST 使用 DISCORD_PROXY）
│   ├── discord_reconnect.py  QQ/Discord 网关监督与代理端口切换同步
│   ├── proxy_guard.py        本机代理端口自检与 Windows 系统代理跟随
│   ├── sender.py             QQ 群发送（重试、分片、降级）
│   ├── retry.py              失败消息延迟重试与持久化队列
│   ├── delivery_dedup.py     X/Bilibili/YouTube 投递幂等记录
│   ├── message_trace.py      投递结果追踪与持久化
│   ├── failure_notification.py 管理员失败通知与冷却
│   ├── media.py              文本美化 + Emoji 解析 + 媒体下载（YouTube 媒体可使用独立 YOUTUBE_PROXY）
│   ├── history.py            去重记录读写（discord_last.json；异步读写在线程池执行并串行保护取消中的操作）
│   ├── dedup.py              去重判断逻辑（纯函数，不碰 I/O）
│   ├── filter.py             各链路消息筛选与类型集合（纯函数，relay/RSS/manual 共用）
│   ├── backfill.py           启动后自动补发离线期间缺失的消息
│   ├── backfill_api.py       补发相关的 HTTP 接口（供面板调用）
│   ├── health_api.py         Bot 健康状态接口（供面板显示连接状态）
│   ├── identities.py         OpenID 身份资料库（昵称/群名/备注）
│   ├── stats.py              转发统计（成功/失败/当日条数）
│   └── json_io.py            JSON 原子读写工具
├── panel/
│   ├── desktop_app.pyw       桌面入口（WebView2 窗口 + 托盘 + 单实例）
│   ├── desktop_controls.py  关闭偏好、动态托盘菜单与操作互斥
│   ├── update_release.py    发行版查询、版本解析与安装包选择
│   ├── windows_titlebar.py   自定义标题栏的 .NET 装载入口
│   ├── windows_titlebar.cs   原生命中测试、标题栏绘制与系统窗口命令
│   ├── 管理面板.pyw           桌面进程内管理路由与机器人进程管理
│   ├── backup_restore.py    配置备份、恢复校验、失败回滚
│   ├── process_manager.py   机器人进程、PID 文件与存活检测
│   ├── local_bridge.py      桌面进程内路由调用与 Windows 本机管道
│   ├── onboarding.py        向导输入校验、来源复用与路由合并（纯数据逻辑）
│   ├── onboarding_api.py    向导进度、账号保存、授权及 RSS 检测接口
│   ├── autostart.pyw         开机自启入口
│   ├── restart_worker.pyw    面板重启 worker
│   ├── wrelay_panel.ico      Windows 安装器与快捷方式图标
│   └── web/                  面板前端（纯静态 HTML/JS/CSS）
│       ├── index.html
│       ├── app.js
│       ├── scheduled-pickers.js 定时消息日期与星期选择器
│       ├── message-trace.js 消息追踪与最近消息卡片
│       ├── network-proxy.js 网络代理窗口与连通性检测
│       ├── app-update.js 应用更新检查、进度与预览
│       ├── maintenance-banner.js 维护提醒的位置与拖动
│       ├── diagnostic.js 连接诊断窗口
│       ├── scheduled-preview.js 定时消息附件与卡片预览
│       ├── scheduled-model.js 定时消息数据与旧配置兼容
│       ├── scheduled-save.js 定时消息组保存与冲突处理
│       ├── ai-diagnostics.js AI 检测结果与诊断展示
│       ├── robot-status-view.js 机器人总览状态展示
│       ├── robot-status-controller.js 机器人状态刷新协调
│       ├── chain-detail.js 链路详情窗口与卡片还原
│       ├── overview-counts.js 总览来源与接收群计数
│       ├── registration-review.js 群与用户注册审核
│       ├── forward-protection.js RSS 转发保护窗口
│       ├── bot-controls.js 机器人生命周期与管理操作
│       ├── table-row-actions.js 来源与 QQ 资料行操作
│       ├── configuration-actions.js 配置窗口事件分发
│       ├── keyboard-controls.js 弹窗及表格键盘操作
│       ├── forwarding-change.js 来源与转发组变更事件
│       ├── forward-groups.js 转发组选择与成员操作
│       ├── forward-tabs.js 转发组标签和重命名
│       ├── forward-pane-fold.js 转发与定时分栏折叠
│       ├── page-history.js 桌面页面历史导航
│       ├── page-view.js 页面可见性与导航展示
│       ├── application-controls.js 应用信息窗口与入口
│       ├── panel-navigation.js 页面目标与外部链接分发
│       ├── panel-event-router.js 页面点击与变更事件顺序分发
│       ├── panel-startup.js 面板初始化与轮询协调
│       ├── preview-shortcuts.js 预览快捷键识别
│       ├── backup.js 备份列表、导出与恢复操作
│       ├── credential-controls.js 凭据列表与密钥显示控件
│       ├── youtube-credentials.js YouTube API Key 窗口
│       ├── discord-credentials.js Discord Bot 凭据窗口
│       ├── qq-credentials.js QQ Bot 凭据窗口
│       ├── filter-model.js 转发筛选类型与生效规则
│       ├── clipboard-controls.js ID 单元格与复制交互
│       ├── forward-order.js 表格成员排序规则
│       ├── drag-sort.js 表格及转发组拖拽事件
│       ├── chain-status-poller.js YouTube 和 Steam 状态请求
│       ├── watched-status-view.js YouTube 和 Steam 状态展示
│       ├── rss-status-view.js X 和 Bilibili 状态展示与刷新
│       ├── user-errors.js 用户可见错误转换
│       ├── source-addresses.js 来源标识与地址转换
│       ├── source-registration.js X、Bilibili 和 YouTube 来源注册
│       ├── x-page.js X 转发页面表格渲染
│       ├── source-pages.js Bilibili 和 YouTube 转发页面渲染
│       ├── qq-page.js QQ 手动转发接收群渲染
│       ├── qq-workspace-view.js QQ 账号选择与群归属展示
│       ├── qq-workspace-switch.js QQ 账号切换事务
│       ├── qq-workspace-presentation.js QQ 账号切换界面与刷新
│       ├── identity-data.js 身份及 Discord 频道名称辅助数据
│       ├── qq-details.js QQ 用户与群资料编辑弹窗
│       ├── qq-shortcuts.js QQ 快捷开关展示与保存
│       ├── image-card-settings.js 图片卡片选项窗口
│       ├── runtime-log.js 运行日志窗口与自动跟随
│       ├── panel-api.js 面板认证与账号范围请求
│       ├── filter-editor.js 筛选条件编辑与选项渲染
│       ├── filter-controller.js 筛选目标与链路切换
│       ├── filter-save.js 筛选保存和失败回滚
│       ├── ai-priority-view.js AI 模型优先级展示与排序
│       ├── ai-testing.js AI 接口检测与记录保存
│       ├── ai-profile-editor.js AI 配置草稿编辑
│       ├── translation-config.js 翻译配置窗口与保存流程
│       ├── translation-controls.js 翻译开关与兼容配置
│       ├── scheduled-targets.js 定时消息目标选择与摘要
│       ├── scheduled-groups.js 定时消息组管理与接收群选择
│       ├── scheduled-list.js 定时消息列表事件
│       ├── scheduled-attachment-editor.js 定时消息附件上传交互
│       ├── scheduled-form.js 定时消息表单渲染与读取
│       ├── scheduled-editor.js 定时消息编辑与保存事务
│       ├── scheduled-interactions.js 定时编辑器事件协调
│       ├── scheduled-workspace-state.js 定时工作区状态
│       ├── scheduled-workspace-view.js 定时消息工作区渲染
│       ├── source-content-editor.js 来源内容编辑与组引用更新
│       ├── relay-sources-modal.js 已注册来源窗口
│       ├── registered-item-picker.js 已注册成员选择与删除
│       ├── discord-tables.js Discord 频道与接收群表格
│       ├── discord-reaction.js Discord 表情反馈开关
│       ├── confirm-dialog.js 通用提示、确认与多选窗口
│       ├── settings-save.js 配置保存、冲突处理与回滚
│       ├── appearance.js 主题与界面动画偏好
│       ├── local-api.js     页面请求与桌面 Python 桥接
│       ├── onboarding.js    按用途分流的首次配置与验证流程
│       ├── onboarding.css   复用桌面端设计变量的向导样式
│       ├── desktop.js         桌面入口标记、窗口主题与外部链接桥接
│       ├── i18n.js            桌面界面语言偏好与本地化文案
│       ├── traditional-map.js 简繁字符映射（由 scripts/generate_ui_traditional_map.ps1 生成）
│       ├── discord-page.js    转发页展示与可访问交互
│       ├── ui-components.js   公共外链按钮与 Modal 展示层
│       ├── ui-components.css  公共组件及根滚动条规则
│       ├── style.css
│       └── wrelay-logo.svg
├── scripts/                  构建、诊断与验证脚本（如 prepare_runtime.ps1）
├── data/                     运行时数据（settings、去重记录、统计等）
├── docs/                     文档（BUILDING.md、DESIGN.md、SETUP.md 等）
├── .env.prod                 环境变量（Discord Token、QQ AppID 等，不进版本库）
├── .env.example              环境变量示例
└── pyproject.toml            项目依赖
```

---

## Steam → QQ

`plugins/steam.py` 按账号读取 `steam_sources` 和 `steam_forwarding_groups`，并分别轮询游戏公告、新闻、商店价格和开发商/发行商主页关联的游戏列表。可选 DLC 扩展游戏列表，捆绑包由 Steam StoreBrowse 购买选项发现；开发商或发行商来源还要求捆绑包的对应归属可以确认。游戏详情、购买选项与主页列表来自未正式文档化的接口；读取失败不作为空列表或价格归零处理。Steam 官方公告 RSS 与 `ISteamNews` 公告 feed 共同用于发现公告，新闻按 feed 可选筛选。扫描使用共享请求间隔及有限重试。请求优先使用 Steam 专用代理，留空时先直连。直连遇到可重试的连接或协议错误时，后续请求可改走 Discord 代理。连接池等待超时时重建对应客户端并在相同选路下重试一次，再次超时则报告失败并留待下次轮询。HTTP 429 保持当前选路，按 `Retry-After` 对该请求主机设置跨账号共享的退避截止时间。短等待释放请求锁，较长等待交给后续轮询在截止后重试。账号的轮询任务并行调度，发送任务独立运行。

`steam_state.py` 按来源、目标群和事件分别建立基线，比较公告时间、价格及发行阶段。每个账号的 `steam.json` 保存快照、递增序号、待发送队列和发送时间窗：入队和快照更新在一次原子写中完成，队列满时不推进该项。投递沿用 QQ sender、游标和跨来源幂等记录；个人 QQ 继续遵守未知发送结果待确认机制。投递时按已保存设置自动清理不再符合路由的队列项，并使用账号级锁串行处理。文件损坏会暂停该账号的 Steam 处理并保留原文件。账号运行状态目录和高级运行状态备份均包含该文件。

Steam 队列出队时按当前账号的共享翻译服务路由和来源级选项调用统一翻译流程；开启后翻译整条 Steam 通知，并按来源设置保留原文。服务未配置或翻译失败时继续发送原文。

## 2. 各模块职责总览

| 模块 | 职责 |
|------|------|
| **Discord 侧** | 接收 Discord 消息事件、通过 REST API 抓取消息内容、下载媒体 |
| **QQ 侧** | 向 QQ 群发送消息、接收 QQ 私聊命令、自动发现群/用户 OpenID |
| **Relay** | 自动把 Discord / X RSS / Bilibili RSS / YouTube RSS / Steam 消息转发到 QQ 群；不做 QQ → Discord 或双向同步 |
| **桌面管理程序** | WebView2 加载本地页面；桌面进程内的管理路由负责配置、机器人启停、日志与看护，不监听管理端口 |
| **数据文件** | JSON 配置/状态、SQLite 跨来源投递记录及统计、身份信息，是 bot 与面板之间的 IPC 通道 |

---

## 3. Discord → QQ 实时转发流程

Discord 的实时、补发和延迟重试共用 `forward_service.prepare_discord_message`。五条自动链路执行筛选，授权 QQ 手动转发不使用来源筛选，各链路再按配置翻译，再由 `message_card.py` 在限并发的工作线程中把文本段、表情字节和图片排成 PNG。`data/settings.json` 顶层的 `image_card_enabled` 缺省为 `true`，`image_card_theme` 缺省为 `dark`；`image_card_show_link_qr` 控制转发链路，`scheduled_image_card_show_link_qr` 单独控制定时消息投递和预览，旧配置缺少后者时继承前者。历史来源和手动筛选中的 `filter_show_link_qr` 字段保留但不参与控制。开启时扫描卡片正文及保留的原文中的 HTTP(S) 链接，去重后生成二维码并按需分页；来源元数据的地址不单独生成二维码。关闭后不生成二维码。媒体字节不写入待重试队列。独立视频、语音及文件沿用 `sender.py`，并在卡片后处理。

图片按内容高度分页并限制图片数量、像素和文件大小。渲染失败回退普通转发。卡片及随附媒体复用 SQLite 投递账本记录分片及各目标群的回执，重试时按内容签名跳过已确认的分片。图片模式下投递追踪仍保留文本摘要。
共享卡片渲染器按图片字节识别多帧动画，逐帧合成单页 GIF 卡片，多个动画按共同周期合成；限制最多 4 个不同动画、输入及输出各 6 MiB、解码 800 万像素、周期 3 秒、合成 20 帧和 2000 万输出像素、处理 12 秒，并复用卡片并发槽。超限、分页或处理失败时发送静态卡片与原始动图附件；动画播放取决于 QQ 上传与客户端支持。时间检查在帧处理和编码前后进行，不能中断正在执行的单次解码或编码。
官方 QQ 群聊和私聊无按钮回复、个人 QQ 文字回复及失败和重启私聊通知复用全局图片化设置。关闭图片化或渲染失败时保留原格式。带按钮回复保留交互；注册识别码等内容图片化后不可直接复制。多页发送失败时不自动重发已尝试的回复，避免重复。

```
Discord 消息事件
    │
    ▼
plugins/relay.py
    │ ① 检查频道是否启用（config.get_active_channels）
    │ ② 检查是否有启用的 QQ 群（config.get_active_groups）
    │ ③ 去重判断（dedup.select_target_groups）
    │    └── 读取 history.load_last_messages()
    │    └── 按群分别判断：该消息是否已经发过
    │
    ▼
plugins/fetch.py
    │ ④ normalize_event() 把事件对象归一化为 dict
    │ ⑤ build_parts() 渲染为 QQ 消息段
    │    └── 文字：@提及转换、Markdown 清理、Emoji 提取
    │    └── 媒体：并发下载图片/音频（media.fetch_bytes_many）
    │    └── 失败降级：图片/音频下载失败 → 文字 + 原链接；视频失败 → 跳过，不补链接
    │
    ▼
plugins/sender.py
    │ ⑥ send_relay_message()
    │    └── 文字超长自动分片（3900 字符/片）
    │    └── 媒体上传失败 → 图片/音频降级为链接；视频按 no_link_fallback 跳过
    │    └── 多群并行发送（asyncio.gather）
    │    └── 429 限流退避重试（最多 3 次）
    │    └── 返回 {群openid: 是否送达}
    │    └── 记录最终投递结果、目标群与重试次数
    │
    ▼
plugins/relay.py
    │ ⑦ 只给发送成功的群记录去重 ID（dedup.apply_success）
    │ ⑧ 保存到 history.save_last_messages()
    │ ⑨ 记录统计（stats.record）
    └── 失败的群不记录 → 下次补发时只重试失败群
```

同一条消息按多段文字或媒体发送时，某群某一段和对应链接降级都失败后，当前发送轮次会跳过该群剩余片段；失败队列仍按整条消息重试，因此已成功发送的前置片段可能再次出现。

实时 Discord 入口按频道 FIFO 排队，全部频道共享 128 个待处理容量、最多 4 个频道并发。关闭开始后会拒绝已在等待容量的提交并释放在途标记，避免 worker 在 shutdown 后重建；未完成消息由下一次连接的补发流程恢复。

`config.get_active_groups()` 对启用群按 OpenID 保序去重。重复配置项只产生一个运行时发送目标，也只在使用活跃群生成的手动目标列表中出现一次；全部禁用时仍返回空列表。

`sender.send_relay_message()` 在实际投递前也会对显式传入或重试队列恢复出的目标按 OpenID 保序去重，确保任何调用方对同一群一次只触发一份投递。

共享发送入口 `retry.send_and_record()` 在申请群级在途标记前先对目标 OpenID 保序去重，避免重复目标把同一群的第二次占用误报为并发发送，并影响失败计数或重试判断。
取得群级在途标记后再次读取已送达回执，防止首次查询与占位之间其他发送者完成投递而造成重复；已送达群补齐当前来源游标，其余群继续投递。

Discord Embed 的链接仅在正文确有非空白文本时才因“正文已包含内容”而抑制；只有空白正文时仍保留 Embed URL，避免渲染后变成无内容消息。

---

## 4. Discord → QQ 启动补发流程

启用后后台每 60 秒检查一轮，连接和手动操作仍可触发检查；所有补发发送共用最短 5 秒间隔，并在发送前重新读取开关和群路由。关闭时停止调度任务并等待其退出；单轮异常会记录，下一轮继续。

频道历史扫描失败不会阻止该频道投递已经保存在本机的欠账；扫描断点保留供后续轮次续扫。扫描分页遇到网络断连或 Discord 5xx 时做有限重试，耗尽后记录频道和错误并等待下一轮。面板将“扫描任务正在运行”与“存在未完成扫描、等待重试”分开展示，失败时不再冒充持续扫描。

补发目标失败时，持久缺口按目标分别记录退避时间，依次为 60、120、240、480、900 秒并在 900 秒封顶；查询可发送欠账时跳过未到期目标，避免它长期占满批次。其他路径正在处理的目标不计失败。已有旧格式数据库会自动增加退避字段，保留原有欠账。

```
Discord / QQ 连接、手动触发或定期检查
    │
    ▼
plugins/backfill.py → _backfill_missed()
    │ ① 检查补发总开关（config.get_backfill_enabled）
    │ ② 遍历每个启用频道
    │    └── 各目标按已有投递记录初始化扫描游标；首次无记录以最新消息为基线
    │    └── 从最新消息向旧处分页，每目标每轮最多 10 页，页间间隔 0.5 秒
    │    └── 每页和下页锚点持久化；直到抵达起点才登记缺口并推进扫描游标
    │    └── 按消息顺序处理已登记的启用目标，每频道每轮最多配置条数
    │    └── 发送成功后确认记录，失败目标保留并登记延迟重试
    └── 实时在途标记和发送在途锁用于协调实时、重试与补发
```

面板清除待补发会先查询各频道最新消息，再通过 `history.update_last_messages()`
在最新游标状态上一次性合并基线；查询等待期间已由实时转发推进到更高消息 ID 的群会保留较高游标，避免清除操作造成游标回退。
清除与补发批次互斥，并按查询到的基线清除当前账号启用群对应的持久缺口及延迟重试；较新消息、其他账号和停用群的记录保留。已经进入网络发送的消息无法由清除操作撤回。
每轮启动补发在线程池一次读取开关、额度、频道和目标群路由；补发期间再次触发时，下轮重新读取快照。面板的待补发统计与清除接口也用单次路由快照，避免按频道同步重读 settings。
补发后台任务由模块持有并记录未预期退出；应用关闭时取消并等待进行中的补发任务，尚未成功推进游标的缺口留给下次连接继续处理。

> 启动并发说明：on_bot_connect 会同时放行实时接收与补发任务。实时路径在
> 事件入队时登记共享的在途标记，直到消息处理完成才释放；补发逐条处理时
> 发现该标记会跳过该消息，避免媒体下载与游标落盘之间的重复投递。实时
> 路径失败仍按原有延迟重试与后续补发策略处理，不会因跳过而丢失消息。
>
> 抓取失败语义：分页请求失败、数据格式或顺序无效时，保留已保存的页与锚点，下一轮从该位置重试；没有抵达扫描起点时不推进扫描游标。Discord 消息删除、权限变化或上游数据不可用仍会限制可恢复内容。待补发状态统计当前启用群已登记的不同消息，并结合各群扫描游标与频道最新消息标明扫描中；查询失败显示未知，扫描中或超过统计上限时数量只代表已登记的下限。

Discord REST 查询与 QQ 发送会将非有限或超过 30 秒的 Retry-After 值限制为安全退避时间，
避免单个错误响应长期挂起轮询或频道发送队列。

QQ Bot 断开时，实时路径不推进游标；QQ Bot 重新连接也会启动补发，以免 Discord
网关持续在线时缺口没有新的触发事件。实时发送失败时，`plugins/retry.py` 会把规范化消息、失败群、重试次数和下次
重试时间写入 `data/retry_pending.json`；异步流程先在事件循环内生成有界快照，再在线程池原子落盘并等待结果；即使写入任务连续收到取消，也要等该快照落盘后才释放串行锁。运行期若队列读取暂时失败，异步登记路径也会在线程池重读 JSON，并串行恢复队列，避免磁盘读取阻塞事件循环。进程关闭时停止并等待频道重试 worker，保留持久队列由下次启动恢复。重试队列与成功游标分离：某个群成功后
立即清除该群欠账，其余群继续重试；进程重启后恢复队列。队列只保存可重建消息，
不保存媒体字节；初次失败后在第 1/2/3 次重试前分别等待 30/60/120 秒，间隔从发送失败结束后起算。内容重建失败
或 3 次重试耗尽后移除，最终由低游标补发兜底。队列最多保存 10 条、每频道最多 5 条；
进程启动恢复旧队列时也会应用这两个上限。
恢复时单条下次重试时间必须是有限数值，且等待最多限制到当前最大退避 120 秒；`groups` 必须是非空字符串列表。NaN、Infinity、转换溢出或群列表结构无效时只跳过该条，由低游标补发兜底。
只有实际尝试发送的目标群才消耗一次重试次数；若目标群正由另一条发送路径处理，该群继续留在欠账队列且不消耗次数。混合发送中，已耗尽次数的真实失败群移除并交由低游标补发，仍忙碌的群重置次数后继续排队。
发送环节抛出异常时按一次发送失败进入相同退避流程，避免频道重试任务因单次异常退出；
再次登记已有欠账也会确保对应频道的重试任务已启动。
频道重试循环遇到未预期的处理异常时会保留队列、记录错误，并将已到期条目推迟到退避后再试；单频道错误不会静默终止该频道 worker。
补发正在运行时收到的新连接触发会合并为一轮后续补发，避免连接事件被运行中标记吞掉。

## 4.1 X RSS → QQ 轮询流程

```
定时器（最短 30 秒）
    │
    ▼
plugins/x_rss.py
    │ ① 读取启用的 X 来源与 X 转发组
    │ ② 请求 RSSHub，复用 ETag / 304 缓存；429/5xx/连接异常同轮退避重试
    │    RSSHub 不可用时回退 X 公开时间线（同一推文结构）
    │ ③ 解析原创、转发、引用、图片和视频
    │ ④ 以 x_rss:{handle} 作为独立来源游标去重
    │ ⑤ 复用 fetch/media/sender 投递到 QQ 群
    └── 发送失败或 QQ 未连接时不推进游标，后续轮询继续补投
```

X 与 Bilibili RSS 的轮询间隔下限为 30 秒；无效数值（包括正无穷）回退到 300 秒默认值，避免间隔读取异常结束后台任务。X/Bilibili RSS 的 ETag 与解析结果缓存绑定各自 feed URL；同一 X 来源 key 或 Bilibili feed `state_key` 改 URL、或升级时遇到未记录过 URL 的旧状态，会先清除旧 ETag/内存结果并完整拉取一次，避免把旧源内容用于新源的 304 响应。两条 RSS 链路只把字符串 ETag 发给服务器；损坏状态中的其他类型会被忽略并执行完整拉取，不会让该来源在请求构造阶段退出。X RSS 与 Discord 使用独立的转发组配置。RSSHub 不可用、解析失败或发送失败
只影响对应来源，不会阻断 Discord → QQ 链路；RSSHub 临时错误会在同一轮最多尝试 3 次，
最终失败仍不推进游标；RSSHub 不可用时会回退到 X 公开时间线。
RSSHub 常与本程序由同一次开机启动拉起（例如运行在 Docker Desktop 的 WSL 后端中），
容器需要 1~2 分钟才监听端口。进程启动后 4 分钟内的连接异常（连接被拒/超时）归类为
`pending` 而非 `fetch_failed`：单源结果不累计 `consecutive_failures`，整轮 `last_result`
记为 `pending`，面板显示“等待 RSSHub 启动”，因此不会在开机阶段误报失败或触发
“连续三轮轮询失败”告警；`pending` 与失败一样不推进游标。该宽限期按进程启动时间计算，
只影响启动阶段，HTTP 状态码错误（如 503）在任何时候都仍按真实失败上报。
X/Bilibili 的 `pending` 或连接异常会在 60 秒后重试，避免错过 RSSHub 启动窗口后等待完整轮询间隔；连接恢复后回到账号配置的间隔。多账号模式下，账号级计时器也采用该重试间隔；YouTube 保持原轮询行为。
两条 RSS 链路处理成功的 200 响应时，若响应没有新 ETag，会清除旧验证器；后续请求不再携带失效的 If-None-Match 值。
X 公开时间线的 MP4 变体按有效非负 bitrate 取最低档；无效数值（含 NaN/Infinity）按 0 处理，不会中断整份时间线解析。RSSHub 正常路径只有一条视频直链，无法选择档位。
X 公开时间线单条视频的 `video_info` 或 `variants` 结构无效时只跳过该视频媒体，推文正文仍保留。
公开时间线中结构无效的单条 tweet entry 会被跳过，后续有效推文仍继续解析。
公开时间线的主推文、转推和引用推文作者字段若不是对象，按空作者处理并保留正文及引用内容。
X 引用块保留作者和正文。图片化转发处理引用层媒体；自动链路的文字转发默认不发送引用层媒体，可在 X 来源启用 `include_quote_media`；手动解析包含引用媒体。自动投递的引用媒体与主推媒体均遵循图片、视频类型筛选，重复媒体按类型和地址去重。
X、Bilibili 与 YouTube 的后台轮询任务由各自模块在应用启动钩子中创建，不依赖 QQ Bot 连接钩子；这样即使连接钩子组中其他回调失败或被取消，RSS 轮询也会运行。`plugins/rss_polling.py` 共用三条链路的轮询循环和线程池间隔读取：QQ 未连接时不拉取上游，并每 5 秒检查连接状态；断线重连后立即恢复拉取，已连接时仍遵循来源配置的正常轮询间隔。间隔读取异常使用该来源的默认间隔。应用关闭时各模块先取消并等待轮询及尚在执行的 RSS 请求，再关闭 HTTP 客户端，避免遗留后台任务或关闭期间继续发起请求。
每轮轮询按当前配置回收已删除 X/Bilibili/YouTube 来源的解析结果缓存；Bilibili 来源取消某投稿类型后，也会清除该类型的缓存。仍配置但停用的来源缓存保留，以供重新启用后复用。
活跃源按 RSS 状态身份去重：X key 大小写不敏感，Bilibili source ID 精确匹配；重复配置仅轮询首项并记录警告，避免并发争用同一 ETag、文章缓存和游标。
每轮来源列表和目标群路由在工作线程中基于同一份 settings 快照生成，避免按来源重复检查文件版本、阻塞事件循环或在一次筛选中混用配置版本；开始具体投递时仍读取当前路由。
X/Bilibili/YouTube 每条 RSS 内容的筛选与翻译选项也从同一份 settings 快照生成并在线程池读取，避免同一条内容因两次配置读取而混用版本。来源筛选还支持消息内容类型（X：文字/图片/视频；Bilibili：文字/图片/链接/视频；YouTube：文字/图片/链接），与关键词和推文/投稿类型分别判断；同时配置必须分别通过各筛选，即交集语义。渲染按组件过滤，关闭 X 的图片/视频会同时阻止媒体下载；图片失败仍降级为链接，视频失败直接跳过；关闭 Bilibili 的文字/图片/链接/视频分别过滤对应组件；关闭 YouTube 的文字/图片/链接分别过滤标题、封面与视频链接。缺省配置仍全开；X/Bilibili 旧值“文件”读取时迁移为“视频”，Discord 的“文件”保持通用附件含义。
X 每条推文在发送前仍重新读取最新目标群路由，但在工作线程执行；Bilibili 队列调度为来源和目标群只读取一次共同快照，避免对每个排队投稿同步重读路由。
X/Bilibili 状态接口的来源配置在线程池读取；Bilibili 来源、保护选项和转发组由一次 settings 快照生成，避免管理面板轮询状态时同步执行多次文件摘要检查。X 单条推文抓取也在线程池读取 RSSHub 地址，避免命令触发的设置文件检查阻塞事件循环。

X 自动投递的纯转推若有可靠原推 ID，使用原推 ID 与目标 QQ 群判重，因此再次转推及不同来源转推同一原推不会重复投递；原创与带评论的引用仍使用自身 ID。公开时间线保留 `retweeted_status` 的 ID；当前 RSSHub 格式没有可靠原推身份，缺失或无效 ID 时按当前消息 ID 保守放行，不依据正文或媒体地址猜测。旧成功记录不回填原推身份，首次仍可能再次投递。INFO 日志记录当前消息、原推、去重键、候选媒体类型/地址及成功群和重复跳过群；候选媒体不代表实际成功送达的文件。

X 来源保留各自的 `x_rss:{handle}` 游标；此外，投递时按 X 原生推文 ID 与 QQ 群检查共享成功记录，避免同一推文从多个来源进入同一群。某群已有成功记录时会推进当前来源游标并跳过发送，其他尚未收到该推文的群仍会正常发送。记录保存在 `data/delivery_dedup.sqlite3`，保留 90 天并限制最多 100,000 条。

若已确认发送成功但 SQLite 写入失败，当前进程会用同样的保留上限暂存该投稿与群，按单调时钟 TTL 和最近写入顺序清理、淘汰。数据库读取失败时，只有全部目标群都在这份内存记录中才会安全跳过；未知目标会保留为错误并等待恢复。内存兜底不跨进程重启，SQLite 恢复后仍以持久记录为准。

---

## 4.2 Bilibili RSS → QQ 轮询流程

```
定时器（最短 30 秒）
    │
    ▼
plugins/bilibili.py
    │ ① 读取启用的 Bilibili 来源与 Bilibili 转发组
    │ ② UP 主按投稿类型生成视频 / 专栏 / 动态路由；标签与关键词仅生成视频搜索路由
    │    RSS 请求按来源串行并留出间隔；429/5xx/连接异常最多退避重试 4 次
    │ ③ 按投稿类型分别请求 RSS，复用独立 ETag / 304 缓存并对临时错误退避重试
    │    单 Feed helper 负责 URL/ETag 校验、304 缓存回退、解析结果缓存和单类型错误记录
    │ ④ plugins/bilibili_parser.py 解析投稿类型、标题、作者、标签、链接和封面
    │ ⑤ 以 bilibili:{kind}:{value} 和类型子键保存 feed 状态与游标基线
    │ ⑥ 按关键词和投稿类型筛选；消息类型含「视频」时对视频投稿尝试发送 360P 单段视频
    │ ⑦ 进入有限积压队列，按最短间隔和每小时上限复用 translation/sender 投递
    │    消息类型含「视频」时仅对视频投稿尝试发送 360P 单段视频；超限、多段、非 360P 或失败时省略视频
    └── 首次启用来源或群只建基线；专栏/动态 feed 首次启用时单独建基线
         发送失败、QQ 未连接时不推进游标
```

Bilibili 与 Discord、X 使用独立的转发组和来源游标；全局来源、QQ 群启用状态以及当前
转发组成员关系必须同时满足才会投递。消息文本使用“自动转发来自 Bilibili 中[UP 主名称]的投稿”
来源头，优先使用 RSS 投稿作者，缺少作者时回退到注册来源值；只渲染标题和
原始投稿地址（纯文本链接），并发送 RSS 提供的封面图片；不发送作者行、标签、其他分类、简介及播放统计。UP 主来源可选择视频、专栏和动态；标签与关键词来源只支持视频。来源的消息类型筛选勾选「视频」时即尝试从 Bilibili 播放接口只请求 360P 单段视频并上传本体，复用媒体下载器的大小上限（默认 30 MiB）；超过上限、多段、接口未返回 360P 或下载失败时只省略视频本体，不补发 CDN 地址或投稿页链接，不勾选「视频」则不尝试视频本体。投稿链接中的 BV 号大小写敏感（base58 变体），解析时必须原样保留：大写化会得到另一个不存在的投稿号，`view` / `playurl` 接口返回 `-400 请求错误`，视频本体只能跳过，私聊手动转发也会直接报「获取Bilibili投稿失败」。`view` 接口的常见业务错误码会转换为可读原因后再展示（例如 `62012：仅UP主自己可见`、`62004：稿件审核中`、`62002：稿件不可见`、`-404：投稿不存在或已删除`），未收录的码仍保留接口原始 message；这类投稿需要有效登录态才能抓取，请求不携带 cookie 时只会得到该提示。
RSSHub 请求失败、解析失败或发送失败只影响对应 Bilibili 来源，不会阻断其他自动链路。
Bilibili 链路复用与 X 相同的启动宽限：进程启动 4 分钟内的 RSSHub 连接异常记为
`pending`，不累计连续失败，也不推进游标。
面板在 Bilibili 转发组来源行的「内容筛选」中配置消息类型，勾选「视频」即发送视频本体，每个来源各自保存设置；来源行还提供编辑名称与地址、移除操作。
来源注册收集范围和 UID、标签名或关键词地址，加入转发组后可编辑显示名称与来源地址。来源筛选沿用 X 的内容筛选窗口，可并列设置关键词、投稿类型、消息类型和来源级翻译；关键词在标题、简介、作者与分类标签中不区分大小写匹配。消息类型筛选作用于渲染出的内容组件，与投稿类型筛选按交集生效；X 支持文字、图片、视频，Bilibili 支持文字、图片、链接、视频。标签/关键词来源只由 RSSHub 产出视频投稿，其消息类型筛选仍可独立控制文字、封面、投稿链接和视频组件。Bilibili 视频本体开关仍控制视频上传尝试。旧版标签、标题包含/排除和作者白名单筛选字段不再参与筛选，编辑保存时清除这些旧字段。
若 RSSHub 日志显示 Bilibili 上游 `412 Precondition Failed`，RSSHub 通常会对外返回 503；此时
需要使用带 Chromium 的 RSSHub 镜像，或为 RSSHub 配置有效的 `BILIBILI_COOKIE_1`。

X RSS 使用独立的持久化投递队列：`settings.json` 中的 `x_protection` 控制所有 X 来源合计的
最短发送间隔、每小时成功投递上限、每来源积压上限和超限策略。默认值为 5 秒、300 条/小时、
每来源 100 条；这些默认值比 Bilibili 的节奏宽松。队列保存在 `data/x_protection.json`，
单独后台任务按全局限额排空队列；QQ 未连接或投递失败时保留条目，恢复后继续处理。队列文件
整体损坏或版本不支持时暂停 X 自动投递并保留原文件，修复后重新读取。

Bilibili 另有一层独立的投递保护：`settings.json` 中的 `bilibili_protection` 控制全链路
最短发送间隔、每小时成功投稿上限、每个来源的积压上限和超限策略。积压队列保存在
`data/bilibili_protection.json`；启动恢复时校验游标格式，损坏条目单独跳过，不阻断其他来源。
跨来源投递去重与 X 共用 `data/delivery_dedup.sqlite3`，键由 Bilibili 原生投稿 ID 和 QQ 群组成；重复命中的来源会推进自己的游标并移除相应队列项，不会再次发送或消耗一次实际发送限额。失败群不记为已送达，仍可补发。Discord 继续使用原有频道/消息/群游标与重试保护；授权 QQ→QQ 手动转发不参与 RSS 去重，用户可以再次主动转发同一条消息。
若整个文件无法读取、JSON 无效或顶层格式错误，Bilibili 自动投递会暂停且不推进游标；
原文件不会被覆盖，修复文件后轮询会重新加载。此类故障通过 `protection_error` 与
`protection_failed` 显示为“投递保护异常”，不再归类为 RSSHub 请求失败。共享 JSON 写入函数
在原子替换前执行 flush 与 fsync，确保临时文件内容已同步至磁盘；这不能替代备份。
选择“保留最新、跳过旧投稿”时，队列超限会优先丢弃旧内容；
选择“保留最旧、跳过新投稿”时，新内容先记录为延后跳过，只有保留的旧内容处理完后才推进游标，
避免游标提前越过仍需发送的投稿。关键词和投稿类型筛选在内容进入积压队列前执行。
投递调度通过统一的队列移除函数处理已投递、已去重和被筛选条目；仅在来源队列清空后推进延后跳过记录，各分支仍在原位置保存状态。

Bilibili 与 YouTube 各有后台队列任务，每 5 秒检查已连接账号的积压，投递失败的账号等待 30 秒，其他账号继续检查；来源轮询时仍可立即尝试投递。任务复用现有限速、去重和发送前路由快照，应用关闭时取消并等待任务结束。后台投递计数合并到下一次轮询统计。账号配置模式使用账号级队列锁；旧版无账号配置模式使用原有投递保护锁协调。上游请求间隔与平台限流仍按各链路共用。

两条链路的队列保存失败时记录保护错误并停止当前操作，后续操作先重试保存内存中的队列再继续处理；写入取消时同样要求重新保存。按“保留最新”裁剪时先保存队列，再推进丢弃条目的游标。来源筛选跳过的条目先写入延后跳过列表，待保留队列清空后推进游标，避免较新的筛选结果越过较旧的待发条目。

## 4.3 YouTube → QQ 轮询流程

YouTube 第一期只转发频道视频的标题、封面和链接，不解析或上传视频本体，也不提供关键词/搜索来源。来源配置保存在 `settings.json` 的 `youtube_sources`，转发组保存在 `youtube_forwarding_groups`，轮询间隔为 `youtube_poll_interval`（默认 300 秒，低于 30 秒按 300 秒处理），投递保护为 `youtube_protection`。本机 `.env.prod` 可选配置 `YOUTUBE_DATA_API_KEY`；配置后以官方 Data API 为主，RSS 作为备用。未配置 Key 时使用官方频道 RSS。Key 可从 YouTube 页面右上角钥匙按钮或「设置 → 机器人与服务」打开独立配置窗口保存，接口只返回是否已配置，不回传密钥；保存写入本机 `.env.prod` 并由面板触发机器人重启。状态窗口中的失败提示使用简短分类，详细错误保留在运行日志。`YOUTUBE_PROXY` 可选覆盖 YouTube 请求代理；留空时沿用 `DISCORD_PROXY` 或系统 TUN。

```
plugins/youtube.py
    │ ① 在同一 settings 快照读取启用的来源与每来源目标群（config.get_youtube_polling_snapshot）
    │ ② 配置 Data API Key 时通过 channels.list 的 id/forHandle 解析上传列表 ID；频道 ID/标题/列表 ID 缓存到 youtube.json
    │ ③ 配置 Key 时通过 playlistItems.list 取最新视频；沿现有游标最多分页 20 页，未追到游标则不推进
     │    └── 公开数据 Key 放在请求头；API 429/rateLimitExceeded 遵循 Retry-After 并暂停本轮 RSS/网页备用请求，服务错误使用全局退避
    │    └── API 非限流失败或配额耗尽时回退官方 RSS；未配置 Key 时直接请求 RSS
     │    └── RSS 支持 ETag/304；429 按 Retry-After 退避，404 重解析 handle；后备页也失败后进入 15 分钟来源冷却
    │    └── YouTube 请求依次使用面板专用代理、YOUTUBE_PROXY、DISCORD_PROXY 或直连。直连或回环代理遇到连接错误、连接超时或代理错误时，可重试不同且正在监听的 Windows 回环代理
    │ ④ plugins/youtube_parser.py 把 Data API 上传列表或 Atom Feed 统一转换为标题、视频链接、发布时间、封面、简介和频道名
    │ ⑤ 游标 = 发布时间秒 × 1000 + crc32(video_id) % 1000，存入 discord_last.json 的 youtube:<source_id>
    │    └── 首次启用来源或目标群时先建立基线，不补发频道历史
    └── ⑥ 新视频进入持久化限速队列，由全局锁每次投递一条；发送使用 youtube:<video_id> 幂等键
```

来源 ID 形如 `channel:UC...` 或 `channel:@handle`。`data/youtube.json` 保存解析后的频道 ID、频道标题、Data API 上传列表 ID、Feed URL 与 ETag；频道 ID 变化时完整重取，避免 304 复用旧源内容。Data API 列表和 Atom Feed 统一转换为视频结构，缺少视频 ID、标题或有效发布时间的条目跳过；重复视频 ID 只保留首条。分页回补最多取 20 页，仍未到达当前群游标时本轮不入队、不推进游标。游标后缀让同一秒发布的多个视频仍有稳定顺序，读取层按游标升序处理。首次启用或新增目标群时，`dedup.apply_baseline` 把当前最新视频写为各群基线，行为与 Discord/X/Bilibili 一致。

YouTube HTTP 客户端按代理地址复用。请求遇到连接池等待超时（`PoolTimeout`）时替换对应客户端并立即重试一次；仍失败则保持游标不变，跳过共用同一连接池的频道页后备，等待正常轮询。Data API 的连接池超时使用固定 30 秒冷却，不累计为上游服务错误的指数退避。HTTP 429、404/handle 重解析、其他 HTTP 错误及频道页后备仍按上面的规则处理。

频道 RSS 的 404 冷却按账号和来源分别保存在内存中，删除来源后清理对应冷却；Data API 的共享请求限流与客户端仍由各账号共用。
频道视频页后备解析的详情缓存按最近使用顺序最多保留 2048 条，超过上限时淘汰最久未使用的条目。

每个来源的消息类型筛选（文字/图片/链接）与关键词筛选在入队前和投递时共同生效；关键词在标题、简介和频道名中不区分大小写匹配。渲染始终保留来源头；关闭“文字”不发送标题，关闭“链接”不发送视频地址，关闭“图片”不下载封面。翻译复用共享 `translation` 服务配置和来源级 `translation_enabled`/`translation_append_original`/`translation_show_datetime`，翻译时跳过来源头；`btnTranslationYoutube` 批量写入所有 YouTube 来源的开关。封面通过 `media.fetch_bytes_many` 下载，YouTube 主机优先使用 `YOUTUBE_PROXY`，否则使用 `DISCORD_PROXY`，下载失败时降级为图片链接。

投递保护沿用 `plugins/bilibili_rate_limit.py` 的纯逻辑，但队列独立保存在 `data/youtube_protection.json`：默认最短发送间隔 60 秒、每小时 10 条、每来源积压 10 条，超限可选择保留最新或最旧。队列状态损坏时本轮记为 `protection_failed` 并暂停投递，不覆盖原文件。轮询结果取值只有 `ok`、`fetch_failed`、`parse_failed` 和 `protection_failed`；某来源失败只影响该来源，不会阻断其他来源。`source_health` 记录上一轮各来源的检查结果和实际使用的 provider。当前轮询通过 `poll_progress` 按账号发布来源总数和每个已完成频道的结果。每个频道完成后立即更新进度，整轮结束时才更新最近轮询时间及发现、投递和失败计数。`/api/youtube/status` 还返回来源/启用数量、转发组数量、保护配置、积压条数、Data API 是否配置及冷却时间。读取配置和探测 Windows 回环代理端口在线程池执行。

YouTube 视频可经授权用户引用链接手动解析；该路径发送标题、封面和链接。自动投递复用 `send_and_record` 的 `youtube:<video_id>` 幂等键，成功群写入与 X/Bilibili 共用的 `data/delivery_dedup.sqlite3`，重复调度或重启重投时不会再次发送；来源游标负责正常增量，幂等记录负责跨队列/重启兜底。Discord、X、Bilibili 和 QQ→QQ 的配置、游标与投递路径不受影响。

### 群聊与私聊引用链接解析

`manual_link_resolution_enabled` 按机器人账号保存，缺省为开启；QQ → QQ 白名单卡片的链接图标可立即切换。链接抓取前和发送前均检查该设置，关闭后提示用户；普通 QQ 内容手动转发不受影响。

官方 QQ 由 `command.py` 与 `qq_fwd.py` 分发，个人 QQ 由 `personal_qq_inbound.py` 分发；共用 `command.py` 的单链接校验和平台抓取、渲染。裸 `/转发` 必须引用恰含一个 URL 的普通消息，重复 URL 也算多个；在群聊回到当前群，在私聊回到当前用户。发送前重新检查用户授权及群的启用和账号归属。私聊带序号命令仍发到选定群，链接不允许回退到最近消息。解析不读取来源及用户筛选；图片化由全局选项控制。YouTube 使用 oEmbed 获取视频信息，只发送标题、封面和链接；Steam 新闻查询限于 API 最近返回的最多 100 条。带目标群的手动链接投递使用严格媒体结果：上传失败会继续尝试其余媒体并报告未完整送达。原 Bilibili 群消息自动触发插件不再加载，旧设置保留但不生效。个人 QQ 引用受本次连接的消息缓存限制。

## 4.4 统一翻译路由与 AI 模型轮换

Discord、X RSS、Bilibili RSS、YouTube RSS、Steam 和 QQ 手动转发在完成消息渲染后，统一通过 `plugins/translation.py`
按当前链路配置尝试首选服务和后备服务：

服务路由保存在 `settings.translation`，设置页「翻译服务配置」窗口提供首选/次选服务及六个链路开关，底栏钥匙按钮打开 AI API 与腾讯 TMT 凭据窗口。六个链路开关位于 `#translationConfigModal`：Discord、X、Bilibili、YouTube、Steam 开关分别批量写入对应来源的 `translation_enabled`，
「手动转发」开关写入 `settings.translation.enabled`。自动转发仍按来源条目决定是否翻译；
新增 Discord、X、YouTube 和 Steam 来源显式默认开启翻译，Bilibili 来源和 QQ 手动转发默认关闭；已有来源及旧配置迁移保持原有行为。没有来源时，批量开关显示新来源默认状态并禁用，添加来源后才能切换。
Discord/X 手动转发通过 `manual=True` 读取配置，`enabled` 只看共享手动开关，而
`append_original` / `show_datetime` 仍沿用来源设置；纯 QQ 与 Bilibili 手动转发回退到
`translation` 全局配置。YouTube 自动投递翻译时跳过来源头（`skip_leading_parts=1`），只翻译标题和链接所在正文；Steam 翻译整条已渲染通知。

Discord 实时转发、启动补发和失败重试共用 `plugins/forward_service.py`；频道筛选与翻译配置读取都在线程池执行，避免 settings 文件版本检查占用事件循环。
统一翻译路由及 AI/TMT 适配器读取服务配置、生成缓存身份和记录 AI 档案状态时也在线程池读取 settings，避免翻译请求中的文件版本检查占用事件循环。

```
消息正文
    │
    ▼
plugins/translation.py
    ├── 腾讯 TMT → plugins/tencent_tmt.py
    └── AI API  → plugins/ai_client.py
                    ├── 本机 Ollama（loopback:11434）→ /api/chat，think=false
                    ├── 其他服务 → OpenAI 兼容的 /chat/completions
                    ├── 按 ai_profile_priority 逐项请求已配置的模型档案
                    ├── 某项调用失败（含网络错误、超时或空响应）→ 尝试下一档案
                    ├── 全部档案失败且明确模型不可用/过载 → 查询 /models 并尝试未配置的模型
                    └── 成功后记录实际使用的模型和档案
```

本机地址仅在 HTTP loopback 且默认端口为 11434 时走 Ollama 原生接口；请求关闭 thinking，
并将响应中的 Qwen 思考标记清理后再交给翻译路由。其他 AI 地址继续使用 OpenAI 兼容协议。

用户配置的 AI 档案按 `ai_profile_priority` 顺序逐项尝试；配置列表中的网络错误、超时、
空响应和普通配额错误都会继续到下一档案。所有已配置档案失败后，服务端 `/models` 自动兜底
仍只针对明确的模型级错误：400 模型不存在/不支持、包含模型并发限制的 429，
以及明确表示无可用 worker、服务不可用或模型过载的 500/503。目录候选逐个失败后，
再视为本次 AI 服务失败；所有翻译服务均失败时，
翻译路由返回空结果，由调用方保留原文。
`/models` 查询失败会记录诊断并继续交给统一翻译路由尝试服务级后备。
AI completion 的 `message.content` 必须是字符串；非文本 JSON 值视为无效响应并进入后备路由，不会将 Python 对象表示当译文发送。
AI 模型目录按 API 地址使用 128 项 LRU；已配置档案和优先级顺序保存在 `settings.ai_profiles` 与 `settings.ai_profile_priority`，旧配置缺少优先级字段时由原主用档案和现有档案顺序迁移补齐。
AI 配置校验限制超时为 1–300 秒、最大输出长度为 1–1,000,000 tokens；旧版兼容配置和每个 AI 档案使用同一上限，超界 settings 不会进入运行时配置。
settings 保存统一由 `plugins/settings_model.py::validate_settings()` 按配置域顺序校验；字段规则拆分到账号/路由、RSS 来源、定时消息、翻译、AI 和转发组校验函数，定时消息再分别验证间隔与日历计划。面板保存时对 Discord、X、Bilibili、YouTube、QQ→QQ 五个转发组列表分别限制为最多 30 组；主入口仍返回首个错误并保留原错误信息。YouTube 来源校验只接受 `kind: channel`，播放列表、搜索或其他来源类型会被拒绝；消息类型只允许文字、图片、链接，投递保护参数按与 Bilibili 相同的范围检查。
同一消息的翻译缓存也纳入原文摘要和完整的 AI 档案优先级链（每档案 ID、API 地址和模型，以及 TMT 地区/项目）身份；正文编辑、重排优先级或切换服务配置后不会继续复用旧译文。
缓存尚未建立时，同一消息与完整路由身份的并发翻译调用共用一个在途结果，避免同一 AI/TMT 请求同时重复执行；请求失败后后续调用仍可重试。

`plugins/health_api.py` 提供最近一次真实翻译成功使用的服务和模型，管理面板据此在模型列表中将对应项标为
“工作中”。面板中的 AI API 检测是对每个配置的独立直连检测，不触发运行时模型轮换；每个档案保存自己的最近检测状态，
模型优先级单独保存。配置字段收在可折叠区域，通过选择模型列表项切换编辑对象。

---

## 5. QQ 私聊命令与手动转发流程

```
QQ 私聊消息
    │
    ├── 以 "/转发" 或 "/私聊转发" 开头 ► plugins/command.py
    │                                      │ ① 白名单校验（config.get_active_user_openids）
    │                                      │ ② 未授权 → 回复拒绝
    │                                      │ ③ 裸 /转发 → 引用单链接并回复当前会话；/转发 列表、/私聊转发 → 目标名单
    │                                      │    /转发 {序号...} 或 /转发 全部 → 取引用消息，
    │                                      │    普通内容未引用时回退最近一条普通私聊（600 秒内）；链接必须引用
    │                                      │ ④ Discord 链接 → fetch_message + build_parts
    │                                      │    X 状态 / Bilibili 投稿链接 → 对应抓取和媒体渲染器
    │                                      │    普通文字/附件 → qq_fwd.build_forward_content
    │                                      └── ⑤ 翻译 → send_relay_message → QQ 群
    │
    ├── 以 "/注册" 或 "/注册群" 开头 ──► plugins/registration.py
    │                                      │ 用户注册（不需白名单）：
    │                                      │    /注册（按钮点击即提交，无需资料）
    │                                      │ 绑定当前 User OpenID 写入
    │                                      └── data/qq_registrations.json，等待面板审核
    │
    └── 其他命令 ──────────────────────► plugins/manage.py
                                           │ ① 白名单校验（同上）
                                           │ ② 未授权 → 回复拒绝
                                           │ ③ 命令分发：/运行状态 /群列表 /频道列表 /权限列表 /
                                           │    /补发状态 /定时消息 /菜单
                                           │ ④ 通过 Windows 本机管道调用桌面管理路由
                                           └── ⑤ 回复执行结果
```

QQ 私聊管理命令依赖桌面进程持续运行；窗口隐藏到托盘时本机管道仍可用，退出桌面端后机器人可继续转发，但管理命令暂不可用。
管理命令使用的 QQ 白名单在线程池读取；等待 settings 文件版本检查时事件循环仍可处理转发任务。多个 QQ Bot 的重启连接确认回调串行消费同一标记，避免并发重复回复。
群、频道和权限列表读取设置失败时，QQ 命令会报告管理 API 错误，不会显示成空列表；`/运行状态`、`/补发状态` 及 `/定时消息` 查询时校验读取失败时也会报告错误，不会伪装为已停止、默认开启或空配置。

私聊手动转发采用**引用消息 + 序号直发**，不再维护选择卡或 pending 状态：

- 入口：`/转发 列表`、`/私聊转发`（也接受 `/转发 私聊`）返回纯文本编号名单和转发方法；裸 `/转发` 要求引用单个链接并回复当前会话；名单不再附带目标按钮。
- 转发：`/转发 1 3` 把引用消息发往对应序号的群；`/转发 全部`（仅私聊）发往全部已启用群。序号只接受 ASCII 十进制，重复序号去重；越界回复「无法找到对应的转发群」，非数字参数回复用法提示。
- 内容来源：优先读取 QQ 引用（`event.reply`，缺失时回退 `msg_elements`）；普通内容未引用时使用该用户最近一条普通私聊（`_c2c_last_content[user]`，600 秒内）；链接必须引用。机器人消息、以 `/` 开头的命令消息和空引用会被拒绝。
- 新版 QQ 引用事件把引用内容放在 `parallel_message.msg_nodes`，`msg_elements` 只保留 `msg_idx`/`message_type`，缺少适配器必填的 `content`；`plugins/qq_event_compat.py` 会把节点内容回填到与 `ref_msg_idx` 对应的引用元素，否则整条 `/转发` 事件会在 pydantic 校验阶段被丢弃。
- 普通文字消息：已授权用户的普通文字消息会写入最近内容缓存，但不消费事件，`plugins/manage.py` 仍会回复「未知命令」；其中包含 http(s) 链接的消息在缓存后还会 `mark_consumed`，低优先级 matcher 不再回复「未知命令」。未授权用户的内容不记录，由 `plugins/manage.py` 回复准入提示。relay 指令本身仍会 `mark_consumed` / `stop_propagation`，避免转发命令再被当作未知命令回复。

引用内容若是 Discord、X/Twitter 或 Bilibili 链接，会抓取单条原消息并按对应媒体规则发送；Bilibili 视频只尝试 360P 单段本体，复用媒体大小上限，超限、多段、非 360P 或下载失败时省略视频且不补链接，媒体无法获取时报告内容不完整。Discord 与 X 的视频同样只发送视频本体，拿不到时不补链接；X 公开时间线回退路径取最低码率档。Bilibili 手动转发支持投稿视频与 opus 内容（专栏、动态）：`bilibili_parser.parse_manual_post_url` 统一识别 `/video/`、`/opus/{id}`、`/dynamic/{id}` 和 b23.tv 短链（短链跟随重定向后重新判定类型），`fetch_bilibili_manual_post` 按类型分派——视频走 `x/web-interface/view` 取分 P 与封面，专栏与动态共用 `x/polymer/web-dynamic/v1/detail`，由响应中的 `item.type`（`DYNAMIC_TYPE_ARTICLE` 为专栏，其余为动态）区分，`bilibili_parser.parse_opus_detail` 把两种结构归一为同一 post 形状并补上 `post_type`。专栏渲染标题、简介摘要（`major.article.desc`）、封面（`covers[0]`）和 `jump_url`；动态渲染正文（`module_dynamic.desc.text`）与封面（`major.draw.items[0].src`）；接口返回的 `//` 与 `http://` 地址统一补全并升级为 https。该路径按链接直连接口且不携带 Cookie，仅 UP 主可见等需要登录态的内容仍无法抓取；正文只在手动转发（传入 `enabled_types`）时渲染，自动转发格式不变。三种私聊手动转发都由 `config.get_active_user_openids` 执行同一套 QQ 用户白名单校验；这是授权用户触发的 QQ → QQ 手动操作，不是 QQ → Discord 自动同步。
普通文字与附件由 `qq_fwd.build_forward_content` 构造；QQ 表情不在 `get_plaintext()` 中，私聊会优先保留原始文本与表情段。私聊转发按用户串行处理（`_get_c2c_lock`），授权、目标群及翻译配置均在线程池读取，等待 settings 文件检查时事件循环仍可调度其他消息。
适配器将小程序卡片展开为文本时，手动转发隐藏 `source_logo` 和 `preview` 图片地址以及与摘要重复的标题，保留摘要、来源和其他字段；这不等于恢复原生小程序卡片。群引用的作者标识与当前成员最近消息的作者标识一致时，可补全缺失的昵称和头像资料；标识缺失或不一致时不推测原作者，仍按已有群名及默认头像降级。
转发入口负责引用校验、最近内容回退、目标群复查和投递；Discord/X/Bilibili 内容分别由来源 helper 准备，返回具名的文本、媒体、翻译身份和配置。抓取失败或筛选为空时由入口统一回复既有提示并终止本次转发。

QQ 私聊命令由多个 `on_message` matcher 共用同一事件流：`plugins/command.py`（priority=14）、`plugins/registration.py`（priority=15）、`plugins/manage.py`（priority=20）。这类全局 matcher 的 `bot` 参数必须注解为通用 `nonebot.adapters.Bot`，再在函数体内用 `isinstance` 判断具体平台；直接注解 `QQBot` / `DiscordBot` 会让 NoneBot 的参数校验在进入函数体前对另一平台的事件抛 `TypeMisMatch`，日志表现为大量 `Running Matcher ... failed`。relay 消费消息后除调用 `stop_propagation()`，还在 `plugins/c2c_consumed.py` 登记事件 ID，低优先级 matcher 先检查该标记；在 `stop_propagation` 异常链可能丢失的运行环境（Nuitka 编译产物）中，缺少该兜底会让同一条消息被回复两次（例如转发后额外收到「未知命令」）。

QQ 私聊管理入口只允许查询。短命令 `/状态`、`/定时`、`/补发`、`/分组`、`/分组 详情`、`/账号`、`/群组`、`/频道`、`/权限` 和 `/申请` 在只读校验前映射到原有命令，长命令继续兼容。`plugins/manage.py` 统一拦截 `/重启`、`/定时消息` 的操作参数及 `/补发状态` 非查询参数（`刷新` 除外），返回管理界面提示；官方 QQ 与个人 QQ 共用该分发规则。菜单与机器人状态图片保留卡片大标题，详情使用 20px 正文字号，沿用共享卡片字体和主题。菜单和查询不再生成按钮，官方 QQ 经 `send_titled_reply`、个人 QQ 经其回复封装使用共享图片渲染；图片化关闭或渲染失败时回退文字。手动转发和注册仍由各自处理器处理。

QQ 群手动转发在 `plugins/qq_fwd.py`，与私聊共用「引用消息 + 序号直发」：`/转发 列表` 返回当前同转发组内的纯文本目标名单与用法，`/转发 1 3` 把引用消息（未引用时回退该成员最近一条普通群消息，600 秒内）直接发往对应序号的群。目标群按与当前群至少共同属于一个已启用 QQ 转发组计算，跨组合并去重并排除当前群。实际发送前再次校验目标群仍有效；全部失效时回复「未转发：目标群已不可用，请重新选择」。转发结果只回复一次：成功与失败的目标群分别列在同一回复里。转发内容开头使用“转发于「群名」：”标注来源群，来源文字与正文之间空一行。纯文字正文与来源行同消息；含图片时，先发来源与完整正文，再逐条发送图片，使图片显示在正文之后。普通自动转发的发送行为不变。目标条目和关联群从同一 settings 快照在线程池读取；同一群内同一成员的命令和内容消息共用一把锁，保证引用与最近内容的顺序。QQ 附件下载受并发和大小限制，应用关闭时会先回收在途下载再关闭 HTTP 客户端。序号只接受 ASCII 十进制数字；无法解析或超出列表范围的输入按无效命令回复，不会中断事件处理。重复 OpenID 仅在首次符合启用目标条件时去重，前置禁用重复项不会遮住后续启用项。源群有重复登记时，只要任一匹配项启用即可发起转发；全部禁用仍会拒绝。群聊目标范围限定在同转发组内，不提供「全部群」；内容缓存 `_last_content[(group, member)]` 按 `CONTENT_MEMORY_SECONDS` 过期。
旧配置迁移只复制结构有效的 QQ 群成员列表；旧组数据存在但成员结构无效且没有可迁移的有效关系时，迁移为空组，不扩大到全部启用群。

媒体构造或翻译抛出异常时会记录错误并回复「转发失败」，避免异常离开事件处理器后用户无反馈。发送仍由 sender 统一处理。
私聊与群手动转发的“最近一条消息”时间窗用单调时钟判定，不受系统日期校准影响；窗口固定为 600 秒（`CONTENT_MEMORY_SECONDS`）。

QQ 群消息中的 `/注册群`（plugins/registration.py）：
发送者 `member_openid` 必须在 `qq_user_openids` 白名单内（白名单在线程池读取），申请绑定当前
Group OpenID 写入 `data/qq_registrations.json`，等待面板审核；私聊 `/注册` 同样绑定当前 User OpenID。
申请人和管理员通过唯一 `XXXX-XXXX` 识别码对应待审申请，无需输入 QQ 号、昵称、群号或群名；按钮点击即提交。审核时无资料的空字段不会覆盖已有条目的名称和账号信息。
注册命令只接受 `/注册` 与 `/注册群` 两种中文斜杠形式；旧英文命令不再触发注册。群内命令可 @机器人发送；只有 QQ 群开启「接收所有消息」后，裸 `/注册群` 才会被平台推送。

官方 QQ 群事件回复（包括命令回复和 Bilibili 自动响应）由 `plugins/qq_keyboard.py:send_event_message` 通过 `send_to_group` 直接发送，不附带触发消息的 `msg_id`，因此不会自动 @ 原发言人；私聊回复继续走事件回复路径。

群内只有「单独 @ 机器人、不附带任何内容」会由 `plugins/manage.py:group_at_hint` 显示当前群可转发目标列表；@机器人后带文字、附件或引用，以及未知斜杠命令都不回复。群聊 `/菜单` 同样显示转发目标列表，不再提供独立群聊菜单；@其他成员和普通消息不会触发提示。
优先采信 QQ 事件的 `is_tome()` 判定（该值基于适配器自身身份，避免与 `bot.self_id` 的格式差异）；同时识别 `to_me`、`mention_user`、`at` 等消息段，优先接受 `is_bot` 标记，再比较 `user_id`、`qq`、`openid` 或 `target` 与机器人 ID。提及确认后，再按「纯文本为空、没有 `event.reply` 引用、没有附件、消息段除提及与空白文字外没有其他类型」判定是否单独 @；@其他成员、普通群消息以及无法确认提及目标的旧空文本事件不触发。
`/菜单`、`/转发` 和 `/注册` / `/注册群` 仍由各自命令处理器响应；群聊普通文字消息只更新最近内容缓存（私聊普通文字仍会收到「未知命令」提示，包含链接的消息缓存后不再提示），不会触发转发，只有带序号的 `/转发` 命令才会投递。
`scripts/test_manage_group_at_hint.py` 覆盖单独 @机器人的多种事件格式、@其他成员、普通群聊、已知命令、无法确认提及目标的旧空文本事件、机器人消息，以及 @机器人附带文字/附件/引用和未知命令的静默。


---

## 6. 权限 / 自动发现 / 身份库的关系

```
机器人收到 QQ 群消息 / 被拉进群 / 收到私聊
    │
    ├──► 自动发现（plugins/command.py）
    │      把 group_openid 写入 data/qq_group_openids.json
    │      把 user_openid  写入 data/qq_user_openids.json
    │      ⚠️ 只记录，不授权，也不进同步名单。需先注册再经面板审核
    │      面板同步预览/同步与注册审核会校验现存发现文件；文件缺失视为空，损坏 JSON、错误容器或无效 Bot 归属映射会明确报错并保留原文件
    │
    ├──► 注册申请（plugins/registration.py）
    │      用户私聊：/注册 → 绑定当前 User OpenID
    │      群聊（白名单用户）：@机器人发送 /注册群；开启群内全量消息后可发裸命令
    │                    → 绑定当前 Group OpenID
    │      写入 data/qq_registrations.json（同一 openid 只有一条记录）
    │      每条待审记录有唯一 XXXX-XXXX 申请识别码；用户/群提交后会收到此码，
    │      管理员可让申请人转交识别码，再与面板中的识别码对应
    │      QQ号、昵称、群号和群名均为可选资料，不影响申请归属与识别
    │      面板「注册审核」：√ 通过 → 按同步流程加入 settings（默认禁用），
    │                        有填写资料时带入条目；空资料不覆盖已有名称/账号
    │                        × 拒绝 → 申请消失（重新注册会再次出现）
    │
    ├──► 身份记录（plugins/identities.py）
    │      把昵称/群名、最后活动时间按 Bot 写入 data/qq_identities.json，保留旧资料与管理员备注；无效、非有限或超前超过 5 分钟的事件时间回退到当前时间
    │      QQ 高频消息触发的 OpenID 与身份文件操作在线程池执行，避免阻塞 asyncio 消息循环
    │      身份资料落盘失败只记录警告并跳过展示信息更新，不影响已完成的自动发现
    │      面板读取身份库时，缺失文件视为空资料；损坏 JSON 或无效容器结构会报告错误，不伪装成名称和备注被清空
    │      面板在单次身份资料快照上同时生成用户和群信息，避免一次响应混用不同写入时点
    │      ⚠️ 纯展示用，绝不参与权限判断
    │
    └──► 权限判断（plugins/config.py）
           唯一权限来源：data/settings.json 里的
           qq_group_openids[*].enabled = true
           qq_user_openids[*].enabled = true
           ⚠️ 自动发现/注册审核通过的新群/新用户默认 enabled=false
              必须在管理面板手动勾选才放行
```

**四个关键原则：**

- `qq_user_openids` 和 `qq_group_openids`（settings.json 中的列表）是**唯一的权限来源**。
- 自动发现**不会自动授权**，也**不直接进同步名单**；只有主动注册后才会出现在面板审核列表里。
- 注册 ≠ 授权，审核通过 ≠ 自动启用：审核通过只是把 openid 加入 settings（`enabled: false`），必须由管理员手动勾选。
- `qq_identities.json` 是**身份资料库**（昵称、群名、备注），只用于面板展示，不参与任何放行判断。


---

## 7. 管理面板核心卡片与诊断工具

### 7.1 QQ 接收群

多 QQ Bot 配置使用面板左上角的 QQ Bot 下拉框作为工作区。Discord → QQ 和 X → QQ
页面只展示当前 Bot 发现并归属的群，不再在每个群行单独绑定 Bot；同一个实体群可以因
不同 Bot 使用不同的 `group_openid`，分别加入多个 Bot 工作区。新发现或注册审核通过的群
记录发现它的 Bot；旧配置中 `bot_id` 为空的群继续兼容为第一个已连接 Bot。
若 settings 中同一 OpenID 重复，运行时优先采用首个启用条目的 Bot 绑定；没有启用项时按首条登记绑定处理重试目标。
多个 Bot 并行发送时，单个 Bot 批次的意外异常只将该 Bot 负责的群标记为失败；其他 Bot 的成功结果仍进入去重与投递追踪。

机器人状态接口同时返回整体 QQ 连接状态、已连接 Bot ID 列表，以及 Discord/QQ 是否仍有网关任务进行中。
面板优先按当前工作区的逐 Bot 状态显示；单 Bot 在旧版健康接口下可回退到整体 QQ 状态，多 Bot 缺少
逐 Bot 状态时显示「状态未知」，避免把其他 Bot 的连接状态误算过来。状态卡仅在所需连接未建立且没有
进行中的网关任务时显示红色失败光效；启动握手期间按等待状态处理。

| 项目 | 说明 |
|------|------|
| 数据来源 | `settings.json → qq_group_openids` |
| 展示辅助 | `qq_identities.json → groups`（群名） |
| 每行字段 | openid、名称（群名，申请人提供时审核通过后带入）、账号（群号，申请人提供时审核通过后带入）、启用/禁用、测试标记 |
| 同步按钮 | "注册审核"：读取 `data/qq_registrations.json`（群注册申请），√ 通过 → 按同步流程加入 settings（默认禁用，可选群名/群号带入条目），× 拒绝 → 移除申请；管理员勾选后生效 |
| 影响范围 | 实时转发目标群、启动补发目标群 |

### 7.2 Discord 转发频道

| 项目 | 说明 |
|------|------|
| 数据来源 | `settings.json → discord_channels` |
| 展示辅助 | Discord API 真实频道名（面板点"刷新频道记录"时拉取，缓存于 bot 进程） |
| 每行字段 | 频道 ID、显示名、启用/禁用、测试标记 |
| 同步按钮 | "刷新频道记录"→ 执行 `scripts/diagnose_channels.py`，更新本机 `data/channels_audit.json` 与仅本地保存的 `data/channels_audit.md`，展示哪些频道 bot 有读权限 |
| 影响范围 | 哪些 Discord 频道的消息会被转发 |

### 7.3 私聊权限

| 项目 | 说明 |
|------|------|
| 数据来源 | `settings.json → qq_user_openids` |
| 展示辅助 | `qq_identities.json → users`（昵称、管理员备注） |
| 每行字段 | openid、名称（昵称，申请人提供时审核通过后带入）、账号（QQ号，申请人提供时审核通过后带入）、启用/禁用 |
| 同步按钮 | "注册审核"：读取 `data/qq_registrations.json`（用户注册申请），√ 通过 → 按同步流程加入 settings（默认禁用，可选昵称/QQ号带入条目），× 拒绝 → 移除申请 |
| 影响范围 | 哪些 QQ 用户可以使用 relay 命令和管理命令（status/restart/mode 等） |

### 7.4 运行日志、消息追踪与连接诊断

设置 → 启动与维护 → 运行日志窗口内的「消息追踪」按钮打开二级窗口，读取 `message_trace.py` 保存的最近
50 条投递记录，展示来源、消息摘要、目标群、最终结果与重试次数。设置 → 启动与维护中的
「连接诊断」按钮只读显示进程、Discord、QQ 连接和当前工作区待重试投递数量，不会发送测试消息。机器人进程与 PID 为共享状态；待重试数量按当前 Bot 绑定的接收群统计，连接清单仍返回全部 QQ Bot 并由面板按当前工作区判断连接状态。
面板看门狗在机器人进程正常但 QQ 或 Discord 连续不可用 2 分钟时重启整个机器人进程，尝试恢复网关连接；
因此另一平台也会短暂重连。持续故障时，两类自动恢复重启的间隔分别从 5 分钟逐步延长，最长每小时一次；双链路同时故障时共享重启冷却，避免连续重启。
Discord 与 QQ 网关启动失败后由 `plugins/discord_reconnect.py` 常驻监督：启动 15 秒后首次检查，未连上时按 15／30／60 秒退避持续重连，连上后每分钟巡检，不设次数上限，避免适配器取 token／网关地址失败后永久离线；每次 Discord 重试前 `plugins/proxy_guard.py` 检查 `DISCORD_PROXY` 的本机端口，端口失效时改用 Windows 系统代理当前端口，并同步给 Discord 适配器与驱动配置。补发抓取与媒体下载的缓存 HTTP 客户端会记录创建时的代理，配置变化后在下次请求时按新端口重建，避免出现网关已在线但补发持续连接失败。
「失败通知」开关控制失败提醒；QQ → QQ 状态栏图标和设置页开关共用该配置。通知按发生故障的 Bot 读取各自的开关与授权用户；投递失败及维护提醒的冷却键包含 Bot 身份、失败项和收件人，避免一个 Bot 的通知抑制另一个 Bot。维护服务逐账号查询 X、Bilibili、YouTube 状态，来源、配置和队列告警只发给对应 Bot；Bot API 再按告警 ID 强制收窄到归属账号，旧调用漏带账号范围时也不广播。无法确认归属的账号专属告警不发送；尚未迁移到独立账号配置的旧版 RSS 告警仍按共享来源处理；共享设置文件、数据库及备份错误通知所有配置 Bot。冷却只在私聊发送成功后开始，暂时发送失败的收件人可在后续失败回调中重试。

---

## 8. 重要数据文件

全局出站代理由设置页维护在 `data/network_proxies.json`，字段为 Discord、X、远程 RSSHub、Bilibili、YouTube、Steam、翻译/AI。它不属于单个 QQ Bot 工作区配置；修改后由面板重启机器人。HTTP/HTTPS 地址按链路分别应用，未配置时保留各链路现有的环境变量回退行为。网络代理窗口底栏可读取当前 Windows 回环系统代理，填入并检测全部七项，需通过保存按钮提交；本机/局域网 RSSHub 与本机 AI 服务绕过代理。完整配置备份包含该文件，备份可能含带认证信息的代理 URL。

手动链接解析不再使用授权用户或上游来源的筛选配置；旧配置保留以兼容已有数据。Steam 商店游戏页面使用当前账号地区，DLC 和捆绑包页面不作为游戏处理。YouTube 手动解析仅发送标题、封面和链接。图片化呈现设置仍为全局。

定时消息的年度计划必须使用日历中存在的日期。管理面板会拒绝不存在的月日组合；遗留无效计划会在配置未变期间记录一次错误并暂停该条，不会每分钟重算；2 月 29 日仍只在闰年触发。
定时消息配置读取时，间隔及月/年日期字段的整数转换溢出会回退到已有安全默认值；磁盘配置仍先经过整体结构校验。每条到期消息发送前重新在线程池读取启用群，并与该计划显式目标群取交集，避免等待 settings 文件检查时阻塞事件循环。
定时投递使用全局图片化设置：卡片顶部依次显示填写的消息标题、「定时消息」副标题及右上角图标，未填写标题时只显示副标题；正文使用普通转发卡片的正文字号和行距。正文和图片经 `render_configured_card` 排入卡片，音视频保留为独立附件；关闭图片化或渲染失败时只发送填写的标题、正文和附件，标题独占一行并位于正文之前。共享卡片渲染使用跨线程的并发限制，兼容桌面面板各请求独立的事件循环。旧计划缺少标题时按空标题处理。单次计划清除下一次执行时间前保留本次计划时间，供发送标识使用。

定时消息循环按条隔离计划时间计算与投递异常：计算抛错的计划暂停到配置变化，发送后的重算抛错也只暂停该条；发送失败则推进到下一次计划时间。其他计划继续处理，不会因一条反复抛错而每秒重试或阻塞同轮任务。

定时消息配置新增 `scheduled_message.message_groups[]`：消息组保存 `id`、`name`、`target_mode`、`target_groups`、`forward_groups` 和嵌套 `messages[]`。同组消息共用目标，计划与图片仍按消息保存。读取时 `config.get_scheduled_message_config()` 将组内消息展开为现有调度器可识别的计划，并在发送前通过 `config.resolve_scheduled_targets()` 解析群组或动态的 QQ→QQ 转发组/全部已启用群；发送仍只到当前账号已启用的群。旧 `scheduled_message.messages[]` 会由面板按目标设置归组，指定群列表相同的消息合并到一组，旧转发组/全部群目标语义保留；仍可读取未迁移的旧配置。

定时消息编辑器在正文上方提供最多 200 字符的单行标题输入；列表摘要优先显示非空标题，其次正文，再显示附件或空消息占位，复制值与显示顺序一致。列表复制按钮打开编辑窗口，确认后新增默认停用的副本，沿用内容、附件和发送计划并清除执行状态；同组内内容、附件和实际生效的发送计划相同的消息不能同时勾选，单条启用、全选及编辑保存都会检查。保存使用 `/api/settings/scheduled-message` 字段接口并携带配置 revision，只更新定时消息区域；账号切换和页面 epoch 检查阻止旧工作区草稿写入，revision 冲突时读取最新配置并刷新该区域。摘要单行省略显示，悬停可查看全文；「发送计划」列保留左侧间距，与消息摘要分开。

消息支持可选布尔字段 `enabled`，缺失时默认启用；面板按消息或当前组批量切换，编辑内容时保留状态。配置读取将停用消息排除在调度计划之外，重新启用后按当前时间重新计算下一次发送。调度不再读取全局 `scheduled_message.enabled`；私聊命令只保留查询。

`settings_model._validate_scheduled_messages()` 同时校验旧消息列表和新消息组结构，包括组级目标与嵌套计划字段；遗留“指定群且目标为空”的消息仍按顶层默认目标解析，避免旧配置被拒绝。

QQ 定时消息每条计划可选填写最多 200 个字符的标题，正文最多 20,000 个字符；仍需正文或附件，标题本身不单独构成消息。每条计划可保存一张 PNG、JPEG、GIF 或 WebP 附件，正文允许为空以发送纯图片。标题、正文和附件与消息计划一同保存在 `settings.json`。图片 data URL 每张最多 2 MiB、全部最多 3 MiB，因此沿用现有配置备份与恢复。本地图片上传失败按投递失败记录，不会生成空链接降级。定时循环的计划签名忽略图片数据，避免每秒对较大的 Base64 附件重复格式化；面板配置通过 `/api/settings` 与保存响应刷新，`/api/status` 每 3 秒只返回一次性消息的 ID 和执行状态，不重复传完整计划配置。

`plugins/json_io.update_json` 根据调用方传入的默认值校验文件顶层类型。文件缺失时使用默认值；已有文件若无法解析或顶层类型不符，会中止读改写并保留原内容，避免注册、身份或追踪数据被默认空结构覆盖。

`settings.json` 的兼容迁移只遍历类型正确的列表；已有字段类型错误时保留给结构校验处理，
由配置读取层切换到内存默认值并保留原文件，不会在迁移阶段因遍历 `null` 而提前抛出异常。
旧版定时消息间隔迁移遇到无法转换的数值（包括 Infinity）时使用保守的每日或每小时默认间隔，
不会让配置兼容阶段异常退出。
转发组的 channels、sources、groups 字段若不是列表，会在各链路归一化时按空成员处理；
不会把字符串拆成单字符 ID，也不会因此扩大路由范围。

| 文件 | 写入方 | 读取方 | 内容 |
|------|--------|--------|------|
| `data/network_proxies.json` | 设置页（`panel/network_proxy_api.py`） | bot 与对应出站客户端 | 全局按链路配置的 HTTP/HTTPS 代理；包含在配置备份中，不按 QQ Bot 分开 |
| `data/settings.json` | 面板（主要；保存时先轮转 `settings.json.bak` 备份）；bot（仅文件完全不存在时首次默认初始化） | bot（高频，带线程安全快照缓存；损坏/结构无效时内存降级，不覆盖原文件）、面板 | 启用的群/频道/用户列表、补发开关、模式预设 |
| `data/settings.json.bak` | 面板（每次保存前轮转写入） | 面板 / 人工（配置损坏或误写时恢复） | 上一版 settings.json 的完整备份（仅保留最近一代） |
| `data/restore_backups/restore-before-*.zip` | 面板 | 面板恢复流程 / 管理员 | 每次恢复前的白名单快照；多文件恢复失败时用于自动回滚，最多保留最近 10 份 |
| `data/discord_last.json` | bot | bot | Discord/X/Bilibili/YouTube/Steam 每个来源或频道每个群最后成功转发的消息 ID（去重用）；读取时校验旧版及按群游标的非负十进制 ID（最多 32 位），结构错误时中止游标读改写并保留原文，避免运行期比较崩溃或游标重置 |
| `data/delivery_dedup.sqlite3` | bot（retry.py 经 delivery_dedup.py） | bot（X/Bilibili/YouTube/Steam 自动投递） | 平台内容或状态变化与 QQ 群的成功投递记录；保留 90 天，最多 100,000 条；失败和未确认的群不记为成功 |
| `data/qq_group_openids.json` | bot（自动发现）；面板（审核通过时补回缺失 openid） | 面板（同步预览、审核补回校验） | 机器人发现的所有群 openid 及 `group_bot_ids` 归属映射（原始记录，非权限，不进同步名单） |
| `data/qq_user_openids.json` | bot（自动发现）；面板（审核通过时补回缺失 openid） | 面板（同步预览、审核补回校验） | 机器人发现的所有用户 openid（原始记录，非权限，不进同步名单） |
| `data/qq_registrations.json` | bot（注册指令）；面板（审核通过/拒绝时移除申请并写回） | 面板（注册审核列表） | 按 OpenID 绑定的待审核用户/群申请、可选资料及人工核对用申请识别码，非权限 |
| `data/qq_identities.json` | bot（自动记录） | 面板（展示） | 用户昵称 / 群名 / 最后活动时间 / 管理员备注 |
| `data/stats.json` | bot | 面板 | 转发成功/失败累计 + 当日条数；负值、布尔或其他异常计数安全归零后继续累计；异步写入被取消时仍等待当前原子更新完成再释放计数锁；损坏 JSON 或错误顶层结构时保留原文件，计数暂留进程内，持久化异常不会阻断转发或失败群重试 |
| `data/channels_audit.json` | bot（诊断脚本） | 面板 | 频道权限扫描快照（可读/可见频道列表） |
| `data/runtime_log_level.json` | 面板 | bot | 运行时日志级别（面板在线程池原子写入后 bot 3 秒内自动生效） |
| `data/bot.pid` | 面板（临时文件 + 原子替换） | 面板 | 机器人 PID 与 Windows 进程创建时间；兼容并升级旧纯数字 PID 文件，防止 PID 被同路径 Python 复用后误认；文件确实缺失才视为未启动，损坏/不可读或进程权限不足时保留现场并阻止启停 |
| `data/restart_pending.json` | bot（manage.py） | bot（manage.py） | 跨进程重启确认标记（非空发起者 OpenID、可选 Bot ID 和有限 wall-clock 时间）；文件读写在线程池执行；标记写入取消时等原子写完成后清理，避免无重启请求的孤儿标记；确认回调取消时等待标记清理完成后再释放并发锁；超过 5 分钟或超前当前时间 60 秒以上的标记、无效 OpenID 或非字符串 Bot ID 只清除不发送，允许 60 秒内的时钟回拨；成功时仅由发起命令的 QQ Bot 在重连后发送确认并清除；无 Bot ID 的旧标记仍由首个重连 Bot 处理 |
| `data/retry_pending.json` | bot（retry.py） | bot（retry.py）、面板 | 失败消息摘要、失败群、重试次数和下次重试时间；异步写入使用有界快照并在线程池完成；不保存媒体字节；文件整体损坏时保留原文件并将新欠账留给补发兜底，单条非法时间、重试次数、群列表、频道 ID 或消息 ID 只跳过该条 |
| `data/message_trace.json` | bot（message_trace.py） | bot（health_api.py）、面板 | 最近投递结果、目标群、失败原因和重试次数；自动限制记录数量，单条字段异常时安全归一化，不阻断整页历史 |
| `data/panel_auth.json` | 桌面端 | 桌面端、bot（manage.py） | 本机管道和管理路由认证令牌，不应外传 |
| `data/x_rss.json` | bot（x_rss.py） | bot（x_rss.py） | RSS ETag/Last-Modified 等轮询缓存；异步轮询的状态读改写在线程池执行；文件 JSON、顶层或 `sources` 容器损坏时状态更新不覆盖原文件，当前轮退回无 ETag 完整拉取；来源游标由 `discord_last.json` 负责，跨来源投稿判重由 `delivery_dedup.sqlite3` 负责 |
| `data/x_protection.json` | bot（x_rss.py） | bot（x_rss.py）、面板状态接口 | X 全来源限速时间窗、来源积压队列和延后跳过记录；后台投递任务逐条排队发送；损坏或版本不支持时暂停 X 自动投递并保留原文件 |
| `data/bilibili.json` | bot（bilibili.py） | bot（bilibili.py） | Bilibili 按来源及投稿类型保存的 ETag/Last-Modified、轮询缓存、专栏/动态基线和已启用投稿类型；异步轮询的状态读改写在线程池执行；文件整体或 `sources` 映射损坏时暂停轮询，避免清空基线后跳过投稿；单条来源状态损坏时只重建该来源元数据并为新投稿类型建立安全基线；状态写入失败会中止当前来源本轮，留待下轮重试 |
| `data/bilibili_protection.json` | bot（bilibili.py） | bot（bilibili.py）、面板状态接口 | Bilibili 限速时间窗、来源积压队列和延后跳过记录；异步流程读写均在线程池执行；损坏时暂停自动投递并保留原文件 |
| `data/youtube.json` | bot（youtube.py） | bot（youtube.py） | YouTube 来源的解析后频道 ID、频道标题、上传列表 ID、Feed URL 和 ETag；异步轮询的状态读改写在线程池执行；文件或 `sources` 损坏时状态更新不覆盖原文件，下轮完整拉取；来源游标由 `discord_last.json` 的 `youtube:<source_id>` 负责 |
| `data/youtube_protection.json` | bot（youtube.py） | bot（youtube.py）、面板状态接口 | YouTube 限速时间窗、来源积压队列和延后跳过记录；异步流程读写均在线程池执行；损坏时暂停自动投递并保留原文件 |

---

## 9. 重要代码文件

| 文件 | 职责 | 修改频率 |
|------|------|----------|
| `bot.py` | 入口：适配器注册、日志轮转、运行时日志级别监听；在 NoneBot 初始化前加载设置页中的 Discord 代理，使首次 Gateway 连接使用已保存设置；控制台和文件日志均关闭异常局部变量诊断，避免 traceback 输出适配器对象中的 Token | 低 |
| `plugins/network_proxy.py` | 全局代理配置的校验、原子读写、链路解析；本机/私有地址默认绕过代理 | 低 |
| `panel/network_proxy_api.py` | 设置页代理配置读写、Windows 系统代理检测及七项代理的出站连接检测。检测使用当前输入的代理和服务对应的预设目标，结果不回显代理认证信息 | 低 |
| `plugins/config.py` | settings.json 消费者：带文件版本缓存的配置读取；Discord 实时转发和 QQ 默认发送路由从单次快照取得频道/目标群/筛选及 Bot 绑定；文件缺失时初始化默认值，损坏/结构无效时内存降级（不写盘） | 低 |
| `plugins/relay.py` | 实时转发主逻辑：在线程池读取频道/群/筛选快照 → 去重 → 渲染 → 在线程池复查群状态 → 发送 → 记录 | 中 |
| `plugins/command.py` | QQ 私聊 relay 命令 + OpenID 自动发现 + 身份记录 | 中 |
| `plugins/registration.py` | QQ 注册指令（注册/注册群）+ 注册申请存储；异步处理器在线程池读取群注册白名单并取消安全地等待申请写入 | 中 |
| `plugins/manage.py` | QQ 私聊管理命令（在线程池读取授权白名单，通过本机管道调用桌面管理路由）；`/菜单` 与查询回复按图片化设置发送图片或文字 | 中 |
| `plugins/qq_keyboard.py` | QQ 消息按钮构造与发送：指令按钮 + `enter` 自动发送、5×5 行数上限、markdown 转义、群按钮布局，发送失败回退纯文本 | 低 |
| `plugins/qq_interaction.py` | QQ 回调按钮（`INTERACTION_CREATE`）：回应交互、把按钮 `data` 还原成消息事件复用现有命令处理器；仅在 Webhook 接入下可达，默认不启用 | 低 |
| `plugins/discord_reconnect.py` | QQ / Discord 网关常驻监督：适配器没有存活连接时重新发起，按 15/30/60 秒退避持续重连、连上后每分钟巡检，不再有次数上限；Discord 重试前复查 `DISCORD_PROXY` 的本机端口，失效时跟随系统代理，并把新地址同步给 Discord 适配器与驱动配置，使补发/媒体客户端在下一次请求时按新端口重建 | 低 |
| `plugins/proxy_guard.py` | 本机 HTTP 代理端口自检：`DISCORD_PROXY` 指向不可用的回环端口时改用 Windows 系统代理当前端口；纯函数，便于测试 | 低 |
| `plugins/fetch.py` | Discord 消息抓取 + 归一化 + 渲染为 QQ 消息段（唯一渲染逻辑）；消息抬头/时间/回复引用由上下文 helper 组装；正文提及/Markdown/Emoji、Embed 标题/链接/图片与附件分类分别由专责 helper 处理；图片/音频/视频附件共用下载与富媒体构造；图片/音频失败回退链接，视频失败跳过且不补链接；单条消息 200 响应 JSON 无效或根节点非对象时返回格式错误；频道元数据查询合并并限制 5 个并发，成功缓存最多 2048 项，失败（包括无效 JSON）缓存 30 秒，渲染回退为频道 ID；REST 消息作者结构无效时显示 unknown、username 类型无效时筛选值归一为空、正文类型无效时归一为空、Embed/附件集合无效时归一为空列表，媒体字段只保留字符串；内联及回退回复引用的作者结构无效时显示 unknown，昵称仅接受非空字符串，提及列表结构无效时忽略映射、正文类型无效时跳过引用行；代理配置变化后按新端口重建 REST 客户端；关闭时回收元数据与其他 REST 请求后关闭 HTTP 客户端 | 中 |
| `plugins/forward_service.py` | Discord 实时转发、补发和重试共用的消息准备与翻译流程；频道筛选及翻译配置读取在线程池执行 | 中 |
| `plugins/sender.py` | QQ 群发送：在线程池读取目标群及 Bot 绑定路由；分片、图片媒体、重试、限流退避、图片/音频链接降级、视频按 no_link_fallback 跳过；官方 QQ 明确的认证/权限不足、文件过大和可识别的内容违规停止本轮重试，其余未知错误沿用重试；日志记录可用 HTTP 状态、错误码和 Trace ID | 低 |
| `plugins/retry.py` | 发送失败欠账队列、持久化恢复与延迟重试；到期重试入口负责内容重建和发送，发送结果 helper 单独更新逐群欠账、重试次数及退避；`send_and_record` 可接收 RSS 幂等键，跨来源按群过滤已确认投递；关闭时回收频道 worker 并保留队列供下次启动恢复 | 中 |
| `plugins/delivery_dedup.py` | SQLite 持久记录 X/Bilibili 投稿 ID、YouTube 视频 ID 与已成功接收的 QQ 群；保留 90 天并限制 100,000 条；写入异常时用有界进程内记录兜底，数据库读写在线程池执行 | 低 |
| `plugins/message_trace.py` | 投递结果追踪与持久化；异步写入在线程完成后再传播取消 | 低 |
| `plugins/failure_notification.py` | 管理员失败通知；在线程池读取开关/收件人快照，按收件人和失败项冷却去重并串行处理同 key 并发回调，最多保留 5000 条成功通知记录 | 低 |
| `plugins/x_rss.py` | X RSS 轮询、来源游标、持久化积压和投递；投递按推文 ID 与 QQ 群执行跨来源判重，独立后台任务按 `x_protection` 速率排空队列；应用启动时创建轮询及投递任务；来源、路由、筛选、翻译和保护配置读取在线程池执行；关闭时回收轮询、投递和请求任务后关闭客户端 | 中 |
| `plugins/x_rate_limit.py` | X 限速配置归一化、积压裁剪和成功投递时间窗计算；纯逻辑，不读写文件 | 低 |
| `plugins/bilibili.py` | Bilibili RSS 轮询、来源筛选、限速队列、游标和投递；投递按投稿 ID 与 QQ 群执行跨来源判重；应用启动时创建轮询任务并每 5 秒检查 QQ 连接；异步流程的间隔、状态/来源/路由快照、发送路由、内容筛选/翻译/保护配置及保护队列读取在线程池执行；保护队列保存独立快照并在取消时等待落盘后释放投递锁；关闭时回收轮询与单条手动抓取请求后关闭客户端 | 中 |
| `plugins/youtube.py` | YouTube Data API 主读取、频道 RSS 备用、独立代理与限流退避、标题/封面/链接投递、限速队列和游标；频道 ID/上传列表缓存于 `data/youtube.json`；投递按视频 ID 与 QQ 群执行跨来源判重 | 中 |
| `plugins/youtube_parser.py` | YouTube 频道值/URL 归一化、`@handle` 频道页解析、Data API 上传列表与 Atom Feed 统一解析、稳定游标生成；跳过缺 ID/标题/发布时间的条目 | 中 |
| `plugins/rss_polling.py` | X/Bilibili/YouTube 共用的 RSS 轮询循环、每 5 秒连接状态检查和线程池间隔读取；各来源模块管理任务引用、启动与关闭状态 | 低 |
| `plugins/translation.py` | 统一翻译路由、后备服务和最近成功服务状态；同一消息与路由身份的并发请求合并为一个在途翻译 | 中 |
| `plugins/ai_client.py` | OpenAI 兼容 AI 请求、模型可用性检查和自动轮换；关闭时回收请求后关闭共享客户端 | 中 |
| `plugins/tencent_tmt.py` | 腾讯 TMT 请求适配和错误转换；关闭时回收请求后关闭共享客户端 | 低 |
| `plugins/scheduled_message.py` | 按消息组目标和每条消息的日历计划进行 QQ 定时消息投递；支持指定 QQ 群、动态 QQ→QQ 转发组、全部已启用群及标题、正文/本地媒体附件；计划及发送前的群配置在线程池读取 | 中 |
| `plugins/scheduled_message_media.py` | 定时消息 PNG/JPEG/GIF/WebP data URL 与单图/总量大小校验 | 低 |
| `panel/scheduled_message_media_api.py` | 定时消息媒体上传/读取，以及复用共享消息卡渲染器生成只读预览；预览使用 QQ 适配器文本段，不依赖 NoneBot driver 初始化；图片化转发关闭时拒绝生成预览 | 低 |
| `plugins/x_rss_parser.py` | RSS 条目解析；只接受 RSS 根节点，避免把格式正确的 HTML 错误页缓存为空 feed | 中 |
| `plugins/bilibili_parser.py` | Bilibili RSS 条目解析与稳定游标生成；拒绝非 RSS 文档根节点；手动转发链接识别（视频/opus）与专栏、动态详情归一为统一 post 结构 | 中 |
| `plugins/bilibili_rate_limit.py` | Bilibili 与 YouTube 投递保护共用的限速配置归一化（非有限/溢出整数回退默认值）、积压裁剪和时间窗计算 | 低 |
| `plugins/media.py` | 文本美化（Markdown → 纯文本）+ Emoji 提取 + 并发受限、批次内按 URL 去重的媒体下载；Discord、X/Twitter、YouTube 媒体分别使用对应专属代理或旧式回退值；关闭时回收在途下载后关闭共享 HTTP 客户端 | 低 |
| `plugins/dedup.py` | 去重纯函数：该不该发、发给谁、成功后怎么记 | 低 |
| `plugins/filter.py` | 消息筛选纯函数；各链路支持的消息类型集合（`DISCORD/X/BILIBILI/YOUTUBE_MESSAGE_TYPES`、`MANUAL_RELAY_FILTER_TYPES`、`MESSAGE_TYPE_LABELS`）按链路归一化启用类型 | 低 |
| `plugins/history.py` | discord_last.json 读写（带 mtime 缓存；异步读写在线程池执行并串行；读取或写入被取消时均等待已启动的磁盘操作结束后才释放游标锁） | 低 |
| `plugins/backfill.py` | 启动后自动补发离线缺失消息；每轮在工作线程读取开关、额度、频道和目标群配置快照 | 中 |
| `plugins/backfill_api.py` | 补发 HTTP 接口（面板调用）+ 频道权限审计；待补发状态区分运行中扫描与等待重试的未完成扫描；补发路由快照、频道名配置和审计 JSON 在线程池读取，刷新超时会终止并回收诊断子进程 | 中 |
| `plugins/identities.py` | OpenID 身份资料库（昵称/群名/备注） | 低 |
| `plugins/stats.py` | 转发统计；异步首次读取和计数落盘在线程池执行，取消时等待已启动的读写完成再释放计数锁，防止阻塞事件循环或新旧计数快照倒序落盘 | 低 |
| `plugins/json_io.py` | JSON 原子读写与跨进程锁；提供线程池 I/O 完成等待器，调用重复取消也会等底层操作完成后再传播取消，即使后台操作失败也保留调用方取消；读改写遇到已存在的损坏文件会中止，不以默认值覆盖 | 低 |
| `plugins/health_api.py` | Bot 健康状态接口（整体连接状态、逐 QQ Bot 连接列表、QQ/Discord 网关连接中标记、翻译运行状态）；认证令牌与消息追踪 JSON 在线程池读取 | 低 |
| `panel/管理面板.pyw` | 桌面进程内的 FastAPI 路由、配置读写、进程管理和看门狗；settings 完整保存事务在线程池执行，避免磁盘读写阻塞面板事件循环；不启动 HTTP 监听 | 高 |
| `panel/backup_restore.py` | 面板设置备份、归档校验、流式回退快照和多文件失败回滚；运行状态恢复要求机器人停止 | 中 |
| `panel/process_manager.py` | 机器人进程生命周期、原子 PID/创建时间记录、Windows 进程复用校验、权限未知状态收口及有界停止退出确认 | 中 |
| `panel/web/app.js` | 面板模块装配、共享状态、事件分发与刷新协调 | 高 |

---

## 10. 常见需求应该去哪里改

| 需求 | 去哪改 |
|------|--------|
| **修改 QQ 群接收权限** | `panel/管理面板.pyw`（API + 页面数据）+ `panel/web/app.js`（UI） |
| **修改 Discord 频道列表** | 同上；频道权限扫描逻辑在 `scripts/diagnose_channels.py` |
| **修改转发逻辑**（消息格式、渲染、过滤规则） | `plugins/relay.py`（实时）+ `plugins/fetch.py`（渲染）+ `plugins/sender.py`（发送） |
| **修改补发逻辑** | `plugins/backfill.py`（自动补发）+ `plugins/backfill_api.py`（手动触发接口） |
| **修改失败重试逻辑** | `plugins/retry.py`（队列/恢复/退避）+ `plugins/sender.py`（发送返回值） |
| **修改 X RSS 转发** | `plugins/x_rss.py`（轮询/队列/投递）+ `plugins/x_rss_parser.py`（解析）+ `plugins/x_rate_limit.py`（保护策略） |
| **修改 Bilibili RSS 转发** | `plugins/bilibili.py`（多投稿类型轮询/投递/限速队列）+ `plugins/bilibili_parser.py`（解析）+ `plugins/bilibili_rate_limit.py`（保护策略）+ `plugins/filter.py`（关键词/投稿类型筛选） |
| **修改 YouTube RSS 转发** | `plugins/youtube.py`（频道轮询/投递/限速队列）+ `plugins/youtube_parser.py`（频道解析/Feed 解析）+ `plugins/bilibili_rate_limit.py`（保护策略复用）+ `plugins/filter.py`（关键词/消息类型筛选） |
| **修改自动翻译或 AI 模型轮换** | `plugins/translation.py`（服务路由）+ `plugins/ai_client.py`（AI 请求/轮换）+ `plugins/tencent_tmt.py`（TMT） |
| **修改 OpenID 自动发现** | `plugins/command.py`（`save_group_openid` / `save_user_openid`） |
| **修改注册/审核机制** | `plugins/registration.py`（指令 + 存储）+ `panel/管理面板.pyw`（`/api/registrations*`）+ `panel/web/registration-review.js`（审核弹窗） |
| **修改身份资料库** | `plugins/identities.py` |
| **修改面板 UI** | `panel/web/index.html` + `panel/web/app.js` + `panel/web/style.css` |
| **修改面板 API** | `panel/管理面板.pyw`（FastAPI 路由） |
| **修改 QQ 私聊命令** | `plugins/manage.py`（管理命令）+ `plugins/command.py`（relay 命令） |
| **修改消息文本格式**（Markdown 清理、Emoji 处理） | `plugins/media.py`（`cleanup_markdown` / `parse_discord_emoji` 等） |
| **修改去重规则** | `plugins/dedup.py`（纯函数） |
| **修改频道筛选规则**（按用户名/关键词过滤） | `plugins/filter.py`（纯函数）+ `plugins/config.py`（`get_channel_filter`） |
| **修改发送重试/限流策略** | `plugins/sender.py`（`RETRY_DELAY` / `MAX_SEND_ATTEMPTS` / `RATE_LIMIT_BACKOFFS`） |
| **修改日志级别/轮转** | `bot.py`（`_setup_log_sink`）；运行时级别由面板写入 `data/runtime_log_level.json` |
| **添加新的 settings.json 字段** | `plugins/config.py`（`_default_settings` + getter 函数）+ `panel/管理面板.pyw`（`get_default_settings` + 读取/保存逻辑） |

---

## 11. 高风险区域（不要随便改）

### 11.1 `plugins/dedup.py` — 去重核心

**为什么危险：** 纯函数逻辑，但直接决定"消息会不会重复发送"。改错任何一个比较条件（`int(message_id) > int(last_id)`），会导致消息重复或丢失。`relay.py` 和 `backfill.py` 都依赖它，改动影响面覆盖全部转发路径。

### 11.2 `plugins/config.py` — 配置缓存

**为什么危险：** 带 mtime/size 的内存缓存是 bot 进程的性能关键路径（每条消息都调）。改缓存逻辑可能导致：读到旧配置（用户改了面板但不生效）、频繁读盘（性能下降）、或读到损坏数据（转发异常）。当前 `_ensure_settings_file` 仅在文件完全不存在时初始化默认值；损坏/结构无效时内存降级、不覆盖原文件——若改回「无效即用默认值覆盖写盘」则会清空用户配置。

### 11.3 `plugins/sender.py` — 发送 + 重试

**为什么危险：** 429 限流退避、分片发送、媒体降级三条路径交织。改错重试逻辑可能导致：限流时雪崩式重试（被封号）、长消息截断丢失内容、或媒体全部降级为链接（体验变差）。返回的 `ok_map` 直接影响去重记录，改错会导致重复发送。

### 11.4 `panel/管理面板.pyw` — settings.json 写入

**为什么危险：** 面板是 settings.json 的唯一正常写入方。`save_settings` 的原子替换（唯一 tmp + `os.replace`，见 `plugins/json_io.py`）保证配置不会写坏，保存前还会把上一版轮转备份为 `settings.json.bak`，误写/损坏可从 `.bak` 恢复。如果改成非原子写入，面板崩溃时可能写坏配置文件，导致 bot 启动后读不到配置。`migrate_forwarding_groups`（main() 启动时执行）里的迁移逻辑（旧 `is_test` / `test_group_openid` → 「测试组」成员）是幂等的，重复执行无害但不能删（否则旧配置用户升级后会丢失测试隔离配置）。
原子写入即使在 JSON 序列化或文件替换失败时，也会尝试清理唯一临时文件；失败时目标文件仍保留原内容。
`file_revision()` 只把文件确实不存在（包括检查期间被删除）记为 `missing`；权限或其他读取错误会继续抛出，避免乐观版本检查把不可读的现存文件当作首次创建并替换。
`/api/settings/save` 异步路由在工作线程中完成版本读取、结构校验、备份与原子写入；保留版本冲突检查，避免慢磁盘阻塞面板事件循环。
`/api/settings/scheduled-message` 在线程池完成字段合并、旧版 timer 字段同步、校验及 revision 保护保存；面板编辑器使用该接口并只刷新定时消息区域，返回本次写入的 revision，避免全量设置保存后的额外读取和整页重绘。只提交的定时消息字段与其他 settings 字段保持隔离。
`/api/settings/sync` 在线程池读取当前配置与自动发现数据、只合并请求选择且仍待授权的群/用户，并完成 revision 保护保存和响应快照读取；同步发现对象不会自动启用或授权。
该接口零字节空请求仍按默认同步全部发现对象；空白文本、非对象/无效 JSON、未知 kind 或非字符串列表 openids 均返回 400，且在读取配置前拒绝。
`/api/registrations/review` 的审核文件读写、自动发现补录及 settings 更新也整体在线程池执行；通过后仍按默认禁用条目进入现有同步名单，settings 与注册文件各自的 revision 冲突检查保持有效。

自动发现数据缺失时按空记录处理；已有发现文件若读取失败、JSON/列表结构无效，或群 `group_bot_ids` 归属映射损坏，则同步预览、同步或相关注册审核返回明确错误，不会把它伪装成空名单，也不会覆盖损坏文件。旧版群文件缺少 `group_bot_ids` 字段时仍按空映射兼容。
`/api/translation/ai-test-record` 仅持久化经过字段白名单清理的检测结果，settings 读取、配置校验与 revision 保护保存在线程池执行；检测记录不保存密钥或编辑中的配置内容。
`/api/translation/env` 在工作线程写入腾讯 TMT 密钥并读取脱敏配置状态；接口只返回是否已配置，不回传 SecretId/SecretKey。
`/api/translation/ai-env` 同样在线程池更新 `.env.prod` 并读取变量状态；环境变量名经白名单格式校验，API 密钥不进入响应。
`/api/bot/qq-config` 在线程池读取既有 Bot 配置与群绑定并原子更新 `.env.prod`；修改列表时保留已有空白 Secret 与 sandbox 配置，仍绑定群的 Bot 不可移除，AppSecret 不回传。
`/api/bot/discord-config` 在线程池读取与原子更新 Discord Token；只改首个 Bot 的 token 字段，保留 intents 等字段，空 Token 保持原值，响应不含 Token。
`/api/backup/restore` 异步接收并限制上传至 5 MiB，归档校验、恢复前快照、多文件替换及失败回滚在线程池执行；恢复运行状态时仍持有机器人控制锁并要求机器人停止。
备份清单严格要求 `version` 为整数 1（布尔值不算整数版本）且 `include_runtime_state` 为布尔值；归档只接受固定文件白名单，JSON 状态按 JSON 校验，RSS 跨来源去重数据库按 SQLite 完整性校验。包含运行状态时通过 SQLite 在线备份接口生成一致快照；恢复时原子替换数据库文件。
`/api/autostart/set` 要求 `enabled` 为 JSON 布尔值，在线程池创建/删除当前用户 Run 注册项并回读状态；正式版值名为 `WRelay`，命令指向在 PE 文件描述与图标资源中带有 WRelay 名称及图标的 `WRelay.exe --autostart`，用于任务管理器显示名称与图标。每次正式版安装或升级都会重写已启用的 Run 项，刷新为当前安装目录下的可执行文件，避免更新后保留旧路径或旧图标引用；未启用时不会因此打开自启。源码版仍通过 `pythonw.exe` 调用 `panel/autostart.pyw`。升级时同时识别并迁移旧版 VBS 或快捷方式启动项，写入注册项后清理旧文件；卸载时删除对应 Run 值及旧启动文件。设置页开关与机器人启动流程保持不变。
注册审核、开机自启及日志级别写接口要求对象 JSON；数组或 `null` 在任何审核、文件更新副作用前返回 400。
注册申请 JSON 缺失时视为空列表；若文件存在但无法读取或其顶层/用户/群结构无效，列表与审核接口返回错误，不伪装为空申请或“不存在”，原文件保留供修复。
注册审核列表在单次读取的文件快照上同时生成用户和群申请，避免一次响应混用两个写入时点。

### 11.5 `plugins/backfill.py` — 补发与去重的交叉

**为什么危险：** 补发和实时转发共用 `discord_last.json`，且补发是异步后台任务。如果改补发的去重逻辑（比如不逐条重读记录），可能与实时转发竞争，导致同一条消息被发两次。`_backfill_running` 互斥锁保证不会并发补发，去掉会导致刷屏。

---

## 12. 已完成的模块化

### `plugins/dedup.py` — 去重逻辑抽离

- 原本去重判断散落在 `relay.py` 和 `backfill.py` 中，现已抽为纯函数模块。
- 不碰 I/O、不碰 fetch、不碰 send，只回答"该不该发 / 发给谁 / 成功后怎么记"。
- 所有持久化由调用方通过 `history.py` 完成。
- 好处：可以独立测试去重逻辑，新增转发路径时复用同一套去重。

### `panel/web/` — 面板前端独立

- 面板前端从 `管理面板.pyw` 中分离为独立的 `index.html` + `app.js` + `style.css` + `desktop.js`。
- `message-trace.js` 独立维护追踪窗口和最近消息卡片，通过注入的读取接口获取配置、当前页面及账号工作区；请求返回时校验工作区，避免账号切换后显示旧结果。入口 `app.js` 继续负责轮询和窗口事件绑定。
- `network-proxy.js` 管理代理窗口入口、读取、检测、系统代理填入、保存和重启流程；网络请求、提示与状态刷新由 `app.js` 注入，窗口会话与各行检测状态保存在模块内。
- `app-update.js` 独立管理更新检查、下载、安装进度及测试预览状态，请求由主页面注入；主页面保留启动和定时检查入口。
- `maintenance-banner.js` 管理维护提醒的拖动、窗口边界约束及浏览器本地位置恢复；提醒内容、显示时机与维护操作仍由主页面管理。
- `diagnostic.js` 管理连接诊断窗口及按钮，通过注入接口读取和更新主页面状态；请求返回时校验账号工作区，丢弃过期结果。
- `scheduled-preview.js` 管理定时消息附件与卡片预览、缓存和 URL 生命周期，通过接口读取草稿、配置和认证信息。
- `scheduled-model.js` 管理消息默认值、旧配置转换、消息组归一化、附件合并、目标定位和容量计算；配置与工作区状态通过接口读取。
- `scheduled-save.js` 管理定时消息组保存、修订冲突重载和账号切换保护；草稿及页面状态通过接口访问。
- `ai-diagnostics.js` 负责 AI 检测参数、结果记录和诊断文案；凭据草稿与列表更新通过接口提供。
- `robot-status-view.js` 渲染机器人进程、连接、统计和日志状态，并持有状态卡动画、失败预览和所选账号动画状态；轮询和账号数据由主页面提供。
- `chain-detail.js` 管理链路详情窗口的卡片搬移、原位还原和焦点，状态刷新由主页面注入。
- `overview-counts.js` 根据当前账号接收群和启用的转发组计算总览来源统计，供状态显示复用。
- `registration-review.js` 管理群和用户注册审核窗口、识别码筛选及审批流程；主页面注入请求、配置更新和提示接口。
- `forward-protection.js` 管理 X、Bilibili 和 YouTube 转发保护窗口及入口，保存时校验工作区版本，通过注入接口访问配置和确认回调。
- `forward-groups.js` 初始化各链路转发组上下文，并管理共享的转发组选择、成员和接收群启用状态；移出确认通过工作区版本检查避免作用于已切换账号。
- `forward-tabs.js` 管理转发组标签、创建和重命名状态，账号切换时清理编辑状态。
- `backup.js` 管理备份窗口、按钮分发、自动备份列表、导出及恢复；通过注入接口访问认证、维护状态和配置刷新。恢复后备份模块通过接口重新读取当前账号配置，读取期间切换账号时不覆盖新工作区。
- `credential-controls.js` 管理凭据列表的展示、增删及密钥显示切换；各服务仍负责凭据读取与保存。
- `configuration-actions.js` 分发 QQ、Discord、YouTube 和翻译配置入口、保存及翻译选项变更，具体配置行为由对应模块提供。
- `youtube-credentials.js` 管理 YouTube API Key 草稿、配置版本、保存与重启提示；认证请求和状态更新通过接口注入。
- `discord-credentials.js` 管理 Discord Token 草稿、配置版本及保存重启流程，复用公共凭据控件。
- `qq-credentials.js` 管理 QQ Bot 凭据编辑、校验、保存及重启流程，通过接口更新主页面账号状态。
- `clipboard-controls.js` 提供 ID 单元格、长值观察与格式化、剪贴板复制、转发列表右键事件与旧环境回退，供转发列表、日志及配置向导使用。
- `forwarding-change.js` 协调来源、转发组和定时目标的变更事件；`table-row-actions.js` 分发来源及 QQ 资料行操作。
- `forward-groups.js` 管理转发组成员及来源批量启停；`forward-tabs.js` 管理转发组标签点击分发、新增、重命名和删除。
- `forward-order.js` 负责表格拖拽后的成员重排，账号外的群保持原位置；`drag-sort.js` 管理表格行和转发组标签的拖拽事件，保存接口由主页面注入。
- `chain-status-poller.js` 管理 YouTube 和 Steam 状态请求的合并、强制刷新及账号切换后的旧响应丢弃；`watched-status-view.js` 负责两条链路的状态卡和总览展示。
- `rss-status-view.js` 管理 X 和 Bilibili 的状态卡展示及轻量刷新，并丢弃账号切换或同链路乱序返回的旧响应。
- `user-errors.js` 转换用户可见的错误提示；运行日志继续保留原始错误。
- `source-addresses.js` 提供 X、Bilibili 和 YouTube 的来源标识、主页地址转换及轮询设置规范化。
- `x-page.js` 渲染 X 来源、接收群和白名单表格，转发组状态及通用控件通过接口注入。
- `source-pages.js` 渲染 Bilibili 和 YouTube 来源、接收群与配置输入，复用注入的转发组及通用控件。
- `qq-page.js` 渲染 QQ 手动转发的接收群，转发组和账号归属由主页面接口提供。
- `qq-workspace-view.js` 管理当前账号回退、旧群归属判断和选择器显示；`qq-workspace-switch.js` 管理切换事务和回滚，`qq-workspace-presentation.js` 处理界面、事件绑定及状态刷新。
- `identity-data.js` 获取身份和 Discord 频道辅助数据，丢弃账号切换前的响应并通知主页面更新展示。
- `qq-details.js` 负责 QQ 用户与群资料编辑、数字校验和工作区切换保护。
- `qq-shortcuts.js` 管理手动链接解析和失败通知快捷开关。
- `image-card-settings.js` 管理图片卡片配置展示、窗口和保存。
- `runtime-log.js` 管理日志自动跟随、窗口、复制和清空操作；`bot-controls.js` 管理启停、开机自启、日志级别和面板重启操作。
- `panel-api.js` 管理面板令牌与账号范围内的 JSON 请求。
- `filter-model.js` 负责筛选类型兼容、草稿初始化以及频道和来源筛选生效判断。
- `filter-editor.js` 管理筛选草稿、弹窗初始化、输入与保存入口的事件绑定和类型选项交互。
- `filter-controller.js` 管理筛选目标、链路标签分发和工作区版本。
- `filter-save.js` 将筛选草稿写入来源或授权用户配置，并在保存失败时回滚当前工作区中的来源或手动转发筛选。
- `ai-priority-view.js` 展示 AI 模型状态，处理配置选择和拖动排序；配置草稿由 AI 配置编辑模块持有。
- `ai-testing.js` 负责检测按钮分发、单个及批量接口检测，并在配置匹配时保存检测记录；账号或草稿变化时丢弃过期结果。
- `ai-profile-editor.js` 管理 AI 配置草稿、按钮分发及增删；删除确认校验工作区、草稿和选中项。
- `translation-config.js` 协调翻译配置窗口、密钥保存和机器人重启，账号或草稿变化时中止后续步骤。
- `translation-controls.js` 管理翻译开关的展示与操作、提供方选择和旧配置同步。
- `scheduled-targets.js` 管理定时消息的目标选择、工作区过滤和目标摘要；选择结果按工作区和草稿校验。
- `scheduled-groups.js` 管理消息组标签、重命名和接收群选择；确认时校验工作区。
- `scheduled-list.js` 处理消息列表启停、预览、编辑、删除和目标移除。
- `scheduled-attachment-editor.js` 负责附件校验、上传及编辑目标变化保护。
- `scheduled-form.js` 负责定时消息表单生成、字段显示及草稿读取。
- `scheduled-editor.js` 负责消息编辑、校验、保存和失败回滚。
- `scheduled-workspace-view.js` 渲染消息组、消息列表和目标列表。
- `source-content-editor.js` 管理来源查找、地址编辑校验及转发组成员引用更新。
- `relay-sources-modal.js` 管理 Discord、X、Bilibili、YouTube 和 Steam 已注册来源窗口、跨标签昵称草稿及保存，并校验工作区。
- `registered-item-picker.js` 管理转发组成员入口分发、授权用户的已注册项选择及删除确认，并校验工作区。
- `source-registration.js` 管理来源注册入口、Discord 可读频道登记及 RSS 来源注册，并校验工作区。
- `discord-tables.js` 渲染当前 Discord 转发组的频道和接收群以及共享白名单，主页面负责协调配置刷新。
- `confirm-dialog.js` 提供提示、确认和多选窗口，持有确认回调并通过接口供 Steam 等功能设置；`keyboard-controls.js` 管理键盘交互及确认／关闭按钮分发，共用主页面的弹窗关闭映射。
- `settings-save.js` 管理配置保存、修订冲突提示、图片卡片设置回滚及各页面配置重绘顺序；配置状态与各视图接口由主页面注入。
- `appearance.js` 恢复、应用并处理浏览器本地的主题和界面动画偏好事件，不修改机器人配置。
- `i18n.js` 在桌面设置页提供简体中文、繁体中文和英文选择；网页界面偏好保存在浏览器 `localStorage` 的 `wrelay_ui_language`，原生托盘、浮窗与关闭确认偏好同步保存在 `data/desktop_preferences.json`，不写入机器人配置。界面语言覆盖桌面各页面、动态状态、弹窗（含动态表单字段标题）、提示、可访问标签和原生托盘控件；程序文案随语言切换，输入框中的用户填写内容、账号/群组/来源名称、消息正文及动态错误原文不作改写。繁体字符映射由 `scripts/generate_ui_traditional_map.ps1` 从桌面前端文案生成。
- `ui-components.js` / `ui-components.css` 是公共展示层：复用既有节点、ID 和事件，统一外链按钮与网页 Modal 的 Header / Body / Footer；导航、表单、状态行和提示样式共用当前主题变量。小/中/大窗口宽度为 520/640/880px，Bilibili 来源注册窗口宽 560px；来源「内容筛选」复用 X 的 `#filterModal`，并容纳来源翻译选项；消息类型、投稿类型和 Steam 事件选项统一使用勾选框胶囊。窗口最高 85vh，仅 Body 滚动。普通配置支持遮罩关闭，确认与恢复窗口保留明确关闭操作；不调用 API 或改变配置结构。二级窗口统一规则也落在这一层：规格表的 `grid: true` 让 `modalShell()` 给正文加 `.modal-grid`（单列网格、行左右缘与正文内边距对齐），配套 `.modal-split`（等宽两列）、`.modal-span-all`（跨整行）与 `.modal-actions` / `.modal-actions-start`（正文内按钮行的左右分区）；`.modal-footer` 用首/末按钮的 `margin-*-auto` 实现「次要入口贴左下、主要动作贴右下」，其中 Discord Bot / QQ Bot 配置窗口的左侧入口是平台外链（Discord 开发者门户 / QQ 机器人平台），不再提供「取消」按钮，关闭走标题栏 ×、Esc 与遮罩；`.pill-switch` 提供「启用补发」同款胶囊开关（文字在左、`.settings-switch-track` 轨道在右，轨道 32×18；按钮外围无描边或常态底色，悬停铺浅色圆角底，键盘焦点框落在轨道上），由 `app.js` 的 `pillSwitchMarkup()` 统一生成标签与轨道；设置页没有文字标签的独立开关复用同一视觉，按钮框为 0、背景透明，只保留 32×18 轨道。转发组五个功能页的底部操作栏只保留「＋ 新增 / 注册 / 注册审核」等主操作，原 Discord/X/Bilibili/YouTube 外链入口已移除。
- `steam-page.js` 的 `editSourceFilter()` 按来源类型呈现分层选项：游戏为「公告与新闻」和「折扣」，开发商/发行商为「折扣」和「发行动态」。子项始终显示、缩进并使用较小的勾选样式，父项全选或清空对应子项，细项变化反映全选/半选/未选。DLC/捆绑包单独显示；“保留原文”仅在翻译启用时显示，隐藏时不覆盖已有值。保存沿用现有 `events`、DLC/捆绑包和翻译字段；图片化设置中的启用与浅色模式横向排列，窄屏可换行。
- `desktop_app.pyw` 在主线程创建 WebView2 窗口并加载 `panel/web/index.html`，不向 `file://` 地址追加查询参数，以免 WebView2 将参数误当成本地文件名。`local-api.js` 通过 PyWebView 桥将管理请求交给桌面进程内的 FastAPI 路由执行；桥接 8 秒内未就绪时显示失败，不启动 Uvicorn 或监听 `18090`。机器人自身的 `18082` 接口保持不变。
- `panel/local_bridge.py` 提供进程内路由调用和带令牌验证的 Windows 本机管道；QQ 私聊管理命令通过该管道请求桌面进程，普通操作等待响应最多 12 秒，补发操作最多 35 秒。桌面入口通过原生桥向本地页面提供该窗口启动时生成的随机凭证，不放入文件 URL；`file://` 协议用于识别桌面环境，首次进入运行总览。
- `/api/app/info` 从 `pyproject.toml` 读取当前应用版本；`/api/app/update-check` 只读查询 GitHub 最新稳定发行版并返回发布页。GitHub REST API 返回 403/429 限流时，改从 `releases/latest` 的重定向读取版本号，避免把限流误报成无更新。
- `/api/app/update-check` 查询最新稳定发行版及是否带 Windows 安装包；桌面端启动后立即查询，之后每 6 小时轮询。用户发现较新且可下载的版本后点击“下载更新”，`/api/app/update-download` 重新查询发行版、优先选择正式 `*Setup*.exe`（Test 包次之），并在后台下载到 `data/updates/`。原始下载地址和最终重定向地址都必须使用 HTTPS 且主机属于 `github.com` / `objects.githubusercontent.com` / `release-assets.githubusercontent.com`；下载体积上限为 400 MiB，完成后校验 PE 头（`MZ`），只保留最新的未安装缓存包；新版本确认安装后，下次版本检查会清理已安装版本的缓存包。进度通过 `/api/app/update-progress` 返回；下载就绪后设置页显示“安装更新”，用户点击时 `/api/app/update-install` 仅启动已校验的缓存安装程序，由安装向导完成替换。自动检查不会启动安装程序，不静默替换运行中的程序，也不自动确认安装向导。下载状态保存在进程内存，页面刷新后可恢复；管理程序重启后会重新查询，用户点击“下载更新”时复用校验通过的缓存包。
- 第二次启动桌面入口会唤回已有窗口；若单实例锁仍被持有但窗口已不存在，会等待窗口初始化后通过本机管理管道请求桌面进程重启，不停止机器人。关闭行为在设置中选择托盘/退出/每次询问，默认托盘。偏好单独保存在 `data/desktop_preferences.json` 并通过桌面 JS 桥立即生效；普通退出保留机器人，确认后的停止并退出复用既有停止 API，停止失败则不退出。
- 桌面窗口保留 PyWebView 可缩放窗口样式和 960×640 最小尺寸；`windows_titlebar.py` 使用现有 .NET 运行时在内存中编译 `windows_titlebar.cs`，绘制 38px（按 DPI 缩放）的 Windows 标题栏。原生命中测试将拖动、边缘缩放和系统菜单交给 Windows，最大化区域返回 HTMAXBUTTON 供系统 Snap 使用；按钮通过 WM_SYSCOMMAND 操作，关闭统一进入桌面关闭偏好处理。最大化图标直接读取 IsZoomed。JS 桥负责主题同步及关闭偏好读写，不承接拖动/resize。模块加载失败时记录桌面日志并保留系统标题栏。
- 窗口位置、尺寸与最大化状态保存到 `data/desktop_window.json`。启动时以 PyWebView 的逻辑像素坐标核对可用显示器，旧位置不可见时将窗口放到当前可用屏幕。
- 原生窗口从最大化或最小化还原时，标题栏模块在同步窗口位置消息期间保留 Windows 已选定的外部尺寸，阻止 WinForms 将已移除的标准边框高度再次叠加；不覆盖位置，也不约束后续普通缩放。相关回归检查位于 `scripts/test_desktop_titlebar.py`。
- `panel/web/discord-page.js` 为五个转发功能页共用的展示适配层（沿用 Discord 模板文件名），通过页面配置管理共用控件的位置还原、状态栏连接/统计分组及开关可访问状态；不调用 API 或修改 settings。桌面功能页顺序为机器人状态栏、转发组及其余功能卡片；Discord 离线补发与 X/Bilibili/YouTube RSS 卡片在桌面页面中隐藏，由状态栏最右侧图标入口打开统一二级窗口，关闭后按原位还原；普通网页端仍显示这些卡片。五页其余卡片采用统一间距，CSS 在 `desktop-host` 下复用同一套功能页规则，总览及设置不采用该布局。表格渲染、复制、排序和保存由相应前端模块处理，`app.js` 负责装配与协调。机器人进程控制主入口在总览，Windows 原生托盘提供快捷操作；全局配置与维护按钮直接归属设置页，使用原 ID 与事件处理，不再由功能页的运行工具容器搬运。Discord/QQ/翻译配置入口均唯一，设置页提供失败通知开关、重启管理程序和问题反馈按钮。QQ 用户白名单不再有设置页入口：其表格（`#userList`/`#userBody`）与「＋ 新增」「注册审核」按钮直接位于「QQ → QQ」页独立的白名单卡片中，与转发组卡片左右并排（`#qqFgBody` 在 `desktop-host` 下为两列网格，1280px 及以下单栏），沿用原元素 ID、事件绑定与拖动排序；`#btnManageQQWhitelist` 与 `#qqWhitelistModal` 的旧弹窗内容已移除，`openQQWhitelistModal()` 仅保留为切到 QQ 页的兼容入口。设置页宽屏为双栏、窄屏为单栏；桌面端启动后立即查询 GitHub 稳定版，此后每 6 小时轮询，不读取旧的关闭偏好。设置页“应用”卡片与“外观与窗口”卡片等高，居中显示标志和 WRelay 版本，指针经过 Logo 时显示随位置移动的局部提亮，点击版本行打开应用选项；二级窗口提供更新状态、安装更新、问题反馈、作者主页和打开 Windows 已安装应用设置的卸载入口。发现较新且有 Windows 安装包的版本后由用户点击“下载更新”才下载并校验，进度通过 `/api/app/update-progress` 显示；下载完成后提供“安装更新”按钮，由用户启动安装向导。页面刷新可接续下载/安装进度，管理程序重启后会重新检查，用户点击“下载更新”时复用已校验缓存包。配置向导位于“机器人与服务”卡片底部。界面动画偏好通过 `localStorage` 的 `wrelay_status_sheen` 保存，由前端状态渲染和 CSS 控制各状态对应的动效，不调用后端 API；渐变扫光统一使用与窗口底色一致的约 219° 蓝色色相，保留原有饱和度与明度；状态动效按状态灯映射：绿色正常态显示蓝色扫光，黄色警告态显示黄色呼吸，红色错误态显示红色呼吸，中性/停止态静止；总览链路、状态卡和“界面动画”设置行按各自状态显示，暂停的转发组与消息组标签保持静止，统一开关和系统减少动态效果设置控制全部动效。转发组正常态扫光中心降低并向两侧扩散，独立按 6 秒循环；其他扫光按 8 秒循环。全局运行日志从设置的“启动与维护”打开 `runtimeLogModal`，保留原日志节点 ID 与请求处理，消息追踪/清空确认位于日志窗口上层；功能页不再创建日志卡片。根滚动容器为 HTML，使用 scrollbar-gutter: stable，不支持时回退 overflow-y: scroll。
- 设置页应用卡片居中显示标志和 WRelay 版本，指针经过 SVG 标志时显示受标志轮廓约束的柔和散射提亮；版本行 `#btnApplicationMore` 打开标题显示 WRelay 与当前版本的 `#applicationModal`，其中操作行等高排列。桌面桥接 `open_installed_apps` 打开系统卸载设置，网页模式提示用户自行打开。
- 链路状态入口悬停只显示链路名称和当前状态；错误详情由状态徽标给出，计数与轮询时间留在状态窗口。错误摘要不追加重复的来源、发现、发送或积压计数，也不为摘要正文重复设置悬停提示。开关提示只显示名称与状态；各链路及定时消息表格行尾按钮的提示和无障碍名称统一为“筛选”“编辑”“删除”。
- 桌面自定义标题栏与任务栏/托盘使用 `panel/wrelay_panel.ico`；应用内品牌标识使用 `wrelay-logo.svg`。
- 转发组、来源、接收群和白名单表格共用列宽、行高、状态复选框与操作按钮规则；表格按卡片宽度布局，不设置强制最小宽度。长值保留头尾并在中间省略，悬停或聚焦可查看完整值，点击或使用键盘可复制并获得反馈；转发组两侧分栏同步折叠。
- 桌面窗口在窄宽度下将侧栏收起为图标导航、转发列表切换单栏；更窄时隐藏次要的 QQ 账号列，保持主要 ID 和操作可见。
- 桌面页面共用颜色、间距、圆角和控件尺寸 tokens；机器人统计与控制区分行显示，转发组操作集中在标签右侧。
- 夜间标题使用 `#818DF9`；日间大标题为 `#3C478A`、卡片标题为 `#5E6CD8`。暂停组未选中时使用淡橙色，选中时保留警示橙色，暂停后的播放按钮保持灰色。
- 桌面端窗口以 `docs/DESIGN.md` 的概念图为视觉参考，原有配置字段和消息链路保持独立。
- 好处：改 UI 不需要改 Python 代码，也不需要重启面板进程。

---

## 13. 明确记录

| 条目 | 说明 |
|------|------|
| `qq_user_openids`（settings.json） | **私聊权限的唯一来源**。`enabled: true` 的用户才能使用 relay 和管理命令 |
| `qq_group_openids`（settings.json） | **转发目标群的唯一来源**。`enabled: true` 的群才会收到转发消息；新发现/审核通过的群自动记录创建该 `group_openid` 的 QQ Bot，面板按 Bot 工作区管理；空 `bot_id` 仅兼容旧配置并使用第一个已连接 Bot |
| 自动发现不自动授权 | bot 发现新群/新用户后写入 `data/qq_group_openids.json` / `data/qq_user_openids.json`，但只记录不进同步名单，也不加入 settings |
| 注册审核 | 私聊可发送 `/注册`；群注册可 @机器人发送 `/注册群`，或在 QQ 群开启「接收所有消息」后发送裸命令。申请按当前 OpenID 提交并返回识别码，无需 QQ 号/昵称/群号/群名；通过 = 按现有同步流程加入 settings（默认 `enabled: false`），仅在提供可选资料时写入条目名称/账号，空值不覆盖已有字段，`remark` 原样保留；拒绝 = 申请消失；同一 openid 同时只有一条注册记录（重新注册覆盖） |
| `qq_registrations.json` | 注册申请存储，与白名单数据独立；**不参与任何权限判断**，审核通过 ≠ 自动启用 |
| `qq_identities.json` | 纯身份资料库（昵称、群名、管理员备注），只用于面板展示，**绝不参与任何权限判断** |
| 身份资料补全 | 官方 Bot 收到群事件时按 Bot 查询群资料；私聊优先采用事件昵称，缺失时查询用户资料。查询受平台权限限制，失败保留原资料；按 Bot 分开存储，同一 OpenID 有多个 Bot 归属时面板不猜测名称 |
| 自动转发方向 | 自动链路为 Discord → QQ、X RSS → QQ、Bilibili RSS → QQ、YouTube RSS → QQ；项目不做 QQ → Discord 或双向同步；QQ → QQ 仅限授权用户手动 relay 命令 |


桌面偏好与托盘补充：`panel/desktop_controls.py` 封装原子偏好写入、关闭选择、托盘状态和操作互斥，并通过 WinForms `NotifyIcon` 与主题化自定义浮窗提供托盘入口；浮窗文字对齐使用 `System.Drawing.ContentAlignment`。`desktop_app.pyw` 在 WebView 加载完成或窗口首次显示时，将图标和浮窗初始化到 pywebview 的 WinForms UI 线程，避免原生窗口尚未创建时初始化失败，并管理窗口恢复与 JS 页面切换。托盘每 3 秒读取现有进程状态与健康缓存，更新图标提示和打开状态；进程操作调用既有认证本地 API，不新增转发 API。浮窗菜单动作在后台线程执行，托盘和弹窗控件在 UI 线程创建/更新；关闭事件先取消默认关闭再调度选择，避免事件/UI 线程互相等待。退出会隐藏托盘图标并销毁窗口，不主动终止机器人；停止并退出必须确认且验证机器人确已停止。管理程序 `--autostart --restart` 分支不再拉起已停止机器人，保留仍运行机器人的看护意图；自动拉起间隔、Discord 不可用宽限期和重启冷却均用单调时钟计算。设置中的失败通知依旧是授权 QQ 私聊提醒，并非系统 Toast。

## 14. 首次配置向导

机器人凭据列表的 `enabled` 默认兼容旧数据为启用；Bot 初始化前过滤已停用的 QQ/Discord 配置，持久配置保留原凭据。Discord 频道审计合并所有已启用 Bot 的可读频道。YouTube 多密钥存于环境配置列表，旧单密钥自动兼容，已启用密钥轮流用于 Data API 请求，仍共享请求间隔和退避；接口只返回索引、状态和并发版本，不回传密钥。个人 QQ 沿用原连接配置及启停逻辑。

- `panel/web/onboarding.js` 独立管理七步流程：用途、账号、授权用户、接收群、内容来源、确认启用、验证结果；复用 `app.js` 的认证请求、确认窗口和主页面刷新入口。
- `panel/onboarding_api.py` 在静态资源挂载前注册 `/api/onboarding` 及 progress、credentials、authorize、probe、source-check、apply、receipt 等子接口，全部沿用面板 Origin/API 令牌校验。进度、收件确认、用户授权、配置应用和账号凭据事务在线程池执行文件操作；来源检测也在线程池读取 settings 并验证有大小上限的 RSS XML，不阻塞面板事件循环。只有显式保存账号才写凭据文件，先校验两个账号输入，再合并为一次原子替换；不逐步自动重启。RSS 检测对 Bilibili HTTP 503 按 UP 主与标签／关键词来源给出针对性排查提示。
- 需要请求体的向导写/检测接口要求对象 JSON；无效 JSON 或数组、`null` 等非对象请求统一返回 400，且不会触发进度、凭据、授权、来源检测、应用或收件确认事务。
- `panel/onboarding.py` 负责白名单字段、RSS URL、来源复用、群归属和路由合并校验。Bilibili 来源在向导中直接用 UID、标签名或关键词作为名称，不提供自定义备注。apply 基于最新 settings 快照和 revision 保存；不从自动发现记录创建权限。已有来源保留筛选项，相同来源与目标集合复用现有路由，重复应用同一 flow_id 幂等。
- YouTube 和 Steam 使用现有频道与商店地址解析器检查格式，不请求远端；新来源沿用各自默认翻译和 Steam 事件设置，按归一化来源复用已有条目及筛选。五条自动链路的向导均可选择已启用的个人 QQ，按账号工作区读取和保存来源、接收群与转发组；不将无归属的旧群分配给个人 QQ。Discord 个人 QQ 分支可单独写入 Discord Token，保留原有 QQ 凭据，并在启动或重启后检查连接。
- `data/onboarding.json` 只保存非密钥草稿、flow_id、应用时间、旧投递记录标识和用户收件确认；不是运行时权限来源，也不纳入配置备份。步骤切换和“稍后配置”时保存，强制退出可能丢失当前未保存输入。存在真实账号或登记实体时不自动弹出欢迎页；从设置始终可重新进入。
- 向导状态文件缺失时按首次空状态处理；现存文件读取失败或顶层、状态字段类型无效时，读取及依赖状态的写接口返回明确错误并保留原文件。凭据保存会先校验该状态，避免状态损坏时只写入账号文件却返回失败。
- QQ 向导使用已有授权私聊流程，启用用户意味着授予现有白名单管理命令权限。群聊互转实现不在本次接入范围；不写 qq_forwarding_groups，不新增自动 QQ 同步。QQ 私聊仍可选择全局已启用群，向导选择不构成单用户权限隔离。
- `plugins/startup_config.py` 提供凭据就绪与 Discord 用途判断。bot 首次检查要求 QQ 凭据；存在已启用 Discord 频道才强制要求 Discord Token。无有效 Discord Token 且无启用频道时，仅在进程环境中以空 DISCORD_BOTS 屏蔽模板占位。已配置的真实 Discord 账号仍沿用原连接机制；面板看护在未配置 Discord 时跳过其断线重启判断。
- 结果页按来源、保存时间、旧记录排除和所选全部目标群匹配成功投递；Steam 追踪按群分别生成且使用散列标识，提示用户在消息追踪和目标群核对。配置保存、服务连接和用户手动收件确认分开表达。没有新增自动发送测试消息的接口。

相关验证：`.venv/Scripts/python.exe -X utf8 scripts/test_onboarding.py`（已加入统一回归入口）、`python scripts/test_onboarding_youtube_steam.py` 和 `python scripts/test_onboarding_personal_routes.py`。测试使用临时目录或模拟数据，覆盖用途分支、启动必填项、授权边界、凭据原子写入、配置冲突、来源检测和重复保存。

界面隔离预览：`.venv/Scripts/python.exe -X utf8 scripts/preview_onboarding.py`，访问 `http://127.0.0.1:18109/?desktop=1`；示例 AppID 为 1001，密钥可填任意示例文字。机器人与 RSS 请求均由模拟响应提供，注册申请在模拟启动后出现，数据仅写临时目录，Ctrl+C 退出。

账号修改后向导保存 `restart_needed` 标记；通过 `/api/onboarding/start` 主动启动／重启成功后才清除，并清空旧健康缓存。重新进入账号步骤仍会要求使新凭据生效，避免把旧进程连接当作新配置的检测结果。

## 15. Windows 编译安装包

`scripts/build_compiled.py` 暂存自有 Python 模块后使用 Nuitka 编译，正式版 `WRelay.iss` 与测试版 `WRelay-Test.iss` 都只收录审计后的产物。单一入口 `scripts/compiled_entry.py` 按文件名分派桌面、机器人和重启程序；频道扫描也经编译入口执行。Nuitka 显式包含 WebSockets asyncio 子包，避免 NoneBot 的动态导入缺少 WebSocket 驱动。`plugins/paths.py` 在编译模式按可执行文件定位配置和资源，并从 build-info.json 区分正式版与测试版；进程管理直接启动 WRelay.Bot.exe。

`plugins/compiled_plugins.py` 仅在编译模式桥接 NoneBot 的源文件插件加载器，保留插件上下文与加载失败回滚；业务插件清单不变，不启用自动历史补发。标题栏从预编译 DLL 加载，源码模式保留原有 C# 编译方式。编译版按安装目录生成独立的桌面管理管道；正式版使用 WRelay 窗口标题、自启项和安装标识，测试版使用独立名称。正式版安装时将已有源码版自启入口指向编译程序。Bot 在日志系统初始化前的错误写入 `data/logs/bot-startup.log`。服务端口仍与源码版相同，不能同时运行。

开发环境、回归检查与 Windows 安装包构建步骤见 [BUILDING.md](docs/BUILDING.md)。HTML/CSS/JavaScript 仍随包分发；编译不能保证无法逆向。

## 自动维护（0.1.1）

- `panel/maintenance.py` 在线程中每 30 秒检查状态；每小时通过已有 `BackupRestoreService` 创建完整白名单快照，保留最近 30 份。重新启动沿用最近有效快照时间。JSON 文件按跨进程锁读取，数据库以 SQLite 在线备份产生一致快照；多文件快照不是一次全链路投递事务，恢复旧状态仍有重复或漏发风险。
- 备份格式 v2 在清单记录每个数据文件的 SHA-256；导出前校验，写入自动备份后重新读取校验。导入兼容 v1 的结构校验，v1 不提供文件哈希。`plugins/state_validation.py` 严格检查游标、重试条目、队列版本/条目/时间戳及来源状态；SQLite 使用 integrity_check 和 delivered_items 列检查。Bilibili 队列及来源基线与 X 来源缓存、YouTube 频道状态/保护队列进入运行状态白名单。
- `/api/maintenance/status`、`backups`、`settings`、`backup`、`restore` 沿用本地令牌/Origin 检查。恢复只接收自动备份列表中的文件名，先校验再停止机器人；与自动备份共享维护锁，与进程控制共享机器人锁。恢复失败保留现有回滚保障；回滚不完整时保持机器人停止。
- X/Bilibili/YouTube 的 `source_health` 在每轮完成时按来源更新连续失败计数，成功归零；维护刷新不增加计数。三次失败、保护错误、磁盘文件校验失败及自动备份失败形成维护告警，成功后清除。`/api/maintenance/alert` 受 Bot 本地令牌保护，复用现有 QQ 告警授权与冷却，不发送原始 RSS URL、账号凭据或完整异常堆栈。
- `panel/desktop_guardian.py` 在独立无控制台进程中持有原桌面的 Windows 进程句柄及随机退出事件，不会因 PID 重用结束其他进程。认证管道 ping 连续 120 秒失败或桌面异常退出触发恢复，30 秒冷却、600 秒内最多 5 次。正常退出先设置事件；恢复使用 `--autostart --restart --recover-desktop`，结合 `data/desktop_recovery.json` 的运行意图，不主动拉起被用户停止的机器人。看护日志有 1 MiB 轮转，且源码/正式/测试目录分别隔离。
- 编译入口增加 Guardian 角色，安装包增加 WRelay.Guardian.exe。签名构建仍是默认流程；只有显式 `--unsigned` 才跳过正式签名，构建信息如实记录未签名。

维护配置检测：`BackupRestoreService.validate_settings_document` 统一旧版完整主配置与账号分文件主配置的校验，维护服务复用该入口，避免将已迁出的来源字段误判为缺失。账号配置检查所属账号与文件名，缺失文件和错误版本继续告警；嵌套的账号运行文件使用原状态文件名校验。检测失败只记录告警，不写入或修复用户配置。

QQ → QQ 页面将转发组与白名单拆为两个并排的外卡片，各含独立的深色表格区；白名单标题下保留与转发组标签等高的空位，窄窗口上下排列。原表格、操作和保存逻辑不变。

Discord → QQ 转发表情：Discord 页面状态栏开关按 QQ Bot 工作区保存，默认开启。实时转发、既有补发或失败重试中，至少一个目标群实际送达后，Discord Bot 尝试给原消息添加 ✅；权限不足或请求失败仅记录日志，不影响 QQ 投递。关闭后不再添加，也不移除已添加的表情。需要 Discord 频道的读取消息历史权限，首次添加该表情还需要添加表情权限。





注册审核模块会在账号切换或确认窗口被其他内容替换后丢弃过期结果。

消息追踪与运行日志的按钮分发和操作状态分别由 `message-trace.js`、`runtime-log.js` 管理，主页面提供共享接口。

`scheduled-interactions.js` 协调定时编辑器点击、选择器、附件预览和目标模式事件；草稿与上传状态通过接口提供。

`scheduled-workspace-state.js` 保存定时编辑和组选择状态，并在组列表替换时协调选中组。

QQ 工作区切换在异步配置读取完成后校验请求所属工作区；过期切换不会覆盖新状态、回滚或结束新切换的加载界面。

`discord-reaction.js` 管理 Discord 链路状态栏的表情反馈四档；成功送达后的反馈任务在账号上下文中按排队时的档位异步等待，不检查已有表情。任务仅在进程内保存，机器人重启后不恢复。旧版自定义延迟取最近的预设档位。

`robot-status-controller.js` 协调机器人状态刷新、工作区校验、链路刷新和定时执行状态展示，并提供跨链路状态时间及错误摘要格式化。

机器人后台刷新与连接诊断共用请求顺序校验，已接受的较新结果不会被旧响应覆盖；新请求尚未返回时仍可使用较早完成的结果。

`forward-pane-fold.js` 管理来源、接收群和定时消息分栏的成对折叠与按钮状态。

`page-history.js` 保存桌面页面访问历史并处理鼠标前进、后退事件，页面展示仍由主页面协调。

`registration-review.js` 负责群与用户审核入口分发，并隔离账号切换或确认窗口替换后的过期审核响应。

`preview-shortcuts.js` 识别维护与状态预览快捷键，具体预览动作由主页面注入。

`maintenance-banner.js` 同时管理维护提醒刷新、关闭期限与预览状态，备份模块通过接口读取维护开关。

`page-view.js` 负责页面标题、导航标记、桌面／网页的卡片可见性，以及当前页面状态、历史记录与切换后的刷新协调；具体刷新动作通过接口注入；语言变更时按顺序刷新当前页面、缓存状态和已打开的诊断窗口。

`identity-data.js` 持有身份和 Discord 频道辅助映射，提供频道链接及账号切换时的映射快照，并丢弃乱序返回的旧数据。

配置向导和个人 QQ 页面通过 QQ 工作区共享接口访问配置、更新账号列表、选择及版本，不直接改写主页面的账号或配置变量。

配置向导的主配置重载和账号选择由 `qq-workspace-view.js` 的协调器通过注入接口完成，异步读取后校验工作区快照，过期结果不覆盖当前账号。

`qq-shortcuts.js` 分发 QQ 快捷开关，`image-card-settings.js` 管理图片卡片窗口入口与选项。

`application-controls.js` 管理应用版本展示、信息窗口及系统已安装应用入口。

个人 QQ 群选择在读取和确认时校验工作区，避免旧选择写入切换后的账号。

`scheduled-workspace-view.js` 负责定时消息列表和一次性消息执行状态的局部展示。

Steam 页面通过 QQ 工作区接口读取当前配置，草稿保存和回滚仍以配置对象及账号归属校验为准。

定时星期选择器通过回调同步工作区草稿，不依赖主页面的旧全局草稿变量。

`chain-detail.js` 管理链路状态与凭据快捷入口的展示和点击，并通过接口读取页面及状态数据。

`qq-workspace-view.js` 创建 QQ 账号、连接状态和工作区版本的集中状态对象，主页面通过它向相关模块接线。

`robot-status-controller.js` 持有机器人与来源链路的最近状态缓存，并提供账号切换清空及凭据状态失效操作。

`panel-navigation.js` 处理页面目标跳转、说明提示和外部平台入口，通过接口打开外部地址。

`ai-priority-view.js` 持有当前账号的翻译运行状态，并在模型标识变化时通知优先级视图刷新。

`panel-event-router.js` 按装配时提供的顺序分发点击和变更事件，首个匹配项处理事件；功能操作仍由对应模块承担。

`panel-startup.js` 负责账号和配置初始化、防重复启动及各状态轮询的启动顺序；具体数据和视图操作通过接口注入。

Bot 配置导入导出通过初始化参数接收请求、工作区和刷新接口；导入通过 QQ 工作区接口读取配置；导入保存后的配置重载校验账号快照，避免切换账号时覆盖当前配置。

`personal-qq.js` 通过初始化参数接收请求、QQ 工作区、确认窗口和刷新接口，保留 `WRelayPersonalQQ` 供配置向导调用。

配置向导通过初始化参数接收请求、工作区、导航、弹窗和个人 QQ 入口，避免在向导内部隐式引用主页面函数。

Steam 页面通过初始化参数接收 QQ 工作区、保存、确认、群编辑和图标接口，页面草稿、保存协调及内部重绘由自身持有，同时保留对外重绘入口。

`filter-controller.js` 根据用户覆盖配置与全局回退配置协调手动转发筛选高亮。

QQ 工作区切换展示通过注入的暂停和恢复接口协调 Steam 草稿，延迟解析以兼容 Steam 脚本稍后加载。
