/* Desktop interface language preference and settings labels. */
(function () {
  const STORAGE_KEY = "wrelay_ui_language";
  const SUPPORTED = new Set(["zh-CN", "zh-TW", "en"]);
  const messages = {
    "zh-CN": {
      discord_forward_reaction: "Discord 表情反馈", nav_overview: "总览", nav_settings: "设置",
      application: "应用", wrelay_version: "WRelay 版本", update_latest_label: "当前已是最新版本",
      download_update: "下载更新", install_update: "安装更新", update_checking: "正在检查 GitHub 稳定版…",
      update_found: "发现新版本 v{version}，可手动下载。", update_no_package: "发现新版本 v{version}，但暂无可用安装包。",
      update_downloading: "正在下载更新 v{version}… {percent}%", update_verifying: "正在校验更新安装包…",
      update_ready: "更新 v{version} 已下载并校验，可安装。", update_installing: "正在启动安装程序…",
      update_installer_started: "安装程序已启动，请按向导完成更新。",
      update_retry_later: "更新失败，请手动重试。", update_lookup_retry: "暂时无法检查更新，将在下次轮询时重试。",
      update_verification_failed: "安装包校验失败，已取消更新。", update_launch_failed: "无法启动安装程序，可稍后重试。",
      update_not_ready: "更新安装包尚未准备好。",
      feedback: "问题反馈", application_options: "应用选项", contact_author: "联系作者", uninstall_wrelay: "卸载 WRelay", uninstall_help: "请在 Windows 设置的已安装应用中找到 WRelay 并卸载。",
      open: "打开", appearance: "外观与窗口", interface_language: "界面语言",
      interface_animation: "界面动画", animation_description: "控制状态卡与启用转发组的动态光效",
      interface_theme: "界面主题", theme_description: "控制应用界面配色", dark: "深色", light: "浅色",
      close_behavior: "关闭窗口行为", close_behavior_description: "设置关闭主窗口后的操作",
      minimize_to_tray: "收起到系统托盘", exit_desktop: "退出桌面端", ask_each_time: "每次询问",
      bots_services: "机器人与服务", manage_bot_credentials: "管理机器人凭据与连接",
      manage_youtube_key: "管理 YouTube 频道读取密钥", manage_qq_bot: "管理 QQ 机器人账号与连接",
      configure: "配置", personal_qq: "个人 QQ", personal_qq_description: "NapCat / SnowLuma 自动转发接入",
      translation_service: "翻译服务", manage_translation_service: "管理翻译服务与凭据",
      image_cards: "图片化转发", image_cards_description: "将各链路的转发内容呈现为图片卡片",
      image_card_show_link_qr: "显示消息链接二维码",
      forward_group_link_qr: "转发组链接二维码", scheduled_group_link_qr: "消息组链接二维码",
      scheduled_message_preview: "预览图片化转发", enable_image_cards_to_preview: "启用图片化转发后可预览",
      image_card_preview_loading: "正在生成预览…", image_card_preview_pages: "第 1 页，共 {count} 页",
      image_card_preview_unavailable: "这条消息不会生成图片卡片", image_card_preview_failed: "预览生成失败",
      setup_wizard: "配置向导", setup_wizard_description: "按用途配置账号、来源和接收群，也可继续上次的设置",
      startup_maintenance: "启动与维护", failure_notifications: "失败通知",
      failure_notifications_description: "投递失败、RSS 连续失败和队列异常时向授权 QQ 用户提醒",
      start_on_login: "开机自启", start_on_login_description: "登录 Windows 后启动 WRelay 与机器人",
      network_proxy: "网络代理", network_proxy_description: "按链路设置外网代理并检测连通性",
      backup_maintenance: "备份与维护", connection_diagnostics: "连接诊断",
      connection_diagnostics_description: "检查机器人及相关服务连接", runtime_logs: "运行日志",
      runtime_logs_description: "查看全局机器人日志与消息追踪", view: "查看", restart_panel: "重启管理程序",
      restart_panel_description: "重新加载 WRelay 桌面管理程序，不停止机器人", restart: "重启",
      enabled: "已开启", disabled: "已关闭", startup_toggle: "开机自启：{state}",
      failure_toggle: "失败通知：{state}", receive_failure_toggle: "接收失败通知：{state}",
      animation_toggle: "界面动画：{state}", save_failed: "保存失败", desktop_preference_error: "无法读取桌面偏好，请重新打开桌面端",
      configure_discord: "配置 Discord Bot", configure_youtube: "配置 YouTube Data API Key",
      configure_translation: "配置翻译服务", configure_image_cards: "配置图片化转发", open_wizard: "打开配置向导",
      open_diagnostics: "打开连接诊断", close_desktop_only: "仅在 WRelay 桌面窗口中可配置",
    },
    "zh-TW": {
      discord_forward_reaction: "Discord 表情回饋", nav_overview: "總覽", nav_settings: "設定",
      application: "應用程式", wrelay_version: "WRelay 版本", update_latest_label: "目前已是最新版本",
      download_update: "下載更新", install_update: "安裝更新", update_checking: "正在檢查 GitHub 穩定版…",
      update_found: "發現新版本 v{version}，可手動下載。", update_no_package: "發現新版本 v{version}，但目前沒有可用的安裝程式。",
      update_downloading: "正在下載更新 v{version}… {percent}%", update_verifying: "正在驗證更新安裝程式…",
      update_ready: "更新 v{version} 已下載並驗證，可以安裝。", update_installing: "正在啟動安裝程式…",
      update_installer_started: "安裝程式已啟動，請依照安裝精靈完成更新。",
      update_retry_later: "更新失敗，請手動重試。", update_lookup_retry: "暫時無法檢查更新，將於下次輪詢時重試。",
      update_verification_failed: "安裝程式驗證失敗，已取消更新。", update_launch_failed: "無法啟動安裝程式，請稍後重試。",
      update_not_ready: "更新安裝程式尚未準備好。",
      feedback: "問題回報", application_options: "應用程式選項", contact_author: "聯絡作者", uninstall_wrelay: "解除安裝 WRelay", uninstall_help: "請在 Windows 設定的已安裝應用程式中找到 WRelay 並解除安裝。",
      open: "開啟", appearance: "外觀與視窗", interface_language: "介面語言",
      interface_animation: "介面動畫", animation_description: "控制狀態卡與已啟用轉發組的動態光效",
      interface_theme: "介面主題", theme_description: "控制應用程式介面配色", dark: "深色", light: "淺色",
      close_behavior: "關閉視窗行為", close_behavior_description: "設定關閉主視窗後的操作",
      minimize_to_tray: "收起至系統匣", exit_desktop: "結束桌面版", ask_each_time: "每次詢問",
      bots_services: "機器人與服務", manage_bot_credentials: "管理機器人憑證與連線",
      manage_youtube_key: "管理 YouTube 頻道讀取金鑰", manage_qq_bot: "管理 QQ 機器人帳號與連線",
      configure: "設定", personal_qq: "個人 QQ", personal_qq_description: "NapCat / SnowLuma 自動轉發連線",
      translation_service: "翻譯服務", manage_translation_service: "管理翻譯服務與憑證",
      image_cards: "圖片化轉發", image_cards_description: "將各鏈路的轉發內容呈現為圖片卡片",
      image_card_show_link_qr: "顯示訊息連結 QR Code",
      forward_group_link_qr: "轉發組連結 QR Code", scheduled_group_link_qr: "訊息組連結 QR Code",
      scheduled_message_preview: "預覽圖片化轉發", enable_image_cards_to_preview: "啟用圖片化轉發後可預覽",
      image_card_preview_loading: "正在產生預覽…", image_card_preview_pages: "第 1 頁，共 {count} 頁",
      image_card_preview_unavailable: "這則訊息不會產生圖片卡片", image_card_preview_failed: "預覽產生失敗",
      setup_wizard: "設定精靈", setup_wizard_description: "依用途設定帳號、來源與接收群，也可繼續上次的設定",
      startup_maintenance: "啟動與維護", failure_notifications: "失敗通知",
      failure_notifications_description: "投遞失敗、RSS 連續失敗或佇列異常時提醒已授權的 QQ 使用者",
      start_on_login: "開機啟動", start_on_login_description: "登入 Windows 後啟動 WRelay 與機器人",
      network_proxy: "網路代理", network_proxy_description: "依鏈路設定外網代理並檢查連線",
      backup_maintenance: "備份與維護", connection_diagnostics: "連線診斷",
      connection_diagnostics_description: "檢查機器人及相關服務連線", runtime_logs: "執行記錄",
      runtime_logs_description: "查看全域機器人記錄與訊息追蹤", view: "查看", restart_panel: "重新啟動管理程式",
      restart_panel_description: "重新載入 WRelay 桌面管理程式，不會停止機器人", restart: "重新啟動",
      enabled: "已開啟", disabled: "已關閉", startup_toggle: "開機啟動：{state}",
      failure_toggle: "失敗通知：{state}", receive_failure_toggle: "接收失敗通知：{state}",
      animation_toggle: "介面動畫：{state}", save_failed: "儲存失敗", desktop_preference_error: "無法讀取桌面偏好設定，請重新開啟桌面版",
      configure_discord: "設定 Discord Bot", configure_youtube: "設定 YouTube Data API Key",
      configure_translation: "設定翻譯服務", configure_image_cards: "設定圖片化轉發", open_wizard: "開啟設定精靈",
      open_diagnostics: "開啟連線診斷", close_desktop_only: "僅能在 WRelay 桌面視窗中設定",
    },
    en: {
      discord_forward_reaction: "Discord reaction feedback", nav_overview: "Overview", nav_settings: "Settings",
      application: "Application", wrelay_version: "WRelay version", update_latest_label: "Up to date",
      download_update: "Download update", install_update: "Install update", update_checking: "Checking GitHub stable releases…",
      update_found: "Version v{version} found. Ready to download.", update_no_package: "Version v{version} found, but no installer is available.",
      update_downloading: "Downloading update v{version}… {percent}%", update_verifying: "Verifying the update installer…",
      update_ready: "Update v{version} is downloaded and verified. Ready to install.", update_installing: "Starting the installer…",
      update_installer_started: "The installer has started. Follow its instructions to finish the update.",
      update_retry_later: "Update failed. Please try again.", update_lookup_retry: "Could not check for updates. It will retry during the next poll.",
      update_verification_failed: "Installer verification failed. The update was canceled.", update_launch_failed: "Could not start the installer. Try again later.",
      update_not_ready: "The update installer is not ready yet.",
      feedback: "Feedback", application_options: "Application options", contact_author: "Contact author", uninstall_wrelay: "Uninstall WRelay", uninstall_help: "Find WRelay in Windows installed apps to uninstall it.",
      open: "Open", appearance: "Appearance & window", interface_language: "Interface language",
      interface_animation: "Interface animation", animation_description: "Control animated effects on status cards and enabled forwarding groups",
      interface_theme: "Interface theme", theme_description: "Choose the application color scheme", dark: "Dark", light: "Light",
      close_behavior: "When closing the window", close_behavior_description: "Choose what happens when the main window closes",
      minimize_to_tray: "Minimize to system tray", exit_desktop: "Exit WRelay", ask_each_time: "Ask every time",
      bots_services: "Bots & services", manage_bot_credentials: "Manage bot credentials and connection",
      manage_youtube_key: "Manage the YouTube channel access key", manage_qq_bot: "Manage QQ bot accounts and connection",
      configure: "Configure", personal_qq: "Personal QQ", personal_qq_description: "Connect NapCat / SnowLuma for automatic forwarding",
      translation_service: "Translation service", manage_translation_service: "Manage translation services and credentials",
      image_cards: "Image cards", image_cards_description: "Display forwarded content as image cards",
      image_card_show_link_qr: "Show message link QR codes",
      forward_group_link_qr: "Forwarding group link QR codes", scheduled_group_link_qr: "Message group link QR codes",
      scheduled_message_preview: "Preview image card", enable_image_cards_to_preview: "Enable image cards to preview",
      image_card_preview_loading: "Generating preview…", image_card_preview_pages: "Page 1 of {count}",
      image_card_preview_unavailable: "This message does not produce an image card", image_card_preview_failed: "Could not generate preview",
      setup_wizard: "Setup wizard", setup_wizard_description: "Set up accounts, sources, and recipient groups, or continue where you left off",
      startup_maintenance: "Startup & maintenance", failure_notifications: "Failure notifications",
      failure_notifications_description: "Notify authorized QQ users about delivery failures, repeated RSS failures, and queue errors",
      start_on_login: "Start on login", start_on_login_description: "Start WRelay and the bot when you sign in to Windows",
      network_proxy: "Network proxy", network_proxy_description: "Configure and test internet proxies for each route",
      backup_maintenance: "Backup & maintenance", connection_diagnostics: "Connection diagnostics",
      connection_diagnostics_description: "Check connections to the bot and related services", runtime_logs: "Runtime logs",
      runtime_logs_description: "View global bot logs and message traces", view: "View", restart_panel: "Restart management panel",
      restart_panel_description: "Reload the WRelay desktop panel without stopping the bot", restart: "Restart",
      enabled: "On", disabled: "Off", startup_toggle: "Start on login: {state}",
      failure_toggle: "Failure notifications: {state}", receive_failure_toggle: "Receive failure notifications: {state}",
      animation_toggle: "Interface animation: {state}", save_failed: "Save failed", desktop_preference_error: "Could not read desktop preferences. Reopen WRelay.",
      configure_discord: "Configure Discord Bot", configure_youtube: "Configure YouTube Data API Key",
      configure_translation: "Configure translation service", configure_image_cards: "Configure image cards", open_wizard: "Open setup wizard",
      open_diagnostics: "Open connection diagnostics", close_desktop_only: "Available only in the WRelay desktop window",
    },
  };

  const englishText = {
    "立即反馈": "Immediate",
    "延迟 2 分钟": "2 minutes",
    "延迟 10 分钟": "10 minutes",
    "账号已切换，导入已保存，请刷新目标账号配置。": "The account changed. The import was saved; refresh the target account's settings.",
    "导入已保存，请刷新页面": "The import was saved. Refresh the page.",
    "管理频道、接收群与转发组": "Manage channels, recipient groups, and forwarding groups",
    "机器人状态": "Bot status", "检测中": "Checking", "今日转发": "Forwarded today", "累计": "Total", "失败": "Failed",
    "导出配置": "Export configuration", "上传配置": "Import configuration", "上游状态": "Upstream status",
    "Discord 上游状态": "Discord upstream status", "检测中…": "Checking…", "频道配置读取中…": "Loading channel configuration…",
    "X 上游状态": "X upstream status", "RSSHub 地址": "RSSHub URL", "轮询间隔": "Polling interval", "秒": "seconds",
    "轮询间隔至少 30 秒，保存后下一轮生效，无需重启机器人。右侧限速表可配置 X 投递间隔、每小时上限、每来源积压上限及超限策略。": "The polling interval must be at least 30 seconds. Changes take effect on the next poll; no bot restart is needed. Use the rate limit controls on the right to set the X delivery interval, hourly limit, per-source backlog limit, and overflow policy.",
    "Bilibili 上游状态": "Bilibili upstream status",
    "支持 UP 主投稿、Bilibili 标签搜索和关键词搜索；轮询间隔至少 30 秒，保存后下一轮生效。点击来源行右侧的漏斗按钮，可设置筛选规则；视频仅尝试 360P 单段本体，超过大小上限或无法上传时不再附加视频链接。": "Supports creator uploads, Bilibili tag search, and keyword search. The polling interval must be at least 30 seconds; changes take effect on the next poll. Use the filter button at the end of a source row to set rules. Video forwarding tries one 360p segment only; a video link is not added when the file exceeds the size limit or cannot be uploaded.",
    "YouTube 上游状态": "YouTube upstream status",
    "使用 Data API 或 YouTube 官方频道 RSS 获取频道更新；轮询间隔至少 30 秒，保存后下一轮生效。第一期只转发视频标题、封面和链接，不转发视频本体。来源支持频道 ID（UC 开头）或 @handle。": "Fetch channel updates with the Data API or official YouTube channel RSS. The polling interval must be at least 30 seconds; changes take effect on the next poll. The first release forwards video titles, thumbnails, and links only, not video files. Sources accept channel IDs (starting with UC) or @handles.",
    "定时消息": "Scheduled messages", "每个消息组包含多条定时消息和一组 QQ 接收群；只有当前启用的群会接收消息。": "Each message group contains scheduled messages and a set of QQ recipient groups. Only enabled groups receive messages.",
    "尚未添加消息": "No messages added", "消息": "Message", "发送计划": "Schedule", "＋ 新增": "+ Add", "QQ 接收群": "QQ recipient groups",
    "名称": "Name", "账号": "Account", "运行概况": "Overview", "正在读取频道和群配置": "Loading channel and group settings",
    "等待状态": "Waiting for status", "正在读取来源和群配置": "Loading source and group settings", "授权用户手动转发": "Manual forwarding by authorized users",
    "只响应已授权用户的手动转发": "Responds only to manual forwards from authorized users", "转发组": "Forwarding groups", "转发组1": "Forwarding group 1",
    "转发组决定「Discord 频道 → QQ 群」的路由。成员的加入/移出只影响当前组；频道和群的「启用」状态决定是否实际转发。每个接收群可绑定创建它的 QQ Bot；未绑定沿用第一个 Bot。暂停转发组后，该组不再转发；频道和群可以属于多个组。注册与入组分开，注册后还需加入转发组。": "Forwarding groups define routes from Discord channels to QQ groups. Adding or removing members affects only the current group; a channel and group must also be enabled for forwarding. A recipient group can be assigned to the QQ Bot that created it; unassigned groups use the first bot. Paused groups do not forward. Channels and groups can belong to multiple groups. Registration and group membership are separate steps.",
    "Discord 转发频道": "Discord forwarding channels", "来源": "Source", "频道 ID": "Channel ID", "从全部可读频道注册": "Register from all readable channels", "注册审核": "Registration review",
    "编辑定时消息": "Edit scheduled message", "取消": "Cancel", "确定": "Confirm",
    "X 转发组独立于 Discord 转发组，决定「X 转发账号 → QQ 群」的路由。成员的加入/移出只影响当前组；X 转发账号和群的「启用」状态决定是否实际转发。暂停转发组后，该组不再转发；X 转发账号和群可以属于多个组。注册与入组分开，注册后还需加入转发组。": "X forwarding groups are separate from Discord groups and define routes from X accounts to QQ groups. Adding or removing members affects only the current group; an X account and recipient group must also be enabled for forwarding. Paused groups do not forward. Accounts and groups can belong to multiple groups. Registration and group membership are separate steps.",
    "X 转发账号": "X accounts", "注册": "Register",
    "Bilibili 转发组独立于 Discord、X 和 QQ→QQ。来源类型支持 UP 主投稿、标签和关键词；点击每个来源行尾的漏斗按钮可编辑来源筛选，并单独开启视频本体转发。": "Bilibili forwarding groups are separate from Discord, X, and QQ → QQ. Sources can be creator uploads, tags, or keywords. Use the filter button at the end of a source row to edit filters and enable video-file forwarding for that source.",
    "Bilibili 来源": "Bilibili sources", "类型": "Type", "注册来源": "Register source",
    "YouTube 转发组独立于其他链路，决定「YouTube 频道 → QQ 群」的路由。成员的加入/移出只影响当前组；频道和群的「启用」状态决定是否实际转发。第一期只转发标题、封面和链接，不转发视频本体。": "YouTube forwarding groups are separate from other routes and define delivery from YouTube channels to QQ groups. Adding or removing members affects only the current group; channels and groups must be enabled for forwarding. The first release forwards titles, thumbnails, and links only, not video files.",
    "YouTube 频道": "YouTube channels", "注册频道": "Register channel", "Steam 上游状态": "Steam upstream status", "等待机器人状态": "Waiting for bot status",
    "商店地区": "Store region", "中国大陆": "China", "中国香港": "Hong Kong", "中国台湾": "Taiwan", "日本": "Japan", "韩国": "South Korea", "新加坡": "Singapore",
    "澳大利亚": "Australia", "新西兰": "New Zealand", "印度": "India", "印度尼西亚": "Indonesia", "马来西亚": "Malaysia", "泰国": "Thailand", "菲律宾": "Philippines", "越南": "Vietnam", "巴基斯坦": "Pakistan", "英国": "United Kingdom", "德国": "Germany", "法国": "France", "意大利": "Italy", "西班牙": "Spain", "葡萄牙": "Portugal", "荷兰": "Netherlands", "比利时": "Belgium", "瑞士": "Switzerland", "奥地利": "Austria", "瑞典": "Sweden", "挪威": "Norway", "丹麦": "Denmark", "芬兰": "Finland", "波兰": "Poland", "捷克": "Czechia", "匈牙利": "Hungary", "罗马尼亚": "Romania", "希腊": "Greece", "土耳其": "Türkiye", "乌克兰": "Ukraine", "俄罗斯": "Russia", "美国": "United States", "加拿大": "Canada", "巴西": "Brazil", "阿根廷": "Argentina", "智利": "Chile", "哥伦比亚": "Colombia", "墨西哥": "Mexico", "阿联酋": "United Arab Emirates", "沙特阿拉伯": "Saudi Arabia", "以色列": "Israel", "埃及": "Egypt", "南非": "South Africa",
    "Steam 来源按游戏、开发商或发行商配置；来源和 QQ 接收群可加入多个转发组。首次启用来源或接收群时建立基线，已有公告、游戏和折扣不会批量发送。": "Steam sources can be games, developers, or publishers. Sources and QQ recipient groups can be in multiple forwarding groups. A baseline is created when a source or recipient group is first enabled; existing announcements, games, and discounts are not sent in bulk.",
    "Steam 来源": "Steam sources", "Steam 链接": "Steam URL", "重试保存": "Retry save", "重新加载设置": "Reload settings",
    "QQ→QQ 使用独立的转发组，只决定哪些 QQ 群可以进行手动 relay。群与群加入同一个已启用转发组后，群成员可发送 relay list 查看目标，再发送 relay 序号转发下一条消息。此配置不读取 Discord→QQ 或 X→QQ 的转发组，也不会启用自动 QQ 双向同步。": "QQ → QQ uses separate forwarding groups to control which QQ groups can receive manual relays. After groups join the same enabled forwarding group, members can send `relay list` to see targets, then send a relay number to forward the next message. This setting does not use Discord → QQ or X → QQ groups and does not enable automatic two-way QQ sync.",
    "QQ 转发群": "QQ forwarding groups", "QQ 授权用户": "Authorized QQ users",
    "仅启用的 QQ 用户可使用私聊 relay 命令；Discord、X 和 Bilibili 链接手动转发共用此名单。修改立即生效。": "Only enabled QQ users can use the private-chat relay command. Manual forwarding for Discord, X, and Bilibili links uses this list. Changes take effect immediately.",
    "已注册来源": "Registered sources", "最近消息": "Recent messages", "更多 ›": "More ›", "暂无投递": "No deliveries yet", "暂无消息记录": "No message history",
    "应用": "Application", "WRelay 版本": "WRelay version", "当前版本与更新状态": "Current version and update status", "读取中…": "Loading…", "更新状态": "Update status",
    "白名单": "Whitelist",
    "检查 GitHub 官方稳定版，不会自动下载安装。": "Check for official stable releases on GitHub. Updates are not installed automatically.", "检查更新": "Check for updates", "问题反馈": "Feedback", "在 GitHub Issues 报告问题或提出建议": "Report an issue or suggest an improvement on GitHub Issues", "打开": "Open",
    "外观与窗口": "Appearance & window", "界面语言": "Interface language", "简体中文": "Simplified Chinese", "繁體中文": "Traditional Chinese", "界面动画": "Interface animation", "控制状态卡与启用转发组的动态光效": "Control animated effects on status cards and enabled forwarding groups", "界面主题": "Interface theme", "控制应用界面配色": "Choose the application color scheme", "深色": "Dark", "浅色": "Light", "关闭窗口行为": "When closing the window", "设置关闭主窗口后的操作": "Choose what happens when the main window closes", "收起到系统托盘": "Minimize to system tray", "退出桌面端": "Exit WRelay", "每次询问": "Ask every time",
    "机器人与服务": "Bots & services", "管理机器人凭据与连接": "Manage bot credentials and connection", "配置": "Configure", "管理 YouTube 频道读取密钥": "Manage the YouTube channel access key", "管理 QQ 机器人账号与连接": "Manage QQ bot accounts and connection", "个人 QQ": "Personal QQ", "NapCat / SnowLuma 自动转发接入": "Connect NapCat / SnowLuma for automatic forwarding", "翻译服务": "Translation service", "管理翻译服务与凭据": "Manage translation services and credentials", "图片化转发": "Image cards", "将各链路的转发内容呈现为图片卡片": "Display forwarded content as image cards", "配置向导": "Setup wizard", "按用途配置账号、来源和接收群，也可继续上次的设置": "Set up accounts, sources, and recipient groups, or continue where you left off",
    "启动与维护": "Startup & maintenance", "失败通知": "Failure notifications", "投递失败、RSS 连续失败和队列异常时向授权 QQ 用户提醒": "Notify authorized QQ users about delivery failures, repeated RSS failures, and queue errors", "开机自启": "Start on login", "登录 Windows 后启动 WRelay 与机器人": "Start WRelay and the bot when you sign in to Windows", "网络代理": "Network proxy", "按链路设置外网代理并检测连通性": "Configure and test internet proxies for each route", "备份与维护": "Backup & maintenance", "正在检查维护状态…": "Checking maintenance status…", "连接诊断": "Connection diagnostics", "检查机器人及相关服务连接": "Check connections to the bot and related services", "运行日志": "Runtime logs", "查看全局机器人日志与消息追踪": "View global bot logs and message traces", "查看": "View", "重启管理程序": "Restart management panel", "重新加载 WRelay 桌面管理程序，不停止机器人": "Reload the WRelay desktop panel without stopping the bot", "重启": "Restart",
    "加载中…": "Loading…", "级别": "Level", "自动滚动：开": "Auto-scroll: On", "消息追踪": "Message trace", "复制日志": "Copy logs", "清空日志": "Clear logs", "查看最近 50 条投递结果与重试状态。": "View the 50 most recent delivery results and retry status.", "时间": "Time", "目标群": "Recipient group", "结果": "Result", "暂无投递记录": "No delivery records",
    "今日成功转发数量": "Successful forwards today", "停止机器人": "Stop bot", "删除当前 AI 配置": "Delete current AI configuration", "刷新消息追踪": "Refresh message trace", "刷新诊断": "Refresh diagnostics", "启动机器人": "Start bot", "启用 = 是否允许该来源参与轮询与发送": "Enabled = include this source in polling and delivery", "启用 = 是否允许该源参与轮询与发送": "Enabled = include this source in polling and delivery", "启用 = 是否允许该用户使用私聊手动转发": "Enabled = allow this user to forward manually in private chat", "启用 = 是否允许该群作为 QQ→QQ 手动转发目标": "Enabled = allow this group as a QQ → QQ manual forwarding target", "启用 = 是否允许该群接收转发": "Enabled = allow this group to receive forwards", "启用 = 是否允许该频道参与轮询与发送": "Enabled = include this channel in polling and delivery", "启用 = 是否允许该频道转发": "Enabled = allow forwarding from this channel", "失败通知：已关闭": "Failure notifications: Off", "定时消息组": "Scheduled message group", "投递保护（限速设置）": "Delivery protection (rate limits)", "新增 AI 配置": "Add AI configuration", "日志级别（选择后立即生效）": "Log level (takes effect immediately)", "暂时关闭": "Snooze", "机器人状态说明": "Bot status details", "机器人进程标识": "Bot process ID", "检测 Bilibili 代理连接": "Test Bilibili proxy", "检测 Discord 代理连接": "Test Discord proxy", "检测 Steam 代理连接": "Test Steam proxy", "检测 X 代理连接": "Test X proxy", "检测 YouTube 代理连接": "Test YouTube proxy", "检测翻译与 AI API 代理连接": "Test translation and AI API proxy", "检测远程 RSSHub 代理连接": "Test remote RSSHub proxy", "正在读取机器人状态": "Loading bot status", "添加转发组": "Add forwarding group", "累计失败数量": "Total failures", "累计成功转发数量": "Total successful forwards", "转发保护（限流设置）": "Forwarding protection (rate limits)", "配置 Discord Bot 凭据": "Configure Discord Bot credentials", "配置 YouTube Data API Key": "Configure YouTube Data API Key", "配置导入与导出": "Bot configuration import/export", "配置翻译服务凭据": "Configure translation service credentials", "重启机器人": "Restart bot", "链路状态": "Route status",
    "AI 模型优先级列表": "AI model priority list", "Bilibili 自动解析：已关闭": "Bilibili auto-resolve: Off", "Bot 配置 JSON 文件": "Bot configuration JSON file", "Discord 用户名": "Discord username", "Steam 商店地区": "Steam store region", "Steam 转发组": "Steam forwarding group", "主要页面": "Main navigation", "启用或停用全部消息": "Enable or disable all messages", "启用或停用当前消息组的全部接收群": "Enable or disable all recipient groups in this message group", "展开/折叠": "Expand/collapse", "打开 Discord 开发者门户": "Open Discord Developer Portal", "打开 Google Cloud 凭据页面": "Open Google Cloud credentials", "打开 NapCat 官网": "Open NapCat website", "打开 QQ 机器人平台": "Open QQ bot platform", "打开 SnowLuma 官网": "Open SnowLuma website", "打开定时消息组": "Open scheduled message groups", "打开问题反馈": "Open feedback", "接收失败通知：已关闭": "Receive failure notifications: Off", "暂时关闭维护提醒": "Snooze maintenance notice", "机器人操作与链路详情": "Bot actions and route details", "设置 Steam 投递保护参数": "Configure Steam delivery protection", "选择 QQ Bot": "Select QQ Bot", "选择自动备份": "Select automatic backup", "关键词": "Keyword", "配置 QQ Bot": "Configure QQ Bot",
    " 个新频道（默认未启用）": " new channels (disabled by default)", " 个转发组": " forwarding groups", " 范围内。": " is out of range.", "QQ 接收群": "QQ recipient groups", "Steam 转发组尚未加载。": "Steam forwarding groups have not loaded yet.", "UP 主来源需要填写数字 UID": "Creator sources require a numeric UID.", "「全部群」会发送到当前账号已启用的 QQ 群，无需选择。": "“All groups” sends to every enabled QQ group for the current account; no selection is needed.", "上传失败": "Upload failed", "从已注册项新增": "Add from registered items", "从已登记项新增": "Add from registered items", "保存失败": "Save failed", "切换失败": "Switch failed", "删除失败": "Delete failed", "单个媒体文件大小必须大于 0 且不超过 30 MiB": "Each media file must be larger than 0 and no more than 30 MiB.", "发送时间必须晚于当前时间": "The scheduled time must be in the future.", "发送目标": "Delivery targets", "发送间隔至少需要 1 分钟": "The delivery interval must be at least 1 minute.", "处理失败": "Action failed", "定时消息": "Scheduled messages", "导出失败": "Export failed", "导出成功": "Export complete", "已注册 ": "Registered ", "年度日期不存在，请选择该月的有效日期": "That date does not exist. Choose a valid date for the selected month.", "当前没有 QQ→QQ 转发组，请先在「QQ → QQ」页创建转发组": "There are no QQ → QQ forwarding groups. Create one on the QQ → QQ page first.", "当前没有已审核的 QQ 群": "There are no approved QQ groups.", "当前消息组已发生变化，请重新选择接收群。": "This message group has changed. Select the recipient groups again.", "当前账号已切换，但下次启动可能无法恢复：": "The account changed, but it may not be restored on the next launch: ", "当前账号已变化，请重新选择目标账号并上传。": "The account changed. Select the target account and upload again.", "恢复会将配置和运行状态退回所选时间，可能造成重复投递或漏发。程序会先校验备份、停止机器人，并保存恢复前副本。恢复成功后会恢复原来的运行状态。确定继续吗？": "Restore will roll back configuration and runtime state to the selected time and may cause duplicate or missed deliveries. WRelay will validate the backup, stop the bot, and save a pre-restore copy first. After a successful restore, the previous running state will be restored. Continue?",
    "恢复备份": "Restore backup", "恢复完成": "Restore complete", "恢复配置": "Restore configuration", "所有定时消息附件合计不能超过 30 MiB": "All scheduled message attachments combined must be no larger than 30 MiB.", "扫描失败": "Scan failed", "接收群": "Recipient groups", "接收群已绑定其他账号": "These recipient groups are already assigned to another account.", "操作失败，原有备份已保留": "Operation failed. The existing backup was kept.", "支持 PNG、JPEG、GIF、WebP 图片，MP4、WebM 视频，以及 MP3、WAV、OGG、M4A 音频": "Supported formats: PNG, JPEG, GIF, and WebP images; MP4 and WebM video; MP3, WAV, OGG, and M4A audio.", "无法保存": "Unable to save", "无法保存关闭窗口偏好": "Could not save the window-close preference", "无法定位这条消息，请刷新后重试。": "Could not find this message. Refresh and try again.", "无法打开配置文件": "Could not open the configuration file", "无法添加": "Unable to add", "无法连接管理服务，请稍后重试。": "Could not connect to the management service. Try again later.", "暂无可注册的新频道": "There are no new channels to register.", "暂无可添加的来源": "There are no sources to add.", "暂无可添加的用户": "There are no users to add.", "暂无可添加的群": "There are no groups to add.", "暂无可添加的项目": "There are no items to add.", "最多 ": "Maximum ", "最多 30 个转发组。": "A maximum of 30 forwarding groups is allowed.", "未选择任何频道": "No channels selected.", "桌面管理功能不可用，请重新打开 WRelay": "Desktop management is unavailable. Reopen WRelay.", "注册 Bilibili 来源": "Register Bilibili source", "注册 YouTube 频道": "Register YouTube channel", "注册新源": "Register new source", "注册结果": "Registration result", "添加转发组": "Add forwarding group", "清空失败": "Clear failed", "维护与备份": "Maintenance and backups", "至少选择一个星期": "Select at least one day of the week.", "设置失败": "Setting failed", "设置开机自启失败": "Could not change the start-on-login setting", "该 Steam 来源已变化，请刷新后重试。": "This Steam source has changed. Refresh and try again.", "该来源已经在列表中": "This source is already in the list.", "该账号已在源列表中": "This account is already in the source list.", "该频道已经在列表中": "This channel is already in the list.", "请先从已注册群列表删除原绑定，再添加这些群：": "Remove the existing assignment from the registered groups list before adding these groups: ", "请先保存并启用连接，再由协议端连接 WRelay。": "Save and enable the connection first, then connect to WRelay from your client.", "请先停止机器人，再恢复游标或重试队列；运行中的重试队列会覆盖恢复文件。恢复运行状态仍可能造成重复投递、漏发或改变待补发状态。确定继续吗？": "Stop the bot before restoring cursors or the retry queue. A running retry queue will overwrite the restored files. Restoring runtime state may cause duplicate or missed deliveries or change pending backfill state. Continue?",
    "请先填写 X 账号": "Enter an X account first.", "请先处理 Steam 来源或转发组的未完成保存。": "Finish or resolve the pending Steam source or forwarding group save first.", "请先选择 ZIP 备份文件": "Choose a ZIP backup file first.", "请先配置并选择 QQ 账号": "Configure and select a QQ account first.", "请先配置并选择目标 QQ 账号": "Configure and select a target QQ account first.", "请刷新后重试": "Refresh and try again.", "请填写 AppID 或 Steam 来源地址。": "Enter an AppID or Steam source URL.", "请填写对应的 UID、标签名称或关键词": "Enter the corresponding UID, tag name, or keyword.", "请填写正文或添加附件": "Enter message text or add an attachment.", "请求失败，面板可能已离线": "Request failed. The panel may be offline.", "请稍候": "Please wait", "请等待附件上传完成后再保存": "Wait for the attachment upload to finish before saving.", "请输入有效的频道主页链接、@开头的频道用户名或频道 ID": "Enter a valid channel URL, a channel handle starting with @, or a channel ID.", "请选择有效的 Steam 商店地区。": "Choose a valid Steam store region.", "请选择有效的发送时间": "Choose a valid scheduled time.", "账号正在切换，请等待配置加载完成": "The account is switching. Wait for the configuration to finish loading.", "账号选择未保存": "Account selection was not saved", "账号配置尚未加载。": "The account configuration has not loaded yet.", "账号配置已变化，请重新打开设置。": "The account configuration changed. Reopen the settings.", "这条消息或消息组已变化，请刷新后重试。": "This message or message group has changed. Refresh and try again.", "这条消息或消息组已变化，请重新打开编辑窗口。": "This message or message group has changed. Reopen the editor.", "配置保存失败": "Configuration save failed", "配置向导": "Setup wizard", "配置已保存到：\n": "Configuration saved to:\n", "配置已刷新": "Configuration refreshed", "配置已被其他操作修改，当前页面已刷新，请重新确认本次修改。": "The configuration was changed elsewhere. This page has been refreshed; review your changes and try again.", "配置读取失败": "Could not load configuration", "配置迁移提示": "Configuration migration notice", "重启失败": "Restart failed", "附件上传失败，请重新选择": "Attachment upload failed. Select the file again.", "需在 ": " must be in the range ", "确定清空运行日志？清空后无法恢复。": "Clear the runtime logs? This cannot be undone.", "清空运行日志": "Clear runtime logs", "清空": "Clear", "已复制": "Copied", "复制失败": "Copy failed", "停止失败": "Stop failed", "启动失败": "Start failed", "停止机器人失败": "Could not stop the bot", "启动机器人失败": "Could not start the bot", "重启机器人失败": "Could not restart the bot", "清空运行日志": "Clear runtime logs",
    "确认添加": "Confirm and add", "注册 Bilibili 来源": "Register Bilibili source", "选择来源范围，并填写对应的 UID、标签名称或关键词": "Choose a source type, then enter its UID, tag, or keyword", "注册 YouTube 来源": "Register YouTube source", "填写频道主页链接，或输入 @开头的频道用户名": "Enter a channel URL or a channel handle starting with @", "维护提醒": "Maintenance notice", "查看维护": "View maintenance", "安全备份与恢复": "Backup and restore", "手动备份与恢复": "Manual backup and restore", "默认仅导出配置；包含运行状态时请先停止机器人再恢复，恢复可能造成重复投递或漏发。ZIP 上限为 32 MB。": "By default, exports include configuration only. Stop the bot before restoring a backup that includes runtime state; restoring may cause duplicate or missed deliveries. ZIP files are limited to 32 MB.", "包含运行状态（游标和重试队列）": "Include runtime state (cursors and retry queue)", "尚未选择 ZIP 文件": "No ZIP file selected", "导出 ZIP": "Export ZIP", "选择 ZIP": "Choose ZIP", "恢复配置": "Restore configuration", "自动备份与恢复": "Automatic backup and restore", "保留最近 30 份，包含运行状态": "Keep the 30 most recent backups, including runtime state", "每小时自动备份": "Back up every hour", "已开启": "On", "自动备份记录": "Automatic backup history", "正在读取备份…": "Loading backups…", "立即备份": "Back up now", "恢复所选备份": "Restore selected backup",
    "内容筛选": "Content filters", "用户名筛选": "Username filter", "（不区分大小写）": "(case-insensitive)", "确认": "Confirm", "关键词筛选": "Keyword filter", "消息类型": "Message types", "（未选择时转发全部类型；与推文/投稿类型同时启用时需同时符合）": "(All types are forwarded when none are selected; when combined with post type filters, both must match)", "推文类型": "Post types", "（未选择时转发全部类型）": "(All types are forwarded when none are selected)", "文字转发时发送引用媒体": "Include quoted media when forwarding text", "投稿类型": "Upload types", "（至少选择一种；标签与关键词来源仅支持视频）": "(Select at least one; tag and keyword sources support videos only)", "翻译": "Translation", "启用翻译": "Enable translation", "保留原文": "Keep original text", "显示时间": "Show timestamp", "保存": "Save", "已注册频道": "Registered channels",
    "翻译服务配置": "Translation service settings", "首选方式": "Primary service", "腾讯 TMT": "Tencent TMT", "次选方式": "Fallback service", "仅原文": "Original text only", "Discord → QQ 翻译": "Discord → QQ translation", "X → QQ 翻译": "X → QQ translation", "Bilibili → QQ 翻译": "Bilibili → QQ translation", "YouTube → QQ 翻译": "YouTube → QQ translation", "Steam → QQ 翻译": "Steam → QQ translation", "QQ → QQ 手动转发翻译": "QQ → QQ manual forwarding translation", "关闭": "Close", "AI 与腾讯 TMT 配置": "AI and Tencent TMT settings", "AI API 配置": "AI API settings", "编辑当前配置": "Edit current settings", "配置名称": "Configuration name", "AI API 地址": "AI API URL", "AI 模型": "AI model", "API 密钥环境变量名": "API key environment variable", "API 密钥（留空保留已保存的密钥）": "API key (leave blank to keep the saved key)", "检测当前 API": "Test current API", "检测全部 API": "Test all APIs", "模型优先级（拖动三横线排序）": "Model priority (drag the grip to reorder)", "TMT 配置状态读取中……": "Loading TMT settings…", "QQ Bot 配置": "QQ Bot settings", "QQ 机器人平台": "QQ bot platform", "Discord Bot 配置": "Discord Bot settings", "Discord 开发者": "Discord Developer Portal", "保存并重启": "Save and restart", "个人 QQ 配置": "Personal QQ settings", "反向连接地址": "Reverse connection URL", "发送结果待确认": "Delivery result pending confirmation", "确认覆盖 Bot 配置": "Confirm replacing bot configuration", "配置文件": "Configuration file", "更换文件": "Choose another file", "未选择文件": "No file selected", "选择文件后显示配置摘要。": "A configuration summary will appear after you choose a file.", "确认导入": "Confirm import", "Discord 代理": "Discord proxy", "X 代理": "X proxy", "远程 RSSHub 代理": "Remote RSSHub proxy", "Bilibili 代理": "Bilibili proxy", "YouTube 代理": "YouTube proxy", "Steam 代理": "Steam proxy", "翻译与 AI API 代理": "Translation and AI API proxy", "自动读取系统代理": "Use system proxy automatically", "保存并重启机器人": "Save and restart bot", "启用图片化转发": "Enable image cards", "浅色模式": "Light mode", "链路详情": "Route details",
  };

  Object.assign(englishText, {
    "Discord Bot 凭据正常 · 已连接": "Discord Bot credentials are valid · Connected",
    "YouTube Data API Key 正常工作": "YouTube Data API Key is working",
    "配置 Discord Bot 凭据：已连接": "Configure Discord Bot credentials: Connected",
    "配置 YouTube Data API Key：工作正常": "Configure YouTube Data API Key: Working",
    "状态未知": "Status unknown", "机器人未运行": "Bot is not running", "等待连接状态": "Waiting for connection status",
    "等待首次轮询": "Waiting for the first poll", "发送失败：{count}": "Delivery failures: {count}",
    "Gateway 已连接": "Gateway connected", "Gateway 连接中": "Connecting to Gateway", "Gateway 未连接": "Gateway disconnected",
    "启用频道 ": "Enabled channels ", " / 配置 ": " / Configured ", " · 未逐频道检测": " · not checked per channel",
    "频道配置尚未读取": "Channel settings have not loaded", "Discord 上游 · ": "Discord upstream · ",
    " · 点击查看状态和设置": " · Click to view status and settings", " 上游 · 等待首次轮询": " upstream · Waiting for the first poll",
    "检查配置中…": "Checking settings…", "无法读取配置状态": "Could not read configuration status",
    "正在保存…": "Saving…", "保存失败，请重试": "Save failed. Try again.", "已保存，正在重启机器人…": "Saved. Restarting the bot…",
    "Key 已保存；机器人重启失败，请从总览手动重启。": "The key was saved, but the bot could not restart. Restart it manually from Overview.",
    "Key 已保存，机器人正在重启。": "The key was saved. The bot is restarting.",
    "保存失败，请检查面板连接后重试。": "Save failed. Check the panel connection and try again.",
    "删除配置": "Delete configuration", "删除这条配置？保存后生效。": "Delete this configuration? The change takes effect when saved.",
    "启用": "Enabled", " · 接收群 ": " · Recipient groups ", "授权用户 ": "Authorized users ", " · 目标群 ": " · Target groups ",
    "版本未知": "Version unknown", "版本信息不可用": "Version information unavailable",
    "测试提醒：拖动标题栏，检查位置和窗口边缘。": "Test notice: Drag the title bar to check its position and the window edges.",
    "已选择：": "Selected: ", "有 ": "There are ", " 项维护提醒，请查看": " maintenance notices. Review them",
    "自动备份已开启 · 最近备份 ": "Automatic backups are on · Latest backup ", "自动备份已关闭": "Automatic backups are off",
    "维护检查正常。最近备份：": "Maintenance checks passed. Latest backup: ", "自动滚动：": "Auto-scroll: ", "开": "On", "关": "Off",
    "仅在日志底部时跟随最新内容": "Follow new entries only when the log is scrolled to the bottom",
    "已暂停自动滚动": "Auto-scroll is paused", "运行中": "Running", "已停止": "Stopped", "机器人进程尚未启动": "The bot process has not started",
    " 条": " items", "机器人由其他方式启动，面板无法完全控制；请先手动停止后再接管。": "The bot was started outside WRelay, so the panel cannot fully control it. Stop it manually before taking over.",
    "（暂无日志）": "(No logs yet)", "失败通知：": "Failure notifications: ", "手动链接解析": "Manual link resolution", "手动链接解析：": "Manual link resolution: ",
    "共 ": "Total ", " 个消息组，": " message groups, ", " 条消息": " messages", "选择时间": "Select a time",
    "未设置时间": "No time set", "选择日期和时间": "Select a date and time", "每天": "Every day", " 天已选": " days selected", "选择星期": "Select weekdays",
    "已附加": "Attached", "未附加": "Not attached", "删除消息组": "Delete message group",
    "删除该消息组及其中的定时消息？保存后生效。": "Delete this message group and its scheduled messages? The change takes effect when saved.",
    "删除定时消息": "Delete scheduled message", "复制定时消息": "Copy scheduled message", "内容和发送计划相同的定时消息不能同时启用。": "Scheduled messages with identical content and schedules cannot be enabled at the same time.", "删除「": "Delete “", "」？保存后生效。": "”? The change takes effect when saved.",
    "移出当前转发组": "Remove from this forwarding group", "将此成员移出「": "Remove this member from “",
    "」？注册记录及其他组不受影响。": "”? Registration and other groups will not be affected.",
    "删除注册记录": "Delete registration", "确定删除「": "Delete “", "」的注册记录？ 删除后将从已注册列表移除，并从所属转发组中移出；如需使用请重新注册。": "” registration? It will be removed from the registered list and its forwarding groups. Register it again to use it.",
    "（已暂停）": " (Paused)", "暂停": "Paused", "暂停该转发组": "Pause this forwarding group", "恢复该转发组": "Resume this forwarding group",
    "重命名转发组": "Rename forwarding group", "删除转发组": "Delete forwarding group", "正在读取当前账号": "Loading the current account",
    "Bilibili 自动解析：": "Bilibili auto-resolve: ",
    " · 发现 ": " · Found ", " · 发送 ": " · Sent ", " · 积压 ": " · Queued ",
    "请在启用的转发组中加入已启用的来源和 QQ 接收群。": "Add enabled sources and QQ recipient groups to an enabled forwarding group.",
    "最近 ": "Latest ", " 条投递": " deliveries", "机器人未运行，暂时无法读取投递记录": "The bot is not running, so delivery records are unavailable.",
    "来源范围": "Source scope", "频道链接、用户名或频道 ID": "Channel URL, handle, or channel ID", "显示名称（留空使用频道地址）": "Display name (leave blank to use the channel URL)",
    "暂时无法读取诊断状态，请稍后刷新。": "Diagnostic status is unavailable. Refresh later.", "不可用": "Unavailable", "管理功能不可用：": "Management feature unavailable: ", "管理功能不可用": "Management feature unavailable",
    "暂无消息组，点击上方“＋”创建。": "No message groups yet. Click “+” above to create one.", "选择一个消息组管理接收群。": "Select a message group to manage recipient groups.",
    "这个消息组还没有定时消息。": "This message group has no scheduled messages yet.", "尚未选择 QQ 群。": "No QQ groups selected.", "清除": "Clear", "今天": "Today",
    "选择发送时间": "Select a send time", "发送方式": "Delivery method", "按间隔发送": "Send at intervals", "按日历发送": "Use a calendar schedule", "按时点发送": "Send once at a specific time",
    "每隔": "Every", " 日": " days", " 时": " hours", " 分": " minutes", "日历周期": "Calendar frequency", "每周": "Weekly", "每月": "Monthly", "每年": "Yearly",
    "星期": "Weekday", "每月日期": "Day of month", "月份": "Month", "日期": "Date",
    "暂无定时消息；请返回主面板点「＋ 新增」添加。": "No scheduled messages yet. Return to the main panel and click “+ Add”.",
    "未配置 QQ Bot": "No QQ Bot configured", "还未新增群，点击下方「新增」按钮来新增第一个群吧！": "No groups yet. Click “Add” below to add the first group.",
    "还未新增频道，点击下方「新增」按钮来新增第一个频道吧！": "No channels yet. Click “Add” below to add the first channel.",
    "还未新增账号，点击下方「新增」按钮来新增第一个账号吧！": "No accounts yet. Click “Add” below to add the first account.",
    "还未新增群，点击下方「＋ 新增」来新增第一个群吧！": "No groups yet. Click “+ Add” below to add the first group.",
    "还未新增来源，点击下方「＋ 新增」从已注册来源中加入，或先「注册新源」。": "No sources yet. Click “+ Add” to choose a registered source, or register a new one first.",
    "全局接收未启用": "Global delivery is disabled", "还未新增来源，请先「注册来源」，再加入当前转发组。": "No sources yet. Register a source, then add it to this forwarding group.",
    "还未新增群，请加入一个 QQ 接收群。": "No groups yet. Add a QQ recipient group.", "请求异常": "Request error", "暂时无法读取投递记录": "Could not load delivery records right now",
    "UP 主投稿（UID）": "Creator uploads (UID)", "标签搜索": "Tag search", "关键词搜索": "Keyword search",
    "群注册审核": "Group registration review", "用户注册审核": "User registration review", "暂无待审核申请": "No applications awaiting review",
    "输入申请人提供的识别码，可快速定位待审核记录。": "Enter the applicant’s verification code to find a pending application.", "暂无匹配的申请": "No matching applications",
    "通过审核": "Approve", "拒绝审核": "Reject", "审核失败": "Review failed", "操作失败": "Action failed", "删除这条筛选规则": "Delete this filter rule",
    "删除筛选规则": "Delete filter rule", "删除这条筛选规则？保存后生效。": "Delete this filter rule? The change takes effect when saved.", "完成": "Done", "已注册": "Registered",
    "这里显示全部已登记的 X 账号。修改备注后点击保存即可。": "All registered X accounts appear here. Edit a note and click Save.",
    "这里显示全部已登记的 Bilibili 来源；来源名称直接使用 UID、标签或关键词。": "All registered Bilibili sources appear here. The source name is its UID, tag, or keyword.",
    "打开 Discord 频道": "Open Discord channel", "编辑来源内容": "Edit source content", "该来源已变化，请重新打开编辑窗口。": "This source has changed. Reopen the editor.",
    "来源地址不能为空。": "The source URL cannot be empty.", "请输入有效的 Discord 频道 ID 或频道链接。": "Enter a valid Discord channel ID or channel URL.",
    "X 来源地址中不能包含空格。": "X source URLs cannot contain spaces.", "UP 主来源地址必须是数字 UID。": "Creator source addresses must be numeric UIDs.",
    "请输入有效的 YouTube 频道 ID、@handle 或频道地址。": "Enter a valid YouTube channel ID, @handle, or channel URL.", "该来源地址已存在。": "This source URL is already in use.",
    "（只对当前授权用户生效；未选择时不转发任何类型）": "(Applies only to authorized users; no types are forwarded when none are selected)",
    "关键词/话题 ": "Keywords/topics ", "关键词筛选 ": "Keyword filter ", "用户或账号已变化，请重新打开内容筛选。": "The user or account has changed. Reopen the content filters.",
    "该来源已变化，请重新打开内容筛选。": "This source has changed. Reopen the content filters.", "删除 Bot 配置": "Delete Bot configuration",
    "从当前编辑列表删除这个 Bot？保存后生效。": "Remove this Bot from the current list? The change takes effect when saved.",
    "无法读取当前 QQ Bot 配置": "Could not read the current QQ Bot settings", "AppID 不能为空": "AppID cannot be empty",
    "保存 QQ Bot 配置失败": "Could not save QQ Bot settings", "配置已保存": "Configuration saved",
    "配置已保存，但机器人重启失败，请稍后手动重启": "Configuration saved, but the bot could not restart. Restart it manually later.",
    "配置详情：": "Configuration details: ", "当前配置": "Current configuration", "模型优先级（可用 ": "Model priority (available ", " · 失败 ": " · failed ", " · 共 ": " · total ",
    "正在检测全部 API（": "Testing all APIs (", "无法读取 TMT 配置状态": "Could not read TMT configuration status", "TMT SecretId / SecretKey 已配置。": "TMT SecretId / SecretKey are configured.",
    "TMT 密钥尚未完整配置，请填写 SecretId 和 SecretKey。": "TMT credentials are incomplete. Enter the SecretId and SecretKey.", "请先新增或选择一个 AI 配置": "Add or select an AI configuration first.",
    "配置名称不能为空": "Configuration name cannot be empty", "API 密钥环境变量名不能为空": "API key environment variable name cannot be empty",
    "配置「": "Configuration “", "」的 API 密钥环境变量名格式不正确": "” has an invalid API key environment variable name.",
    "多个配置使用了同一密钥环境变量，但填写了不同密钥；请为它们设置不同的环境变量名": "Multiple configurations use the same API key environment variable with different keys. Assign each a different variable name.",
    "保存腾讯 TMT 密钥失败": "Could not save Tencent TMT credentials", "保存 AI API 密钥失败": "Could not save AI API credentials",
    "翻译配置已保存，但机器人重启失败，请稍后手动重启": "Translation settings were saved, but the bot could not restart. Restart it manually later.",
    "无法读取当前 Discord Bot 配置": "Could not read the current Discord Bot settings", "保存 Discord Bot 配置失败": "Could not save Discord Bot settings",
    "正在读取 Windows 系统代理…": "Reading the Windows system proxy…", "读取系统代理失败，请检查 Clash Verge 状态。": "Could not read the system proxy. Check the Clash Verge status.",
    "已填入全部 ": "Filled in all ", " 项代理，正在检测连接…": " proxy entries. Testing connections…", "部分代理地址已修改，请检测修改后的地址。": "Some proxy URLs changed. Test the updated URLs.",
    "全部 ": "All ", " 项连接检测通过。点击「保存并重启机器人」应用设置。": " connections passed. Click “Save and restart bot” to apply the settings.",
    " 项代理，": " proxies, ", " 项检测通过。请查看各行结果。": " passed. Check the results in each row.", "保存代理设置失败": "Could not save proxy settings",
    "代理设置已保存": "Proxy settings saved", "机器人重启失败；代理设置将在机器人下次启动时生效，请稍后手动重启。": "The bot could not restart. Proxy settings will take effect the next time it starts. Restart it manually later.",
    "当前无附加说明。": "No additional details.", "删除翻译配置": "Delete translation configuration", "删除当前翻译配置及其密钥草稿？保存后生效。": "Delete this translation configuration and its key draft? The change takes effect when saved.",
    "确定删除转发组「": "Delete forwarding group “", "」？成员关系会移除，但": "”? Its memberships will be removed, but ", "来源和群": "sources and groups", "群": "groups", "频道和群": "channels and groups", "本身不会删除。": " themselves will not be deleted.",
    "删除用户": "Delete user", "确定要删除用户「": "Delete user “", "」吗？": "”?",
    "配置向导 · 个人 QQ": "Setup wizard · Personal QQ", "个人 QQ 配置": "Personal QQ settings", "打开外部页面：": "Open external page: ",
    "删除 Steam 来源": "Delete Steam source", "确定从 Steam 配置和所有转发组中删除「": "Remove “ from Steam settings and all forwarding groups?",
    "未命名来源": "Untitled source", "AppID 或 Steam 游戏地址": "AppID or Steam game URL", "开发商或发行商主页地址": "Developer or publisher page URL",
    "注册 Steam 来源": "Register Steam source", "（已暂停）": " (Paused)", "确定删除转发组「": "Delete forwarding group “",
    "」？来源和 QQ 群本身不会删除。": "”? Sources and QQ groups will not be deleted.", "拖拽排序": "Drag to reorder", "允许 ": "Allow ", " 参与轮询与发送": " in polling and delivery",
    "打开 Steam 来源": "Open Steam source", "编辑名称与来源地址": "Edit name and source URL", "其他地区（": "Other region (",
    "Steam 来源或转发组已在其他位置更改；草稿仍保留。覆盖保存会替换远端的 Steam 来源和转发组。": "Steam sources or forwarding groups changed elsewhere. Your draft is preserved. Overwrite replaces the remote Steam sources and forwarding groups.",
    "覆盖保存": "Overwrite and save", "Steam 投递保护": "Steam delivery protection", "重新加载 Steam 设置": "Reload Steam settings",
    "将放弃尚未保存的 Steam 来源和转发组修改。": "Unsaved Steam source and forwarding group changes will be discarded.",
    "还未新增来源，请先「注册来源」，再加入当前转发组。": "No sources yet. Register a source, then add it to this forwarding group.",
    "完成": "Done", "下一步": "Next", "确认并启用": "Confirm and enable", "稍后验证": "Verify later", "稍后配置": "Set up later", "欢迎使用 WRelay": "Welcome to WRelay",
    "授权操作用户": "Authorize user", "确认授权“": "Authorize “", "”使用私聊转发和管理信息查询？": "” to use private-chat forwarding and read-only management queries?",
    "重新开始配置向导": "Restart setup wizard", "将清除当前向导进度，从用途选择重新开始。已保存的账号和转发配置会保留。": "This clears the wizard progress and returns to purpose selection. Saved accounts and forwarding settings are kept.",
    "跟随步骤，完成你的第一条转发": "Follow the steps to set up your first forward", "重新开始": "Start over", "上一步": "Back",
    "安装协议端并登录 QQ": "Install the client and sign in to QQ", "在本机安装并启动 NapCat 或 SnowLuma，按其指引登录要使用的个人 QQ。WRelay 不会安装协议端或代为登录。": "Install and start NapCat or SnowLuma on this computer, then follow its instructions to sign in to the personal QQ account. WRelay does not install the client or sign in for you.",
    "完成登录后，保持协议端运行并点击下一步。": "After signing in, keep the client running and click Next.", "连接 WRelay": "Connect to WRelay",
    "打开「个人 QQ 配置」，点击「添加连接」。填写账号名称、实际登录的 QQ 号，选择 NapCat 或 SnowLuma。自行设置一段 16–256 位、不含空格的访问令牌，启用连接并保存。": "Open Personal QQ settings and click Add connection. Enter an account name and the QQ number you signed in with, then choose NapCat or SnowLuma. Create an access token with 16–256 characters and no spaces, enable the connection, and save.",
    "点击「启动机器人」。打开协议端的管理页面，在网络配置中添加 OneBot v11 反向 WebSocket：NapCat 选择「WebSocket 客户端」，SnowLuma 选择「反向 WebSocket」。填入下方地址和刚才设置的相同令牌，启用并保存。": "Click Start bot. In the client’s admin page, add a OneBot v11 reverse WebSocket under network settings. Choose WebSocket Client in NapCat or Reverse WebSocket in SnowLuma. Enter the address below and the same token, then enable and save it.",
    "地址仅供同一台电脑使用；协议端和 WRelay 中填写的令牌必须一致。": "This address is for this computer only. The token must match in the client and WRelay.",
    "检查连接并添加接收群": "Check the connection and add recipient groups", "尚未添加个人 QQ 连接。": "No personal QQ connections have been added.",
    "显示已连接后，在「个人 QQ 配置」中点击该账号的「接收群」，选择要接收消息的群；再到对应链路页面配置来源和转发组。": "When the account shows Connected, open its Recipient groups in Personal QQ settings and choose the groups to receive messages. Then configure sources and forwarding groups on the relevant route page.",
    "你想把什么内容发送到 QQ？": "What would you like to send to QQ?", "先完成一种用途，之后可以随时从设置中再次打开向导。": "Set up one route first. You can reopen this wizard from Settings at any time.",
    "连接个人 QQ": "Connect personal QQ", "通过 NapCat 或 SnowLuma 接收消息": "Receive messages through NapCat or SnowLuma", "选择接收账号": "Choose a recipient account", "已配置 QQ 账号": "Configured QQ accounts",
    "请先通过个人 QQ 配置连接 NapCat 或 SnowLuma。": "Connect NapCat or SnowLuma in Personal QQ settings first.",
    "在 Discord 开发者平台创建 Bot，开启 Message Content Intent，邀请其进入来源服务器，并授予查看频道和读取历史消息权限。": "Create a Bot in the Discord Developer Portal, enable Message Content Intent, invite it to the source server, and grant permission to view channels and read message history.",
    "Discord 开发者平台 ↗": "Discord Developer Portal ↗", "保存新 Token 后需要启动或重启机器人；重启会短暂中断现有转发。": "Start or restart the bot after saving a new token. Restarting briefly interrupts current forwarding.",
    "连接需要的机器人账号": "Connect the required bot accounts", "在 QQ 开放平台创建官方机器人，取得 AppID 和 AppSecret，并按平台要求开通群聊／私聊能力。已有账号可直接选用。保存账号不会立即重启。": "Create an official bot on the QQ Open Platform, obtain its AppID and AppSecret, and enable group/private chat as required. You can select an existing account. Saving does not restart the bot.",
    "QQ 开放平台 ↗": "QQ Open Platform ↗", "QQ AppSecret（已有账号留空保留）": "QQ AppSecret (leave blank to keep the saved value)",
    "在 Discord 开发者平台创建 Bot，开启 Message Content Intent，并邀请进入来源服务器，授予查看频道和读取历史消息的权限。本机须能访问 Discord；可在 .env.prod 设置 Discord 专用 DISCORD_PROXY，或使用可用的系统虚拟网卡（TUN）路由。": "Create a Bot in the Discord Developer Portal, enable Message Content Intent, invite it to the source server, and grant permission to view channels and read message history. This computer must be able to reach Discord. Set DISCORD_PROXY in .env.prod or use a system VPN adapter (TUN) if needed.",
    "启动或重启会作用于整个机器人进程，现有转发也会短暂重连。连接可能需要数秒；未连接时请核对凭据、平台权限和网络，再刷新。": "Starting or restarting affects the whole bot process and briefly reconnects current forwards. Connection can take a few seconds. If it remains disconnected, check credentials, platform permissions, and network, then refresh.",
    "个人 QQ 接收账号": "Personal QQ recipient account", "自动投递无需授权操作用户，可继续选择接收群。": "Automatic delivery does not require an authorized operator. Continue to choose recipient groups.",
    "确认谁可以操作机器人": "Choose who can operate the bot", "新增接收群需要一位已授权用户提交申请。让该用户先私聊机器人发送下方命令，然后刷新列表。": "A new recipient group requires an application from an authorized user. Ask them to send the command below to the bot in a private chat, then refresh the list.",
    "审核只登记身份；点击授权后，该用户可以使用私聊转发及管理信息查询。请只授权可信用户。已有接收群的自动转发可跳过本步。": "Reviewing registers the identity only. After you authorize the user, they can forward messages in private chat and use read-only management queries. Authorize trusted users only. Skip this step if recipient groups already exist.",
    "选择接收消息的 QQ 群": "Choose QQ groups to receive messages", "在个人 QQ 配置中点击该账号的「接收群」并添加目标群，然后刷新列表并勾选。": "In Personal QQ settings, open Recipient groups for this account and add the target groups. Then refresh and select them.",
    "把当前机器人加入目标群，由上一步已授权用户在群内 @机器人，发送以下命令。刷新后审核，再勾选接收群。": "Add the bot to the target group. Ask an authorized user from the previous step to mention the bot in the group and send the command below. Refresh, review the request, then select the recipient group.",
    "群需要具备平台允许的消息接收权限。这里只列出当前机器人登记的群；审核不会自动启用，最后确认时才启用所选群。": "Groups must have permission to receive messages on the platform. Only groups registered to this bot are listed. Review does not enable them; selected groups are enabled after final confirmation.",
    "还没有接收群，请先添加后刷新。": "No recipient groups yet. Add groups and refresh.", "确认这次配置": "Confirm this setup", "确认后会启用所选来源和接收群，并保存转发关系。已有筛选条件继续生效；启用已登记来源或群也可能使其他包含它的转发组恢复投递。": "This enables the selected sources and recipient groups and saves their forwarding routes. Existing filters remain in effect. Enabling a registered source or group may also resume delivery in other forwarding groups that contain it.",
    "私聊用户可选择所有已启用的接收群，本次勾选不构成独立的用户权限范围。不会创建群聊自动转发。": "Private-chat users can choose any enabled recipient group. This selection does not create a separate permission scope and does not enable automatic group forwarding.",
    "配置已保存，接下来验证投递": "Setup saved. Now verify delivery", "点击“完成”可进入对应页面，稍后继续查看消息追踪。测试内容由你主动发送，向导不会自动向群发消息。": "Click Done to open the relevant page. You can review the message trace later. Send a test message yourself; the wizard does not send messages to groups.",
    "授权此用户": "Authorize this user", "审核通过": "Approve", "通过私聊手动转发": "Forward manually in a private chat",
    "授权用户先发送 ": "Ask an authorized user to send ", " 查看群，再发送 ": " to list groups, then send ", " 选择目标，下一条文字会转发到该群。纯文字转发不需要 Discord 账号；抓取 Discord 消息链接仍需另行配置 Discord。": " to choose a target. The next text message will be forwarded to that group. Plain text forwarding does not require a Discord account; retrieving Discord message links still requires Discord setup.",
    "选择要转发的内容": "Choose what to forward", "已登记的来源": "Registered sources", "可读取的频道": "Readable channels",
    "没有找到频道时，确认机器人已加入服务器，具有查看频道、读取历史消息权限，并已开启 Message Content Intent。": "If no channels appear, make sure the bot has joined the server, can view channels and read message history, and has Message Content Intent enabled.",
    "需要一个已运行且可从本机访问的 RSSHub 服务。只填写地址不会安装服务；没有服务时可稍后继续。Bilibili 标签／关键词可能需要 RSSHub 配置 Cookie 或浏览器支持。": "You need a running RSSHub service that this computer can reach. Entering an address does not install the service, so you can continue and configure it later. Bilibili tags and keywords may require RSSHub cookies or browser support.",
    "RSSHub 使用说明 ↗": "RSSHub documentation ↗", "删除个人 QQ 连接": "Delete personal QQ connection", "从当前编辑列表删除这个连接？保存后生效。": "Remove this connection from the current list? The change takes effect when saved.",
    "处理待确认投递": "Resolve pending delivery", "允许再次发送这部分内容？若群内已收到，重试可能造成重复。": "Allow this content to be sent again? If the group already received it, retrying may create a duplicate.",
    "确认群内已经收到这部分内容？确认后将跳过重发。": "Confirm that the group received this content? It will not be sent again.",
    "QQ 号": "QQ number", "协议端": "Client", "访问令牌（留空保留已保存令牌）": "Access token (leave blank to keep the saved token)",
    "确认已送达": "Confirm delivered", "允许重试": "Allow retry", "自动滚动": "Auto-scroll",
  });

  Object.assign(englishText, {
    "总览": "Overview", "设置": "Settings", "查看各转发链路与机器人运行状态": "View all forwarding routes and bot status",
    "管理 X 来源、接收群与转发组": "Manage X sources, recipient groups, and forwarding groups",
    "管理 Bilibili 来源、接收群与转发组": "Manage Bilibili sources, recipient groups, and forwarding groups",
    "管理 YouTube 频道、接收群与转发组": "Manage YouTube channels, recipient groups, and forwarding groups",
    "管理 Steam 来源、接收群与转发组": "Manage Steam sources, recipient groups, and forwarding groups",
    "管理授权用户的手动转发目标": "Manage manual forwarding targets for authorized users",
    "应用偏好、连接与维护": "Preferences, connections, and maintenance",
    "Discord来源": "Discord sources", "X来源": "X sources", "Bilibili来源": "Bilibili sources",
    "YouTube来源": "YouTube sources", "Steam来源": "Steam sources", "QQ接收群": "QQ recipient groups",
    "QQ授权用户（当前保留）": "Authorized QQ users (kept from current settings)",
    "：无（0个）": ": None (0)", "（1个）": " (1)", "等": " and ", "个": " more",
    "（未匹配": " (unmatched ", "个，相关转发组将暂停）": "; related forwarding groups will be paused)",
    "消息 ": "Message ", "：选择转发组": ": Choose forwarding groups", " 个群": " groups",
    "来源类型": "Source type", "名称（可留空）": "Name (optional)", "投递内容": "Content to deliver",
    "折扣附加条件": "Additional discount filters", "折扣包含 DLC": "Include DLC discounts",
    "折扣包含捆绑包": "Include bundle discounts", "翻译": "Translation", "启用翻译": "Enable translation",
    "保留原文": "Keep original text", "新闻来源筛选（feed 名称，逗号分隔；留空接收全部）": "News source filter (comma-separated feed names; leave blank for all)",
    "开发商 / 发行商": "Developer / publisher", "游戏": "Game", "暂停": "Paused",
    "未命名转发组": "Unnamed forwarding group", "未命名来源": "Unnamed source",
    "还未新增群，请加入一个 QQ 接收群。": "No groups yet. Add a QQ recipient group.",
    "最短发送间隔": "Minimum send interval", "每小时发送上限": "Hourly delivery limit", "待发送数量上限": "Maximum queued deliveries",
    "此窗口单独保存投递保护参数；来源和转发组修改后会自动保存。": "Delivery protection settings are saved here. Source and forwarding group changes are saved automatically.",
    "查看 X 来源、接收群与转发组": "Manage X sources, recipient groups, and forwarding groups",
    "应用偏好、连接与维护": "Preferences, connections, and maintenance", "管理频道、接收群与转发组": "Manage channels, recipient groups, and forwarding groups",
    "已连接": "Connected", "未连接": "Disconnected", "无": "None", "条": "items",
    "当前 QQ 机器人：": "Current QQ bot: ", "；Discord：": "; Discord: ", " · 已启用": " · Enabled", " · 待启用": " · Pending",
    "地址暂不可用，请刷新": "Address unavailable. Refresh and try again.", "添加新的来源": "Add a new source",
    "填写新的官方账号": "Enter a new official account", "填写新的账号": "Enter a new account", "个人 QQ · ": "Personal QQ · ",
    "先点击扫描频道": "Scan channels first", "游戏": "Game", "UP 主投稿": "Creator uploads", "标签": "Tag", "关键词": "Keyword",
    "等待 QQ 连接": "Waiting for QQ connection", "等待轮询启动": "Waiting for polling to start", "等待 RSSHub 启动": "Waiting for RSSHub to start",
    "等待 RSSHub 启动 · QQ 未连接": "Waiting for RSSHub · QQ disconnected", "RSS 正常 · QQ 未连接": "RSS is healthy · QQ disconnected",
    "RSSHub 请求失败 · QQ 未连接": "RSSHub request failed · QQ disconnected", "YouTube 正常 · QQ 未连接": "YouTube is healthy · QQ disconnected",
    "YouTube 请求失败 · QQ 未连接": "YouTube request failed · QQ disconnected", "RSSHub 请求失败": "RSSHub request failed", "YouTube 请求失败": "YouTube request failed",
    "X 请求失败，请检查来源与网络。": "X request failed. Check the source and network.", "Bilibili 请求失败，请检查来源与网络。": "Bilibili request failed. Check the source and network.",
    "状态读取失败，请稍后重试。": "Could not read status. Try again later.", "账号配置异常，请检查配置并重启机器人。": "Account settings error. Check the configuration and restart the bot.",
    "投递队列异常，请检查维护与备份。": "Delivery queue error. Check maintenance and backups.", "RSS 内容格式异常，请检查来源地址。": "Invalid RSS format. Check the source URL.",
    "请求受限；稍后重试。": "Request limit reached. Try again later.", "RSS 失败；可配置 API Key。": "RSS failed. You can configure an API key.",
    "请求失败；检查频道或 API Key。": "Request failed. Check the channel or API key.", "网络失败；检查代理。": "Network error. Check the proxy.",
    "RSS 失败；可试 API Key。": "RSS failed. Try using an API key.", "请求失败；检查 Key/配额。": "Request failed. Check the key and quota.",
    "来源请求失败，请检查 RSSHub 地址与网络。": "Source request failed. Check the RSSHub URL and network.",
    "状态接口不可用，请检查机器人连接。": "Status service unavailable. Check the bot connection.", "检查失败，请查看运行日志。": "Check failed. See the runtime log.",
    "未运行": "Not running", "账号配置读取失败": "Could not load account settings", "状态不可用": "Status unavailable",
    "投递保护异常": "Delivery protection error", "RSS 解析失败": "RSS parse error", "运行中": "Running", "RSSHub 请求失败": "RSSHub request failed",
    "无启用来源": "No enabled sources", "请求异常": "Request error", "解析异常": "Parse error", "配置异常": "Configuration error", "队列异常": "Queue error", "原因": "Reason",
    "正在检查频道": "Checking channels", "已完成 ": "Completed ", " 个频道": " channels", "检查失败 ": "Failed checks: ", " 个": " items",
    "正常": "Healthy", "请求失败": "Request failed", "检查结束": "Check finished", "未命名频道": "Unnamed channel", "还有 ": "Another ", " 个频道已完成": " channels completed",
    "等待首次检查结果": "Waiting for the first check", "部分来源失败": "Some sources failed", "正在检查": "Checking", "正在首次检查": "Running first check",
    "已检查 ": "Checked ", " 个游戏": " games", "等待首次检查": "Waiting for the first check", "Steam 游戏与商店监控": "Steam game and store monitoring",
    "管理 Bilibili 来源、接收群与转发组": "Manage Bilibili sources, recipient groups, and forwarding groups",
  });

  Object.assign(englishText, {
    "Discord 频道消息": "Discord channel messages", "X 账号动态": "X account posts", "Bilibili 投稿": "Bilibili uploads",
    "YouTube 频道更新": "YouTube channel updates", "Steam 游戏动态": "Steam game updates", "QQ 授权私聊转发": "Manual QQ forwarding by authorized users",
    "把可读取的频道消息发送到 QQ 群": "Send readable channel messages to QQ groups", "通过 RSSHub 订阅账号动态": "Subscribe to account posts through RSSHub",
    "通过 RSSHub 订阅 UP 主、标签或关键词": "Subscribe to creator uploads, tags, or keywords through RSSHub",
    "订阅频道发布的视频": "Subscribe to videos published by a channel", "订阅游戏或开发商动态": "Subscribe to game or developer updates",
    "由授权用户私聊机器人，手动选择群并发送文字": "Let authorized users choose a group and send text through a private chat",
    "用途": "Purpose", "账号": "Account", "授权用户": "Authorized users", "接收群": "Recipient groups",
    "内容来源": "Content source", "确认启用": "Confirm and enable", "验证结果": "Verification result",
    "安装并登录": "Install and sign in", "配置连接": "Configure the connection", "验证并选择接收群": "Verify and choose recipient groups",
    "配置向导 · ": "Setup wizard · ", "已停用": "Disabled", "未命名": "Unnamed",
  });

  Object.assign(englishText, {
    "游戏公告": "Game announcements", "游戏新闻": "Game news", "游戏折扣": "Game discounts",
    "新公开商店页面": "New store pages", "抢先体验开售": "Early Access opens", "正式发售": "Full release",
    "抢先体验转正式版": "Early Access to full release", "Steam 请求失败，请检查来源与网络。": "Steam request failed. Check the source and network.",
    "Steam 检查失败，请查看运行日志。": "Steam check failed. See the runtime log.",
    "当前没有已注册": "No registered ", "完成登录后，保持协议端运行并点击下一步。": "After signing in, keep the client running and click Next.",
    "配置已保存，接下来验证投递": "Setup saved. Now verify delivery", "游戏默认监控公告、新闻和折扣；开发商／发行商默认监控折扣及发行状态。": "Games monitor announcements, news, and discounts by default; developers and publishers monitor discounts and release status.",
    "仅支持频道来源；YouTube Data API Key 可选。": "Channel sources only; a YouTube Data API key is optional.",
    "向导检查地址格式，保存后可在链路页面查看实际连接状态。": "The wizard checks the address format. View connection status on the route page after saving.",
    "等待所选来源发布新内容。首次轮询只建立基线；之后的新内容才会转发，可在对应功能页查看轮询状态。": "Wait for new content from the selected source. The first poll sets a baseline; only later content is forwarded. Check polling status on the route page.",
    "请在所选 Discord 频道发送一条符合当前筛选条件的新消息，再到所选 QQ 群确认收到。": "Post a new message that matches the current filters in the selected Discord channel, then check the selected QQ group.",
  });

  Object.assign(englishText, {
    "请选择有效的自动备份": "Select a valid automatic backup.", "连接状态待恢复": "Waiting for connection status to return",
    "Discord → 当前 QQ Bot": "Discord → current QQ Bot", "当前 QQ Bot": "Current QQ Bot",
    "Discord · 当前 QQ Bot": "Discord · current QQ Bot", "授权手动转发": "Manual forwarding by authorized users",
    "悬停或聚焦预览": "Hover or focus to preview", "编辑用户资料": "Edit user profile",
    "请填写数字，或留空。": "Enter a number or leave blank.", "超出时": "When the limit is exceeded",
    "Bilibili 转发保护": "Bilibili delivery protection", "YouTube 转发保护": "YouTube delivery protection", "X 投递保护": "X delivery protection",
    "按申请识别码筛选": "Filter by request ID", "选择转发链路": "Choose a forwarding route",
    "频道中文备注": "Chinese channel note", "账号中文备注": "Chinese account note", "来源名称": "Source name", "来源已发生变化，请关闭窗口后重新编辑。": "The sources changed. Close this window and edit them again.", "导出备份": "Export backup",
    "帮助": "Help", "说明": "details", " 接收转发": " Receive forwards",
    "请至少选择一位已明确授权的用户": "Select at least one explicitly authorized user.",
  });

  Object.assign(englishText, {
    "月": "month", " 号": " day", "上次轮询 ": "Last poll ", "订阅源 ": "Feeds ",
    "发现 ": "Discovered ", "发送 ": "Sent ", "积压 ": "Queued ", "申请识别码：": "Request ID: ",
    "QQ 机器人：": "QQ bot: ", "已授权 · ": "Authorized · ", "已审核，尚未授权 · ": "Reviewed, not authorized · ",
    "待审核 · 识别码 ": "Pending review · request ID ",
  });

  Object.assign(englishText, {
    "YouTube（暂不支持手动转发）": "YouTube (manual forwarding unavailable)",
    "准备下载…": "Preparing download…", "正在校验安装包…": "Verifying installer…",
    "正在启动安装程序…": "Launching installer…", "安装程序已启动": "Installer started", "正在更新…": "Updating…", "更新中…": "Updating…",
    "更新中 ": "Updating ", "准备中…": "Preparing…", "检查中…": "Checking…", "立即更新": "Update now",
    "无法同步桌面语言偏好": "Could not sync the desktop language preference",
  });

  Object.assign(englishText, {
    "备注名称（可留空）": "Remark (optional)", "Discord 频道 ID 或链接": "Discord channel ID or URL",
    "X 账号或来源地址": "X account or source URL", "UP 主 UID": "Creator UID",
    "标签名": "Tag name", "标签名称": "Tag name", "搜索关键词": "Search keyword",
    "YouTube 频道 ID、@handle 或地址": "YouTube channel ID, @handle, or URL",
    "X 账号": "X account", "显示名称（可选）": "Display name (optional)",
    "QQ 群号": "QQ group number", "QQ群号": "QQ group number", "QQ 账号": "QQ account",
    "每小时最多": "Maximum per hour", "每个来源积压上限": "Backlog limit per source",
    "保留最新、跳过旧投稿": "Keep latest; skip older posts", "保留最旧、跳过新投稿": "Keep oldest; skip newer posts",
    "保留最新、跳过旧视频": "Keep latest; skip older videos", "保留最旧、跳过新视频": "Keep oldest; skip newer videos",
    "保留最新、跳过旧推文": "Keep latest; skip older posts", "保留最旧、跳过新推文": "Keep oldest; skip newer posts",
    "文字": "Text", "图片": "Images", "语音": "Audio", "文件": "Files", "链接": "Links",
    "表情": "Stickers", "原创": "Original posts", "转发": "Reposts", "引用": "Quotes",
    "专栏": "Articles", "动态": "Posts", "选择消息组接收群": "Select message group recipients",
    "全部可读频道": "All readable channels", "：选择目标群": ": Select recipient groups", "消息 ": "Message ",
    "启用此配置": "Enable this entry", "删除此配置": "Delete this entry", "留空保留原密钥": "Leave blank to keep the saved key",
    "删除此 Bot": "Delete this bot", "至少保留一个 Bot": "At least one bot is required",
    "（已配置，留空保留）": "(configured; leave blank to keep)",
    "QQ AppSecret（已有账号留空保留）": "QQ AppSecret (leave blank to keep the saved account)",
    "周一": "Monday", "周二": "Tuesday", "周三": "Wednesday", "周四": "Thursday",
    "周五": "Friday", "周六": "Saturday", "周日": "Sunday",
  });

  Object.assign(englishText, {
    "消息标题": "Message title", "公告与新闻": "Announcements and news", "折扣": "Discounts", "发行动态": "Release updates",
    "展开分类": "Expand category", "折叠分类": "Collapse category",
    "导出或导入当前所选账号的配置": "Export or import the selected account configuration",
    "筛选": "Filter", "编辑": "Edit", "删除": "Delete", " 上游状态详情": " upstream status details",
  });

  const traditionalPhrases = [
    ["用戶名", "使用者名稱"], ["用户名", "使用者名稱"], ["用户", "使用者"], ["备注", "備註"], ["账号", "帳號"],
    ["消息", "訊息"], ["视频", "影片"], ["软件", "軟體"], ["默认", "預設"], ["设置", "設定"],
    ["配置", "設定"], ["搜索", "搜尋"], ["文件", "檔案"], ["链接", "連結"], ["网络", "網路"],
    ["服务器", "伺服器"], ["桌面端", "桌面版"], ["托盘", "系統匣"], ["恢复", "還原"],
  ];

  function readLanguage() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return SUPPORTED.has(saved) ? saved : "zh-CN";
    } catch (error) { return "zh-CN"; }
  }

  let language = readLanguage();

  function translateSource(text) {
    if (language === "en") return englishText[text] || text;
    if (language !== "zh-TW") return text;
    const characterMap = window.WRELAY_TRADITIONAL_MAP || {};
    let translated = text;
    traditionalPhrases.forEach(([simplified, traditional]) => {
      translated = translated.replaceAll(simplified, traditional);
    });
    return Array.from(translated, character => characterMap[character] || character).join("");
  }

  const englishTextKeys = Object.keys(englishText).sort((a, b) => b.length - a.length);
  const textBindings = new Map();
  const attributeBindings = new Map();

  function escapeMarkup(value) {
    return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function decorateMarkup(markup) {
    let result = String(markup);
    result = result.replace(/\b(title|aria-label|placeholder)=(\"|')([^\"']*)\2/gi, (attribute, name, quote, value) => {
      if (!/[\u3400-\u9fff]/.test(value) || value.includes("&")) return attribute;
      const key = "data-i18n-" + name.toLowerCase().replace("aria-label", "aria-label");
      return name + "=" + quote + escapeMarkup(t(value)) + quote + " " + key + "=" + quote + escapeMarkup(value) + quote;
    });
    return result.split(/(<[^>]*>)/g).map(part => {
      if (!part || part[0] === "<" || !/[\u3400-\u9fff]/.test(part) || part.includes("&")) return part;
      return '<span data-i18n-text="' + escapeMarkup(part) + '">' + escapeMarkup(t(part)) + "</span>";
    }).join("");
  }

  function bindText(element, render) {
    if (!element) return;
    textBindings.set(element, render);
    element.textContent = render();
  }

  function bindAttribute(element, name, render) {
    if (!element) return;
    let bindings = attributeBindings.get(element);
    if (!bindings) attributeBindings.set(element, bindings = new Map());
    bindings.set(name, render);
    element.setAttribute(name, render());
  }

  function refreshBindings() {
    textBindings.forEach((render, element) => {
      if (!element.isConnected) { textBindings.delete(element); return; }
      try { element.textContent = render(); } catch (error) {}
    });
    attributeBindings.forEach((bindings, element) => {
      if (!element.isConnected) { attributeBindings.delete(element); return; }
      bindings.forEach((render, name) => {
        try { element.setAttribute(name, render()); } catch (error) {}
      });
    });
  }

  function translateMarkup(text) {
    if (language === "zh-CN") return text;
    if (language === "zh-TW") return translateSource(text);
    let translated = text;
    englishTextKeys.forEach(source => { translated = translated.replaceAll(source, englishText[source]); });
    return translated;
  }

  function translateTemplate(strings, ...values) {
    let translated = "";
    strings.forEach((chunk, index) => {
      translated += translateMarkup(chunk);
      if (index < values.length) translated += values[index];
    });
    return translated;
  }

  function t(key, values) {
    let value;
    if (messages[language] && Object.prototype.hasOwnProperty.call(messages[language], key)) {
      value = messages[language][key];
    } else if (messages["zh-CN"] && Object.prototype.hasOwnProperty.call(messages["zh-CN"], key)) {
      value = messages["zh-CN"][key];
    } else {
      value = language === "en" && Object.prototype.hasOwnProperty.call(englishText, key)
        ? englishText[key]
        : translateMarkup(key);
    }
    if (values) Object.keys(values).forEach(name => { value = value.replaceAll("{" + name + "}", values[name]); });
    return value;
  }

  function exact(key) {
    const source = String(key == null ? "" : key);
    if (language === "zh-CN") return source;
    if (language === "en") return Object.prototype.hasOwnProperty.call(englishText, source) ? englishText[source] : source;
    return Object.prototype.hasOwnProperty.call(englishText, source) ? translateSource(source) : source;
  }

  function apply(userInitiated) {
    document.documentElement.lang = language;
    document.querySelectorAll("[data-i18n-text]").forEach(element => {
      const message = t(element.dataset.i18nText);
      if (element.textContent !== message) element.textContent = message;
    });
    document.querySelectorAll("[data-i18n]").forEach(element => {
      const message = t(element.dataset.i18n);
      if (element.textContent !== message) element.textContent = message;
    });
    document.querySelectorAll("[data-i18n-aria-label]").forEach(element => {
      element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel));
    });
    document.querySelectorAll("[data-i18n-title]").forEach(element => {
      element.setAttribute("title", t(element.dataset.i18nTitle));
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach(element => {
      element.setAttribute("placeholder", t(element.dataset.i18nPlaceholder));
    });
    refreshBindings();
    const select = document.getElementById("interfaceLanguage");
    if (select && select.value !== language) select.value = language;
    window.refreshWRelaySelectOptions?.(select);
    window.dispatchEvent(new CustomEvent("wrelay-language-change", {detail: {language, userInitiated: !!userInitiated}}));
    document.documentElement.classList.add("panel-styles-ready");
  }

  window.wrelayT = t;
  window.wrelayExact = exact;
  window.wrelayMarkup = decorateMarkup;
  window.wrelaySetText = bindText;
  window.wrelaySetAttribute = bindAttribute;
  window.wrelayTemplate = translateTemplate;
  window.wrelayLanguage = () => language;
  window.addEventListener("DOMContentLoaded", () => apply(false), {once: true});
  document.addEventListener("change", event => {
    if (event.target?.id !== "interfaceLanguage") return;
    const selected = event.target.value;
    if (!SUPPORTED.has(selected)) return;
    language = selected;
    try { localStorage.setItem(STORAGE_KEY, language); } catch (error) {}
    apply(true);
  });
})();
