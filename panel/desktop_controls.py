"""Desktop preferences and tray actions; no forwarding configuration is changed."""
import json
import os
import re
import threading

CLOSE_BEHAVIORS = ("tray", "exit", "ask")
UI_LANGUAGES = ("zh-CN", "zh-TW", "en")
_DESKTOP_TEXTS = {
    "WRelay · 机器人运行中": {"zh-TW": "WRelay · 機器人執行中", "en": "WRelay · Bot running"},
    "WRelay · 机器人已停止": {"zh-TW": "WRelay · 機器人已停止", "en": "WRelay · Bot stopped"},
    "WRelay · 连接异常": {"zh-TW": "WRelay · 連線異常", "en": "WRelay · Connection error"},
    "打开 WRelay": {"zh-TW": "打開 WRelay", "en": "Open WRelay"},
    "总览": {"zh-TW": "總覽", "en": "Overview"}, "设置": {"zh-TW": "設定", "en": "Settings"},
    "启动机器人": {"zh-TW": "啟動機器人", "en": "Start bot"}, "停止机器人": {"zh-TW": "停止機器人", "en": "Stop bot"},
    "重启机器人": {"zh-TW": "重新啟動機器人", "en": "Restart bot"},
    "退出桌面端（机器人继续运行）": {"zh-TW": "結束桌面版（機器人繼續執行）", "en": "Exit desktop app (bot keeps running)"},
    "退出桌面端": {"zh-TW": "結束桌面版", "en": "Exit desktop app"},
    "停止机器人并退出…": {"zh-TW": "停止機器人並結束…", "en": "Stop bot and exit…"},
    "退出桌面端并保持机器人停止": {"zh-TW": "結束桌面版並保持機器人停止", "en": "Exit desktop app and keep bot stopped"},
    "停止机器人并退出 WRelay？": {"zh-TW": "停止機器人並結束 WRelay？", "en": "Stop the bot and exit WRelay?"},
    "关闭 WRelay": {"zh-TW": "關閉 WRelay", "en": "Close WRelay"},
    "机器人将停止运行，所有转发服务都会中断。": {"zh-TW": "機器人將停止執行，所有轉發服務都會中斷。", "en": "The bot will stop and all forwarding services will be interrupted."},
    "请选择关闭方式。退出桌面端不会停止机器人。": {"zh-TW": "請選擇關閉方式。結束桌面版不會停止機器人。", "en": "Choose how to close WRelay. Exiting the desktop app does not stop the bot."},
    "取消": {"zh-TW": "取消", "en": "Cancel"}, "停止并退出": {"zh-TW": "停止並結束", "en": "Stop and exit"},
    "收起到托盘": {"zh-TW": "收起至系統匣", "en": "Minimize to tray"},
    "机器人尚未停止，桌面端保持打开。": {"zh-TW": "機器人尚未停止，桌面版保持開啟。", "en": "The bot is still running. WRelay will remain open."},
    "机器人操作失败": {"zh-TW": "機器人操作失敗", "en": "Bot action failed"},
    "WRelay 已在后台运行，但窗口不可用且自动恢复失败。请从系统托盘退出桌面端后再重试。": {
        "zh-TW": "WRelay 已在背景執行，但視窗無法使用且自動復原失敗。請從系統匣結束桌面版後再試。",
        "en": "WRelay is already running, but its window is unavailable and automatic recovery failed. Exit from the system tray and try again.",
    },
    "桌面程序启动失败：": {"zh-TW": "桌面程式啟動失敗：", "en": "Desktop startup failed: "},
    "桌面组件未安装：": {"zh-TW": "桌面元件尚未安裝：", "en": "Desktop components are not installed: "},
    "无法保存界面语言偏好：": {"zh-TW": "無法儲存介面語言偏好：", "en": "Could not save the desktop language preference: "},
    "无法关闭窗口：": {"zh-TW": "無法關閉視窗：", "en": "Could not close the window: "},
    "操作失败：": {"zh-TW": "操作失敗：", "en": "Action failed: "},
    "WRelay 机器人端口 ": {"zh-TW": "WRelay 機器人連接埠 ", "en": "WRelay bot port "},
    " 已被占用，请先停止其他版本的机器人。": {"zh-TW": " 已被占用，請先停止其他版本的機器人。", "en": " is already in use. Stop other bot instances first."},
    "桌面窗口启动失败：": {"zh-TW": "桌面視窗啟動失敗：", "en": "Desktop window startup failed: "},
    "请重新运行 install.bat 或安装最新版 WRelay。": {"zh-TW": "請重新執行 install.bat 或安裝最新版 WRelay。", "en": "Run install.bat again or install the latest version of WRelay."},
    "\n请确认已安装 WebView2 Runtime。": {"zh-TW": "\n請確認已安裝 WebView2 Runtime。", "en": "\nMake sure the WebView2 Runtime is installed."},
}


