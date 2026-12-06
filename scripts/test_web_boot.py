"""Load the actual frontend in an isolated browser with mocked API calls."""
import ast
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "panel" / "web"
sys.path.insert(0, str(ROOT))
from plugins.settings_model import SettingsModel
BROWSERS = [Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
            Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")]
browser = next((path for path in BROWSERS if path.is_file()), None)
if browser is None:
    print("SKIP - Edge/Chrome not installed")
    raise SystemExit(0)
tree = ast.parse((ROOT / "scripts" / "build_compiled.py").read_text(encoding="utf-8"))
files = ast.literal_eval(next(node.value for node in tree.body if isinstance(node, ast.Assign)
                              and any(isinstance(target, ast.Name) and target.id == "WEB_FILES" for target in node.targets)))
with tempfile.TemporaryDirectory(prefix="wrelay-web-boot-") as temporary:
    root = Path(temporary)
    for name in files:
        shutil.copy2(WEB / name, root / name)
    html = (root / "index.html").read_text(encoding="utf-8")
    probe = '''<script>
window.__bootErrors = [];
window.addEventListener('error', e => window.__bootErrors.push(String(e.message)));
window.addEventListener('unhandledrejection', e => window.__bootErrors.push(String(e.reason)));
window.addEventListener('load', async () => {
  for (let i = 0; i < 100 && document.body.classList.contains('panel-initializing'); i++) await new Promise(resolve => setTimeout(resolve, 10));
  let pageError = '';
  let interactionError = '';
  try {
    for (const page of ['overview', 'discord', 'x', 'bilibili', 'youtube', 'steam', 'qq', 'settings']) setActivePage(page, true);
  } catch (e) { pageError = String(e); }
  try {
    if (!qqWorkspaceState.qqBotIds.includes('personal:123456')) throw Error('personal QQ account not initialized');
    const routingTarget = document.createElement('div'); routingTarget.id = 'routing-probe-target';
    let scrolled = 0; routingTarget.scrollIntoView = () => { scrolled++; };
    const routingButton = document.createElement('button'); routingButton.dataset.scrollTarget = routingTarget.id;
    routingButton.dataset.hint = 'managedHint'; routingButton.dataset.title = 'routing probe';
    routingButton.innerHTML = '<span>route</span>'; document.body.append(routingTarget, routingButton);
    document.getElementById('confirmModal').style.display = 'none';
    routingButton.firstElementChild.click();
    if (scrolled !== 1 || document.getElementById('confirmModal').style.display === 'flex') throw Error('click route priority changed');
    routingButton.removeAttribute('data-scroll-target'); routingButton.removeAttribute('data-hint');
    routingButton.click();
    if (scrolled !== 1 || document.getElementById('confirmModal').style.display === 'flex') throw Error('unmatched click changed state');
    routingTarget.remove(); routingButton.remove();
    openTranslationConfigModal();
    if (document.getElementById('translationConfigModal').style.display !== 'flex') throw Error('translation modal did not open');
    await openTranslationCredentialsModal();
    if (!getAiProfileDraft()) throw Error('translation draft missing');
    closeTranslationCredentialsModal();
    if (getAiProfileDraft()) throw Error('translation draft not cleared');
    closeTranslationConfigModal();
    settings.x_rss_sources = [{source: 'probe', name: 'Probe'}];
    openSourceFilterModal('xsource', 'probe');
    if (document.getElementById('filterModal').style.display !== 'flex') throw Error('filter modal did not open');
    document.getElementById('filterKeywordInput').value = 'browser-probe';
    document.getElementById('filterKeywordAdd').click();
    if (!filterEditor.getState().filterKeywords.includes('browser-probe')) throw Error('filter click routing failed');
    closeFilterModal();
    document.getElementById('btnXProtection').click();
    if (document.getElementById('confirmModal').style.display !== 'flex' || !document.getElementById('xProtectionMinSendInterval')) throw Error('protection button routing failed');
    hideConfirm();
    const sourcePane = document.getElementById('xSourceContent'), groupPane = document.getElementById('xGroupContent');
    const foldButton = document.querySelector('[data-fold="xSourceContent"]');
    foldButton.click();
    if (sourcePane.style.display !== 'none' || groupPane.style.display !== 'none') throw Error('paired fold routing failed');
    foldButton.click();
    if (sourcePane.style.display === 'none' || groupPane.style.display === 'none') throw Error('paired unfold routing failed');
    setActivePage('qq');
    document.getElementById('scheduledMessageShortcut').click();
    if (document.getElementById('chainDetailModal').style.display !== 'flex' || !document.querySelector('#chainDetailBody #scheduledMessageCard')) throw Error('scheduled shortcut did not open');
    document.querySelector('#chainDetailModal [data-close="chainDetailModal"]').click();
    if (document.getElementById('chainDetailModal').style.display !== 'none' || document.querySelector('#chainDetailBody #scheduledMessageCard')) throw Error('scheduled shortcut did not restore card');
    scheduledWorkspaceState.replaceGroups([{id: 'probe-group', name: 'Probe', messages: [], target_groups: [], disabled_target_groups: []}], 'probe-group', true);
    openScheduledMessageEditor({groupId: 'probe-group', messageId: null, epoch: qqWorkspaceState.workspaceEpoch});
    const entry = document.querySelector('#scheduledMessageEntries .scheduled-message-entry');
    if (!entry) throw Error('scheduled editor did not open');
    const scheduleType = entry.querySelector('[data-field="schedule_type"]');
    scheduleType.value = 'calendar'; scheduleType.dispatchEvent(new Event('change', {bubbles: true}));
    entry.querySelector('.scheduled-message-weekday-trigger').click();
    const weekday = document.querySelector('.scheduled-message-weekday-popover [data-field="weekday"][value="1"]');
    if (!weekday) throw Error('weekday picker did not open');
    weekday.checked = true; weekday.dispatchEvent(new Event('change', {bubbles: true}));
    if (!scheduledWorkspaceState.draft[0].weekdays.includes(1)) throw Error('weekday draft not updated');
    closeScheduledMessageEditor();
    runtimeLog.open();
    if (document.getElementById('runtimeLogModal').style.display !== 'flex') throw Error('log modal did not open');
    document.querySelector('#runtimeLogModal [data-close="runtimeLogModal"]').click();
    if (document.getElementById('runtimeLogModal').style.display !== 'none') throw Error('log modal did not close');
    if (typeof keyboardModalClosers.onboardingModal !== 'function') throw Error('onboarding closer missing');
    settings.x_rss_sources = [{source: 'probe', enabled: false}];
    settings.x_forwarding_groups = [{id: 'probe-forward', sources: ['probe'], groups: ['probe-qq'], disabled_groups: []}];
    FG_X.activeId = 'probe-forward';
    const sourceInput = document.createElement('input'); sourceInput.type = 'checkbox'; sourceInput.dataset.kind = 'xSource'; sourceInput.dataset.i = '0';
    document.body.appendChild(sourceInput); sourceInput.checked = true; window.__saved = null;
    sourceInput.dispatchEvent(new Event('change', {bubbles: true}));
    for (let i = 0; i < 50 && !window.__saved; i++) await new Promise(resolve => setTimeout(resolve, 10));
    if (!window.__saved?.x_rss_sources?.[0]?.enabled) throw Error('source change dispatch did not save');
    for (let i = 0; i < 50 && settings.x_rss_sources?.[0]?.source === 'probe'; i++) await new Promise(resolve => setTimeout(resolve, 10));
    settings.x_forwarding_groups = [{id: 'probe-forward', sources: [], groups: ['probe-qq'], disabled_groups: []}]; FG_X.activeId = 'probe-forward';
    const groupInput = document.createElement('input'); groupInput.type = 'checkbox'; groupInput.dataset.kind = 'forwardGroupTarget'; groupInput.dataset.fg = 'x'; groupInput.dataset.openid = 'probe-qq';
    document.body.appendChild(groupInput); groupInput.checked = false; window.__saved = null;
    groupInput.dispatchEvent(new Event('change', {bubbles: true}));
    for (let i = 0; i < 50 && !window.__saved; i++) await new Promise(resolve => setTimeout(resolve, 10));
    if (!window.__saved?.x_forwarding_groups?.[0]?.disabled_groups?.includes('probe-qq')) throw Error('forward group change dispatch did not save');
    const clippingBody = document.querySelector('#chanList tbody');
    const clippingRow = document.createElement('tr');
    clippingRow.innerHTML = '<td></td><td></td><td data-copy-value-override="complete-value">Visible😀long-value</td><td></td>';
    clippingBody.appendChild(clippingRow);
    await new Promise(resolve => setTimeout(resolve, 30));
    const clipped = clippingRow.querySelector('.middle-value');
    if (!clipped || clipped.textContent !== 'Visible😀long-value' || clipped.dataset.copyValue !== 'complete-value' || clipped.getAttribute('aria-label') !== 'complete-value') throw Error('dynamic clipping lost text or copy value');
    clippingRow.remove();
    document.getElementById('btnUnifiedRelaySources').click();
    const sourceTabs = [...document.querySelectorAll('#relayScopeTabs [data-rscope]')];
    if (sourceTabs.map(tab => tab.dataset.rscope).join(',') !== 'discord,x,bilibili,youtube,steam') throw Error('registered source scopes missing');
    for (const tab of sourceTabs) {
      if (!tab.querySelector('svg') || !tab.getAttribute('aria-label')) throw Error('registered source tab icon or label missing');
      tab.click();
      if (tab.getAttribute('aria-pressed') !== 'true') throw Error('registered source tab did not activate');
    }
    document.querySelector('#relayChannelsModal [data-close="relayChannelsModal"]').click();
    if (document.getElementById('btnDiscordReactionSettings')) throw Error('Discord feedback settings entry still exists');
    const reactionButton = document.getElementById('btnDiscordForwardReaction');
    const originalLevel = reactionButton.dataset.reactionLevel;
    const hadLightTheme = document.body.classList.contains('theme-light');
    for (const light of [false, true]) {
      document.body.classList.toggle('theme-light', light);
      const colors = [0, 1, 2, 3].map(level => { reactionButton.dataset.reactionLevel = String(level); return getComputedStyle(reactionButton).backgroundColor; });
      const reference = document.createElement('div'); reference.style.backgroundColor = 'var(--primary)'; document.body.appendChild(reference);
      const primary = getComputedStyle(reference).backgroundColor; reference.remove();
      if (new Set(colors).size !== 4 || colors[3] !== primary) throw Error('Discord feedback levels do not follow the theme primary color');
    }
    document.body.classList.toggle('theme-light', hadLightTheme);
    reactionButton.dataset.reactionLevel = originalLevel;
    window.__saved = null; reactionButton.click();
    for (let i = 0; i < 50 && !window.__saved; i++) await new Promise(resolve => setTimeout(resolve, 10));
    if (window.__saved?.discord_reaction_delay_seconds !== 600 || window.__saved?.discord_forward_reaction !== true) throw Error('Discord feedback level was not saved');
    const languageSelect = document.getElementById('interfaceLanguage');
    const previousLanguage = languageSelect.value;
    languageSelect.value = 'en'; languageSelect.dispatchEvent(new Event('change', {bubbles: true}));
    if (window.wrelayT('账号已切换，导入已保存，请刷新目标账号配置。') !== "The account changed. The import was saved; refresh the target account's settings.") throw Error('profile import stale-account message is not translated');
    if (window.wrelayT('导入已保存，请刷新页面') !== 'The import was saved. Refresh the page.') throw Error('profile import refresh message is not translated');
    languageSelect.value = previousLanguage; languageSelect.dispatchEvent(new Event('change', {bubbles: true}));
  } catch (e) { interactionError = String(e); }
  const output = document.createElement('div'); output.id = 'bootProbe';
  output.textContent = JSON.stringify({errors: window.__bootErrors, app: typeof setActivePage,
    diagnostic: typeof openDiagnostic, registration: typeof openRegistrationReview,
    preview: typeof showScheduledMessageCardPreview, pageError, interactionError,
    configured: !!settings, initializing: document.body.classList.contains('panel-initializing'),
    startupAlert: document.getElementById('confirmModal').style.display === 'flex' ? document.getElementById('confirmTitle').textContent + ': ' + document.getElementById('confirmBody').textContent : ''}); document.body.appendChild(output);
});
</script>'''
    html = html.replace('</head>', probe + '</head>', 1)
    # A bridge stub ensures that no network request reaches a real panel.
    stub = '''<script>window.fetch = async function(url, options) {
      const path = String(url).split('?')[0];
      if (path === '/api/settings/save' && options?.body) window.__saved = JSON.parse(options.body);
      const responses = {'/api/auth/bootstrap': {token:'test'}, '/api/bot/qq-config': {ok:true, bot_ids:[], bots:[]},
        '/api/personal-qq/config': {ok:true, connections:[{uin:'123456',enabled:true}]}, '/api/settings': __SETTINGS__};
      return new Response(JSON.stringify(responses[path] || {ok:true}), {status:200});
    };</script>'''.replace('__SETTINGS__', json.dumps(SettingsModel.default(), ensure_ascii=True).replace('</', '<\\/'))
    marker = '<script src="./traditional-map.js'
    html = html.replace(marker, stub + marker, 1)
    (root / "index.html").write_text(html, encoding="utf-8")
    run = subprocess.run([str(browser), "--headless=new", "--disable-gpu", "--no-first-run",
                          "--user-data-dir=" + str(root / "profile"), "--virtual-time-budget=4000",
                          "--dump-dom", (root / "index.html").as_uri()], capture_output=True,
                         text=True, encoding="utf-8", errors="replace", timeout=40)
    import html as html_module
    import json
    import re
    match = re.search(r'<div id="bootProbe">(.*?)</div>', run.stdout, re.S)
    assert run.returncode == 0 and match, f"browser did not produce boot probe (exit {run.returncode}): {run.stderr[-1000:]} DOM: {run.stdout[-800:]}"
    result = json.loads(html_module.unescape(match.group(1)))
    assert not result["errors"], result["errors"]
    assert not result["pageError"] and not result["interactionError"] and result["configured"] and not result["initializing"] and not result["startupAlert"], result
    assert all(result[name] == "function" for name in ("app", "diagnostic", "registration", "preview")), result
    print("PASS - isolated browser loads frontend scripts and exercises split event routing")
