"""Check desktop HTML resources and compiled package manifest without building."""
import ast
from html.parser import HTMLParser
from pathlib import Path
import shutil
import subprocess
import sys
import unittest
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]


class References(HTMLParser):
    def __init__(self):
        super().__init__()
        self.local = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        value = values.get("src") if tag in ("script", "img") else values.get("href") if tag == "link" else None
        if value and value.startswith("./"):
            self.local.append(urlsplit(value).path.removeprefix("./"))


class WebAssetTests(unittest.TestCase):
    def test_local_assets_are_built_and_dependencies_load_first(self):
        tree = ast.parse((ROOT / "scripts" / "build_compiled.py").read_text(encoding="utf-8"))
        assignment = next(node for node in tree.body if isinstance(node, ast.Assign)
                          and any(isinstance(target, ast.Name) and target.id == "WEB_FILES" for target in node.targets))
        included = set(ast.literal_eval(assignment.value))
        parser = References()
        parser.feed((ROOT / "panel" / "web" / "index.html").read_text(encoding="utf-8"))
        for name in parser.local:
            self.assertTrue((ROOT / "panel" / "web" / name).is_file(), name)
            self.assertIn(name, included)
        app_index = parser.local.index("app.js")
        for name in (
            "scheduled-pickers.js",
            "message-trace.js",
            "network-proxy.js",
            "app-update.js",
            "maintenance-banner.js",
            "diagnostic.js",
            "scheduled-preview.js",
            "registration-review.js",
            "forward-protection.js",
            "forward-groups.js",
            "backup.js",
            "credential-controls.js",
            "scheduled-model.js",
            "youtube-credentials.js",
            "filter-model.js",
            "clipboard-controls.js",
            "forward-order.js",
            "drag-sort.js",
            "discord-credentials.js",
            "chain-status-poller.js",
            "user-errors.js",
            "source-addresses.js",
            "qq-credentials.js",
            "source-registration.js",
            "watched-status-view.js",
            "rss-status-view.js",
            "x-page.js",
            "source-pages.js",
            "qq-page.js",
            "discord-tables.js",
            "confirm-dialog.js",
            "settings-save.js",
            "forward-tabs.js",
            "appearance.js",
            "scheduled-save.js",
            "ai-diagnostics.js",
            "robot-status-view.js",
            "chain-detail.js",
            "overview-counts.js",
            "qq-workspace-view.js",
            "identity-data.js",
            "qq-details.js",
            "filter-editor.js",
            "source-content-editor.js",
            "filter-save.js",
            "ai-priority-view.js",
            "ai-testing.js",
            "ai-profile-editor.js",
            "translation-config.js",
            "scheduled-targets.js",
            "scheduled-groups.js",
            "scheduled-list.js",
            "scheduled-attachment-editor.js",
            "scheduled-form.js",
            "scheduled-editor.js",
            "scheduled-workspace-view.js",
            "relay-sources-modal.js",
            "registered-item-picker.js",
            "qq-shortcuts.js",
            "image-card-settings.js",
            "filter-controller.js",
            "runtime-log.js",
            "translation-controls.js",
            "qq-workspace-switch.js",
            "qq-workspace-presentation.js",
            "panel-api.js",
            "forwarding-change.js",
            "keyboard-controls.js",
            "bot-controls.js",
            "table-row-actions.js",
            "configuration-actions.js",
            "scheduled-interactions.js",
            "scheduled-workspace-state.js",
            "discord-reaction.js",
            "robot-status-controller.js",
            "forward-pane-fold.js",
            "page-history.js",
            "preview-shortcuts.js",
            "page-view.js",
            "application-controls.js",
            "panel-navigation.js",
            "panel-event-router.js",
            "panel-startup.js",
        ):
            with self.subTest(dependency=name):
                self.assertLess(parser.local.index(name), app_index)

    def test_frontend_scripts(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Node.js not installed")
        for name in ("test_scheduled_pickers.js", "test_scheduled_model.js", "test_scheduled_message_rows.js", "test_scheduled_media_preview.js", "test_scheduled_card_preview.js", "test_scheduled_save.js", "test_message_trace.js", "test_network_proxy.js", "test_app_update.js", "test_maintenance_banner.js", "test_maintenance_status.js", "test_diagnostic.js", "test_registration_review.js", "test_forward_protection.js", "test_forward_groups.js", "test_forward_contexts.js", "test_forward_tabs.js", "test_backup_ui.js", "test_backup_refresh.js", "test_credential_controls.js", "test_youtube_credentials.js", "test_discord_credentials.js", "test_qq_credentials.js", "test_filter_model.js", "test_clipboard_controls.js", "test_forward_order.js", "test_drag_sort.js", "test_chain_status_poller.js", "test_user_error_ui.js", "test_source_addresses.js", "test_source_registration.js", "test_watched_status_view.js", "test_rss_status_view.js", "test_x_page.js", "test_source_pages.js", "test_qq_page.js", "test_discord_tables.js", "test_confirm_dialog.js", "test_settings_save.js", "test_appearance.js", "test_ai_diagnostics.js", "test_robot_status_view.js", "test_chain_detail.js", "test_overview_counts.js", "test_qq_workspace_view.js", "test_onboarding_workspace.js", "test_onboarding_dependencies.js", "test_personal_qq_workspace.js", "test_personal_qq_dependencies.js", "test_identity_data.js", "test_qq_details.js", "test_filter_editor.js", "test_source_content_editor.js", "test_filter_save.js", "test_ai_priority_view.js", "test_ai_testing.js", "test_ai_testing_stale.js", "test_ai_profile_editor.js", "test_translation_config.js", "test_translation_config_stale.js", "test_scheduled_targets.js", "test_scheduled_groups.js", "test_scheduled_list.js", "test_scheduled_form.js", "test_filter_modal.js", "test_relay_sources_modal.js", "test_registered_item_picker.js", "test_member_action_routing.js", "test_keyboard_controls.js", "test_bot_controls.js", "test_table_row_actions.js", "test_configuration_actions.js", "test_scheduled_interactions.js", "test_scheduled_execution_view.js", "test_scheduled_workspace_state.js", "test_discord_reaction.js", "test_robot_status_controller.js", "test_forward_pane_fold.js", "test_page_history.js", "test_preview_shortcuts.js", "test_page_view.js", "test_application_controls.js", "test_panel_navigation.js", "test_panel_event_router.js", "test_panel_startup.js", "test_profile_import_workspace.js", "test_bot_profiles_dependencies.js", "test_discord_channel_scan.js", "test_forward_tab_actions.js", "test_qq_shortcuts.js", "test_image_card_settings.js", "test_filter_controller.js", "test_filter_integration.js", "test_ai_config_integration.js", "test_runtime_log.js", "test_translation_controls.js", "test_qq_workspace_switch.js", "test_panel_api.js", "test_forwarding_change.js"):
            with self.subTest(script=name):
                subprocess.run([node, str(ROOT / "scripts" / name)], check=True, timeout=15)


if __name__ == "__main__":
    unittest.main()