def desktop_text(value, language="zh-CN"):
    text = str(value or "")
    if language not in UI_LANGUAGES or language == "zh-CN":
        return text
    exact = _DESKTOP_TEXTS.get(text)
    if exact:
        return exact.get(language, text)
    for source in sorted(_DESKTOP_TEXTS, key=len, reverse=True):
        if source.endswith(("：", " ")) and text.startswith(source):
            text = _DESKTOP_TEXTS[source].get(language, source) + text[len(source):]
        if (source.startswith((" ", "\n")) or source == "请重新运行 install.bat 或安装最新版 WRelay。") and text.endswith(source):
            text = text[:-len(source)] + _DESKTOP_TEXTS[source].get(language, source)
    return text


class DesktopPreferences:
    def __init__(self, path):
        self.path = path
        self.lock = threading.Lock()
        try:
            with open(path, encoding="utf-8") as stream:
                data = json.load(stream)
            if not isinstance(data, dict):
                data = {}
        except (OSError, ValueError):
            data = {}
        value = data.get("close_behavior")
        self.close_behavior = value if value in CLOSE_BEHAVIORS else "tray"
        language = data.get("ui_language")
        self.ui_language = language if language in UI_LANGUAGES else "zh-CN"
        bot = data.get("last_qq_bot", "")
        self.last_qq_bot = bot if self._valid_bot(bot) else ""
        theme = data.get("window_theme")
        self.window_theme = theme if theme in ("light", "dark") else None

    @staticmethod
    def _valid_bot(value):
        return isinstance(value, str) and (not value or bool(re.fullmatch(
            r"(?:[1-9][0-9]{0,19}|personal:[1-9][0-9]{4,19})", value)))

    def get(self):
        with self.lock:
            return {"close_behavior": self.close_behavior, "last_qq_bot": self.last_qq_bot, "ui_language": self.ui_language}

    def _save(self, behavior, bot):
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        temporary = self.path + ".tmp"
        try:
            with open(temporary, "w", encoding="utf-8") as stream:
                data = {"close_behavior": behavior, "last_qq_bot": bot, "ui_language": self.ui_language}
                if self.window_theme is not None:
                    data["window_theme"] = self.window_theme
                json.dump(data, stream, ensure_ascii=False)
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temporary, self.path)
        finally:
            if os.path.exists(temporary):
                os.remove(temporary)
        self.close_behavior = behavior
        self.last_qq_bot = bot

    def set_close_behavior(self, value):
        if value not in CLOSE_BEHAVIORS:
            raise ValueError("未知的关闭窗口行为")
        with self.lock:
            self._save(value, self.last_qq_bot)
        return self.get()

    def set_ui_language(self, value):
        if value not in UI_LANGUAGES:
            raise ValueError("未知的界面语言")
        with self.lock:
            previous = self.ui_language
            self.ui_language = value
            try:
                self._save(self.close_behavior, self.last_qq_bot)
            except Exception:
                self.ui_language = previous
                raise
        return self.get()

    def set_last_qq_bot(self, value):
        if not self._valid_bot(value):
            raise ValueError("机器人账号标识无效")
        with self.lock:
            self._save(self.close_behavior, value)
        return self.get()

    def get_window_theme(self):
        with self.lock:
            return self.window_theme

    def set_window_theme(self, value):
        if value not in ("light", "dark"):
            raise ValueError("未知的窗口主题")
        with self.lock:
            if self.window_theme == value:
                return
            previous = self.window_theme
            self.window_theme = value
            try:
                self._save(self.close_behavior, self.last_qq_bot)
            except Exception:
                self.window_theme = previous
                raise


class DesktopControls:
    def __init__(self, preferences, status, health, bot_action, show, hide, quit_app, choose, error):
        self.preferences = preferences
        self.status = status
        self.health = health
        self.bot_action = bot_action
        self.show = show
        self.hide = hide
        self.quit_app = quit_app
        self.choose = choose
        self.error = error
        self.running = False
        self._status_text = "WRelay · 机器人已停止"
        self.tooltip = self.translate(self._status_text)
        self.busy = threading.Lock()
        self.closing = threading.Lock()
        self.finished = threading.Event()
        self.tray = None

    def refresh(self):
        running = bool(self.status().get("running"))
        status_text = "WRelay · 机器人运行中" if running else "WRelay · 机器人已停止"
        if running:
            health = self.health()
            if not isinstance(health, dict) or health.get("qq") is False or health.get("discord") is False:
                status_text = "WRelay · 连接异常"
        title = self.translate(status_text)
        changed = (running, title) != (self.running, self.tooltip)
        self.running, self.tooltip = running, title
        self._status_text = status_text
        if self.tray is not None and changed:
            self.tray.title = title
            self.tray.update_menu()

    def poll(self):
        while not self.finished.is_set():
            try:
                self.refresh()
            except Exception:
                self._status_text = "WRelay · 连接异常"
                self.tooltip = self.translate("WRelay · 连接异常")
                if self.tray is not None:
                    self.tray.title = self.tooltip
            self.finished.wait(3)

    def dispatch(self, action):
        threading.Thread(target=action, daemon=True).start()

    def quit(self):
        self.finished.set()
        self.quit_app()

    def translate(self, text):
        return desktop_text(text, self.preferences.get().get("ui_language", "zh-CN"))

    def refresh_language(self):
        self.tooltip = self.translate(self._status_text)
        if self.tray is not None:
            self.tray.title = self.tooltip
        if self.tray is not None:
            self.tray.update_menu()

    def close_window(self):
        if not self.closing.acquire(False):
            return
        try:
            behavior = self.preferences.get()["close_behavior"]
            if behavior == "ask":
                behavior = self.choose("close")
            if behavior == "tray":
                self.hide()
            elif behavior == "exit":
                self.quit()
        except Exception as exc:
            self.error("无法关闭窗口：%s" % exc)
        finally:
            self.closing.release()

    def run_action(self, action):
        if self.finished.is_set() or not self.busy.acquire(False):
            return
        try:
            if self.tray is not None:
                self.tray.update_menu()
            if action == "stop_exit":
                # Always confirm, including when a stale menu says the bot is stopped.
                if self.choose("stop_exit") != "stop_exit":
                    return
                result = self.bot_action("stop")
                if not result.get("ok") or self.status().get("running"):
                    self.error(result.get("msg") or "机器人尚未停止，桌面端保持打开。")
                    return
                self.quit()
            else:
                result = self.bot_action(action)
                if not result.get("ok"):
                    self.error(result.get("msg") or "机器人操作失败")
            if not self.finished.is_set():
                self.refresh()
        except Exception as exc:
            self.error("操作失败：%s" % exc)
        finally:
            self.busy.release()
            if self.tray is not None and not self.finished.is_set():
                self.tray.update_menu()


def build_tray_menu(pystray, controls):
    item, menu = pystray.MenuItem, pystray.Menu
    tr = controls.translate
    def action(name):
        return lambda icon, entry: controls.dispatch(lambda: controls.run_action(name))
    def navigate(page=None):
        return lambda icon, entry: controls.dispatch(lambda: controls.show(page))
    available = lambda entry: not controls.busy.locked() and not controls.finished.is_set()
    return menu(
        item(lambda entry: tr("WRelay · 机器人运行中" if controls.running else "WRelay · 机器人已停止"), None, enabled=False),
        menu.SEPARATOR,
        item(lambda entry: tr("打开 WRelay"), navigate(), default=True),
        item(lambda entry: tr("总览"), navigate("overview")),
        item(lambda entry: tr("设置"), navigate("settings")),
        menu.SEPARATOR,
        item(lambda entry: tr("启动机器人"), action("start"), visible=lambda entry: not controls.running, enabled=available),
        item(lambda entry: tr("停止机器人"), action("stop"), visible=lambda entry: controls.running, enabled=available),
        item(lambda entry: tr("重启机器人"), action("restart"), visible=lambda entry: controls.running, enabled=available),
        menu.SEPARATOR,
        item(lambda entry: tr("退出桌面端（机器人继续运行）" if controls.running else "退出桌面端"),
             lambda icon, entry: controls.dispatch(controls.quit), enabled=available),
        item(lambda entry: tr("停止机器人并退出…" if controls.running else "退出桌面端并保持机器人停止"),
             action("stop_exit"), enabled=available),
    )


class CustomTrayIcon:
    """Windows notification icon with a WRelay-styled floating action menu."""

    WIDTH = 328
    HEIGHT = 364

    def __init__(self, icon_path, controls, theme_getter):
        self.icon_path = icon_path
        self.controls = controls
        self.theme_getter = theme_getter
        self._host = None
        self._notify_icon = None
        self._icon_image = None
        self._popup = None
        self._status_label = None
        self._title_label = None
        self._buttons = {}
        self._separators = []
        self._full_popup_height = self.HEIGHT
        self._last_running = None
        self._title = controls.tooltip
        self._lock = threading.Lock()
        self._stopped = False
        self._colors = {}
        self._applied_theme = None

    @property
    def title(self):
        return self._title

    @title.setter
    def title(self, value):
        with self._lock:
            self._title = str(value or "WRelay")[:63]
        self._invoke(self._apply_shell_title)

    def initialize(self, host):
        """Create the icon on pywebview's WinForms UI thread."""
        if self._stopped or self._notify_icon is not None:
            return
        from System.Drawing import Icon
        from System.Windows.Forms import NotifyIcon

        self._host = host
        self._icon_image = Icon(self.icon_path)
        # Build and paint the menu before exposing the notification icon. The
        # first right-click must only show an already-rendered window.
        self._create_popup()
        self._prime_popup()
        self._refresh_popup()
        notify_icon = NotifyIcon()
        notify_icon.Icon = self._icon_image
        notify_icon.Text = self._title
        notify_icon.MouseClick += self._on_mouse_click
        notify_icon.MouseDoubleClick += self._on_mouse_double_click
        self._notify_icon = notify_icon
        notify_icon.Visible = True

    def _invoke(self, callback, wait=False):
        host = self._host
        if host is None or self._stopped:
            return
        try:
            from System import Action
            if host.IsDisposed or not host.IsHandleCreated:
                return
            if host.InvokeRequired:
                if wait:
                    host.Invoke(Action(callback))
                else:
                    host.BeginInvoke(Action(callback))
            else:
                callback()
        except Exception:
            # The main window can already be closing during desktop shutdown.
            pass

    def _apply_shell_title(self):
        if self._notify_icon is not None:
            self._notify_icon.Text = self._title

    def update_menu(self):
        self._invoke(self._refresh_popup)

    def stop(self):
        if self._stopped:
            return
        if self._host is None:
            self._stopped = True
            return
        if self._host.IsDisposed or not self._host.IsHandleCreated:
            self._dispose()
        else:
            self._invoke(self._dispose, wait=True)
        self._stopped = True

    def _dispose(self):
        self._hide_popup()
        if self._popup is not None and not self._popup.IsDisposed:
            self._popup.Dispose()
            self._popup = None
        if self._notify_icon is not None:
            self._notify_icon.Visible = False
            self._notify_icon.Dispose()
            self._notify_icon = None
        if self._icon_image is not None:
            self._icon_image.Dispose()
            self._icon_image = None

    def _on_mouse_click(self, _sender, event):
        from System.Windows.Forms import MouseButtons
        if event.Button == MouseButtons.Right:
            if self._popup is not None and self._popup.Visible:
                self._hide_popup()
            else:
                self._show_popup()

    def _on_mouse_double_click(self, _sender, event):
        from System.Windows.Forms import MouseButtons
        if event.Button == MouseButtons.Left:
            self._hide_popup()
            self.controls.dispatch(lambda: self.controls.show())

    def _show_popup(self):
        if self._stopped:
            return
        if self._popup is None or self._popup.IsDisposed:
            self._create_popup()
        self._refresh_popup()
        self._position_popup()
        self._popup.Show()
        self._popup.Refresh()
        self._popup.Update()
        self._popup.Activate()

    def _hide_popup(self):
        if self._popup is not None and not self._popup.IsDisposed:
            self._popup.Hide()

    def _position_popup(self):
        from System.Drawing import Point
        from System.Windows.Forms import Cursor, Screen
        cursor = Cursor.Position
        area = Screen.FromPoint(cursor).WorkingArea
        width, height = self._popup.Width, self._popup.Height
        x = max(area.Left + 4, min(cursor.X - width + 18, area.Right - width - 4))
        if cursor.Y > area.Top + area.Height // 2:
            y = cursor.Y - height - 8
        else:
            y = cursor.Y + 8
        y = max(area.Top + 4, min(y, area.Bottom - height - 4))
        self._popup.Location = Point(x, y)

    def _create_popup(self):
        from System.Drawing import ContentAlignment, Font, FontStyle, Point, Size
        from System.Windows.Forms import (
            Button, Cursors, FlatStyle, Form, FormBorderStyle,
            FormStartPosition, Label, Padding, Panel, Keys,
        )

        form = Form()
        form.FormBorderStyle = getattr(FormBorderStyle, "None")
        form.StartPosition = FormStartPosition.Manual
        form.ShowInTaskbar = False
        form.TopMost = True
        form.KeyPreview = True
        form.ClientSize = Size(self.WIDTH, self.HEIGHT)
        form.Padding = Padding(0)
        self._full_popup_height = form.ClientSize.Height

        self._title_label = Label()
        self._title_label.Text = "WRelay"
        self._title_label.Location = Point(14, 10)
        self._title_label.Size = Size(110, 28)
        self._title_label.Font = Font("Segoe UI", 10, FontStyle.Bold)
        self._title_label.TextAlign = ContentAlignment.MiddleLeft
        form.Controls.Add(self._title_label)

        self._status_label = Label()
        self._status_label.Location = Point(126, 10)
        self._status_label.Size = Size(self.WIDTH - 140, 28)
        self._status_label.Font = Font("Segoe UI", 9, FontStyle.Regular)
        self._status_label.TextAlign = ContentAlignment.MiddleRight
        self._status_label.AutoEllipsis = True
        form.Controls.Add(self._status_label)

        def add_separator(y):
            line = Panel()
            line.Location = Point(14, y)
            line.Size = Size(self.WIDTH - 28, 1)
            self._separators.append(line)
            form.Controls.Add(line)

        def add_button(key, label, y, callback, style="normal"):
            button = Button()
            label = self.controls.translate(label)
            button.Text = label
            button.AccessibleName = label
            button.Location = Point(12, y)
            button.Size = Size(self.WIDTH - 24, 34)
            button.Region = self._rounded_region(button.Width, button.Height, 7)
            button.FlatStyle = FlatStyle.Flat
            button.FlatAppearance.BorderSize = 0 if style == "primary" else 1
            button.TextAlign = ContentAlignment.MiddleLeft
            button.Padding = Padding(12, 0, 12, 0)
            button.AutoEllipsis = True
            button.UseVisualStyleBackColor = False
            button.Cursor = Cursors.Hand
            button.Tag = style
            button.Font = Font("Segoe UI", 10, FontStyle.Bold if style == "primary" else FontStyle.Regular)
            button.Click += lambda _sender, _event, action=callback: self._choose_action(action)
            self._buttons[key] = button
            form.Controls.Add(button)
            return button

        add_button("open", "打开 WRelay", 50,
                   lambda: self.controls.dispatch(lambda: self.controls.show()), "primary")
        add_button("overview", "总览", 92,
                   lambda: self.controls.dispatch(lambda: self.controls.show("overview")))
        add_button("settings", "设置", 134,
                   lambda: self.controls.dispatch(lambda: self.controls.show("settings")))
        add_separator(176)
        add_button("start", "启动机器人", 184,
                   lambda: self.controls.dispatch(lambda: self.controls.run_action("start")))
        add_button("stop", "停止机器人", 184,
                   lambda: self.controls.dispatch(lambda: self.controls.run_action("stop")))
        add_button("restart", "重启机器人", 226,
                   lambda: self.controls.dispatch(lambda: self.controls.run_action("restart")))
        add_separator(268)
        add_button("exit", "退出桌面端", 276,
                   lambda: self.controls.dispatch(self.controls.quit))
        add_button("stop_exit", "停止机器人并退出…", 318,
                   lambda: self.controls.dispatch(lambda: self.controls.run_action("stop_exit")), "danger")
        form.AcceptButton = self._buttons["open"]
        form.Deactivate += lambda _sender, _event: self._hide_popup()
        form.KeyDown += lambda _sender, event: self._hide_popup() if event.KeyCode == Keys.Escape else None
        form.Paint += self._paint_popup_border
        self._popup = form
        self._apply_popup_theme()

    def _prime_popup(self):
        """Create child handles and render once off-screen to avoid a blank first frame."""
        if self._popup is None or self._popup.IsDisposed:
            return
        from System.Drawing import Bitmap, Rectangle

        popup = self._popup
        popup.CreateControl()
        popup.PerformLayout()
        for control in (*self._separators, *self._buttons.values()):
            control.CreateControl()
        width, height = popup.ClientSize.Width, popup.ClientSize.Height
        bitmap = None
        try:
            bitmap = Bitmap(width, height)
            popup.DrawToBitmap(bitmap, Rectangle(0, 0, width, height))
        except Exception:
            # Some Windows graphics drivers cannot print a hidden borderless
            # form; the eagerly-created handles still remove click-time setup.
            pass
        finally:
            if bitmap is not None:
                bitmap.Dispose()

    def _choose_action(self, action):
        self._hide_popup()
        if not self.controls.finished.is_set():
            action()

    def _apply_popup_theme(self):
        if self._popup is None:
            return
        from System.Drawing import ColorTranslator
        theme = "light" if self.theme_getter() == "light" else "dark"
        if theme == self._applied_theme:
            return
        light = theme == "light"
        values = ({
            "background": "#ffffff", "border": "#dfe3ea", "foreground": "#23272e",
            "muted": "#5a6270", "button": "#f0f2f6", "button_border": "#dfe3ea",
            "hover": "#e7ebf3", "pressed": "#dbe2ee", "status": "#4a5fd4",
            "status_ok": "#1b7a45", "status_warn": "#8a5a00",
            "primary": "#dbe4ff", "primary_hover": "#cbd8ff", "primary_foreground": "#3349b8",
            "danger": "#fff1f0", "danger_hover": "#ffe2df", "danger_foreground": "#b94c4b",
            "separator": "#dfe3ea",
        } if light else {
            "background": "#222c3e", "border": "#354158", "foreground": "#edf2ff",
            "muted": "#aab5c7", "button": "#2b354a", "button_border": "#354158",
            "hover": "#35435a", "pressed": "#3e4d66", "status": "#aeb6ff",
            "status_ok": "#8dc891", "status_warn": "#ffd479",
            "primary": "#5865f2", "primary_hover": "#6b76fa", "primary_foreground": "#ffffff",
            "danger": "#452f3d", "danger_hover": "#593749", "danger_foreground": "#ff9b9f",
            "separator": "#354158",
        })
        self._colors = {key: ColorTranslator.FromHtml(value) for key, value in values.items()}
        self._popup.BackColor = self._colors["background"]
        self._popup.ForeColor = self._colors["foreground"]
        self._popup.Region = self._rounded_region(
            self._popup.ClientSize.Width, self._popup.ClientSize.Height, 10)
        self._title_label.ForeColor = self._colors["foreground"]
        self._status_label.ForeColor = self._colors["status"]
        for separator in self._separators:
            separator.BackColor = self._colors["separator"]
        for button in self._buttons.values():
            style = str(button.Tag)
            if style == "primary":
                background, foreground, hover = "primary", "primary_foreground", "primary_hover"
            elif style == "danger":
                background, foreground, hover = "danger", "danger_foreground", "danger_hover"
            else:
                background, foreground, hover = "button", "foreground", "hover"
            button.BackColor = self._colors[background]
            button.ForeColor = self._colors[foreground]
            button.FlatAppearance.BorderColor = self._colors["button_border"]
            button.FlatAppearance.MouseOverBackColor = self._colors[hover]
            button.FlatAppearance.MouseDownBackColor = self._colors["pressed"]
        self._applied_theme = theme
        self._popup.Invalidate()

    @staticmethod
    def _rounded_region(width, height, radius):
        from System.Drawing import Rectangle, Region
        from System.Drawing.Drawing2D import GraphicsPath
        path = GraphicsPath()
        diameter = radius * 2
        path.AddArc(Rectangle(0, 0, diameter, diameter), 180, 90)
        path.AddArc(Rectangle(width - diameter, 0, diameter, diameter), 270, 90)
        path.AddArc(Rectangle(width - diameter, height - diameter, diameter, diameter), 0, 90)
        path.AddArc(Rectangle(0, height - diameter, diameter, diameter), 90, 90)
        path.CloseFigure()
        region = Region(path)
        path.Dispose()
        return region

    def _paint_popup_border(self, _sender, event):
        if not self._colors:
            return
        from System.Drawing import Pen
        from System.Drawing.Drawing2D import SmoothingMode
        event.Graphics.SmoothingMode = SmoothingMode.AntiAlias
        path = self._rounded_path(self._popup.ClientSize.Width, self._popup.ClientSize.Height, 10)
        pen = Pen(self._colors["border"], 1)
        event.Graphics.DrawPath(pen, path)
        pen.Dispose()
        path.Dispose()

    @staticmethod
    def _rounded_path(width, height, radius):
        from System.Drawing import Rectangle
        from System.Drawing.Drawing2D import GraphicsPath
        path = GraphicsPath()
        diameter = radius * 2
        path.AddArc(Rectangle(0, 0, diameter, diameter), 180, 90)
        path.AddArc(Rectangle(width - diameter - 1, 0, diameter, diameter), 270, 90)
        path.AddArc(Rectangle(width - diameter - 1, height - diameter - 1, diameter, diameter), 0, 90)
        path.AddArc(Rectangle(0, height - diameter - 1, diameter, diameter), 90, 90)
        path.CloseFigure()
        return path

    def _refresh_popup(self):
        if self._popup is None or self._popup.IsDisposed:
            return
        self._apply_popup_theme()
        self._status_label.Text = self._title.replace("WRelay · ", "")
        if "连接异常" in self._title:
            self._status_label.ForeColor = self._colors["status_warn"]
        elif "运行中" in self._title:
            self._status_label.ForeColor = self._colors["status_ok"]
        else:
            self._status_label.ForeColor = self._colors["muted"]
        running = bool(self.controls.running)
        self._set_popup_layout(running)
        for key, text in (("open", "打开 WRelay"), ("overview", "总览"), ("settings", "设置"),
                          ("start", "启动机器人"), ("stop", "停止机器人"), ("restart", "重启机器人")):
            self._buttons[key].Text = self.controls.translate(text)
            self._buttons[key].AccessibleName = self._buttons[key].Text
        self._buttons["start"].Visible = not running
        self._buttons["stop"].Visible = running
        self._buttons["restart"].Visible = running
        self._buttons["exit"].Text = self.controls.translate("退出桌面端（机器人继续运行）" if running else "退出桌面端")
        self._buttons["exit"].AccessibleName = self._buttons["exit"].Text
        self._buttons["stop_exit"].Text = self.controls.translate("停止机器人并退出…" if running else "退出桌面端并保持机器人停止")
        self._buttons["stop_exit"].AccessibleName = self._buttons["stop_exit"].Text
        available = not self.controls.busy.locked() and not self.controls.finished.is_set()
        for key in ("start", "stop", "restart", "exit", "stop_exit"):
            self._buttons[key].Enabled = available
        self._popup.Invalidate()

    def _set_popup_layout(self, running):
        if self._popup is None or running == self._last_running:
            return
        from System.Drawing import Point, Size
        scale = self._full_popup_height / self.HEIGHT
        compact = not running
        second_separator_y = int((226 if compact else 268) * scale)
        exit_y = int((234 if compact else 276) * scale)
        stop_exit_y = int((276 if compact else 318) * scale)
        self._separators[1].Location = Point(int(14 * scale), second_separator_y)
        self._buttons["exit"].Location = Point(int(12 * scale), exit_y)
        self._buttons["stop_exit"].Location = Point(int(12 * scale), stop_exit_y)
        height = self._full_popup_height - (int(42 * scale) if compact else 0)
        self._popup.ClientSize = Size(self._popup.ClientSize.Width, height)
        self._popup.Region = self._rounded_region(
            self._popup.ClientSize.Width, self._popup.ClientSize.Height, 10)
        self._last_running = running
