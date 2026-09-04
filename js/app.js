/* =====================================================================
   Countdown Widget Builder — app.js
   Live countdown preview + generator for a fully self-contained,
   embeddable HTML/CSS/JS snippet (inline style + script, zero deps).
   Classic script (no modules). Depends on window.WUS.
   ===================================================================== */
(function () {
  'use strict';

  var WUS = window.WUS;
  var STORE_KEY = 'cdw.state';

  /* ----------------------------- DOM refs ---------------------------- */
  var fLabel      = document.getElementById('fLabel');
  var fDate       = document.getElementById('fDate');
  var fTime       = document.getElementById('fTime');
  var fTimezone   = document.getElementById('fTimezone');
  var fTheme      = document.getElementById('fTheme');
  var fAccent     = document.getElementById('fAccent');
  var fSize       = document.getElementById('fSize');
  var fExpired    = document.getElementById('fExpired');
  var fShowLabels = document.getElementById('fShowLabels');

  var previewMount   = document.getElementById('previewMount');
  var snippetOutput  = document.getElementById('snippetOutput');
  var snippetStats   = document.getElementById('snippetStats');
  var statusBadge    = document.getElementById('statusBadge');
  var statusText     = document.getElementById('statusText');

  var lastSnippet = '';

  /* =================================================================
     THEME DEFINITIONS — shared by both the live preview (app.css
     already defines .cdw-theme-*) and the generated snippet's inline
     <style> (which must be fully self-contained, so we re-derive the
     same CSS text here).
     ================================================================= */
  var THEMES = {
    aurora:   { bg: 'linear-gradient(135deg,#1a1c2e,#241a35)', numBg: 'linear-gradient(135deg,rgba(99,102,241,.22),rgba(217,70,239,.18))', numColor: '#fff', sub: '#9599ad' },
    midnight: { bg: '#0a0b10', numBg: 'rgba(255,255,255,.04)', numColor: '#f4f5fa', sub: '#9599ad' },
    sunset:   { bg: 'linear-gradient(135deg,#2b1220,#3a1a12)', numBg: 'linear-gradient(135deg,rgba(249,115,22,.22),rgba(236,72,153,.18))', numColor: '#f4f5fa', sub: '#c8a89a' },
    mint:     { bg: 'linear-gradient(135deg,#0c231c,#0a1e2b)', numBg: 'linear-gradient(135deg,rgba(34,197,94,.2),rgba(34,211,238,.16))', numColor: '#f4f5fa', sub: '#9dc4bb' },
    mono:     { bg: '#16171e', numBg: 'rgba(255,255,255,.05)', numColor: '#f4f5fa', sub: '#7c7f90' }
  };
  var SIZES = {
    sm: { num: '22px', minW: '44px', pad: '8px 6px' },
    md: { num: '34px', minW: '56px', pad: '12px 10px' },
    lg: { num: '48px', minW: '72px', pad: '16px 14px' }
  };

  /* =================================================================
     FORM -> settings object
     ================================================================= */
  function readSettings() {
    return {
      label: fLabel.value.trim() || 'Countdown',
      dateStr: fDate.value,
      timeStr: fTime.value || '00:00:00',
      tzMode: fTimezone.value === 'utc' ? 'utc' : 'local',
      theme: THEMES[fTheme.value] ? fTheme.value : 'aurora',
      accent: fAccent.value || '#6366f1',
      size: SIZES[fSize.value] ? fSize.value : 'md',
      expiredMsg: fExpired.value.trim() || "It's here!",
      showLabels: fShowLabels.checked
    };
  }

  /* Parse the date+time fields into UTC epoch ms (mode 'utc') or a
     concrete target Date built from local-clock components (mode
     'local' — a per-machine wall-clock interpretation, correct across
     DST because the Date constructor resolves it for that exact day). */
  function targetMs(s) {
    if (!s.dateStr) return null;
    var dParts = s.dateStr.split('-').map(Number); // [Y, M, D]
    var tParts = s.timeStr.split(':').map(Number); // [h, m, s?]
    var y = dParts[0], mo = dParts[1], d = dParts[2];
    var h = tParts[0] || 0, mi = tParts[1] || 0, se = tParts[2] || 0;
    if (!y || !mo || !d) return null;
    if (s.tzMode === 'utc') return Date.UTC(y, mo - 1, d, h, mi, se);
    return new Date(y, mo - 1, d, h, mi, se).getTime();
  }

  function remaining(ms) {
    var diff = Math.max(0, ms - Date.now());
    var totalSec = Math.floor(diff / 1000);
    return {
      days: Math.floor(totalSec / 86400),
      hours: Math.floor((totalSec % 86400) / 3600),
      minutes: Math.floor((totalSec % 3600) / 60),
      seconds: totalSec % 60,
      expired: diff <= 0
    };
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* =================================================================
     LIVE PREVIEW
     ================================================================= */
  function buildPreviewDom(s) {
    var t = THEMES[s.theme];
    var wrap = WUS.el('div', { class: 'cdw-widget cdw-theme-' + s.theme + ' cdw-size-' + s.size, id: 'cdwPreviewWidget' });
    wrap.style.setProperty('--cdw-accent', s.accent);
    wrap.appendChild(WUS.el('div', { class: 'cdw-label', text: s.label }));

    var units = WUS.el('div', { class: 'cdw-units' });
    var defs = [['days', 'Days'], ['hours', 'Hours'], ['minutes', 'Min'], ['seconds', 'Sec']];
    defs.forEach(function (d) {
      var unit = WUS.el('div', { class: 'cdw-unit' });
      unit.appendChild(WUS.el('span', { class: 'cdw-num', id: 'cdwNum_' + d[0], text: '00' }));
      if (s.showLabels) unit.appendChild(WUS.el('span', { class: 'cdw-unit-label', text: d[1] }));
      units.appendChild(unit);
    });
    wrap.appendChild(units);

    var expiredEl = WUS.el('div', { class: 'cdw-expired', id: 'cdwExpired', text: s.expiredMsg });
    expiredEl.style.display = 'none';
    wrap.appendChild(expiredEl);
    return wrap;
  }

  var previewSettings = null;
  var previewTargetMs = null;

  function rebuildPreview() {
    previewSettings = readSettings();
    previewTargetMs = targetMs(previewSettings);
    previewMount.innerHTML = '';
    if (previewTargetMs === null) {
      previewMount.appendChild(WUS.el('p', { class: 'muted', text: 'Pick a target date to see the live preview.' }));
      setStatus('idle', 'Set a target date');
      return;
    }
    previewMount.appendChild(buildPreviewDom(previewSettings));
    tickPreview();
  }

  function setStatus(state, text) {
    statusBadge.classList.remove('is-expired');
    if (state === 'expired') statusBadge.classList.add('is-expired');
    statusText.textContent = text;
  }

  function tickPreview() {
    if (previewTargetMs === null) return;
    var r = remaining(previewTargetMs);
    var units = document.getElementById('cdwNum_days');
    if (!units) return; // DOM not built (shouldn't happen once target is set)
    document.getElementById('cdwNum_days').textContent = String(r.days);
    document.getElementById('cdwNum_hours').textContent = pad2(r.hours);
    document.getElementById('cdwNum_minutes').textContent = pad2(r.minutes);
    document.getElementById('cdwNum_seconds').textContent = pad2(r.seconds);

    var expiredEl = document.getElementById('cdwExpired');
    var widget = document.getElementById('cdwPreviewWidget');
    if (r.expired) {
      if (expiredEl) expiredEl.style.display = '';
      if (widget) widget.querySelector('.cdw-units').style.display = 'none';
      setStatus('expired', 'Expired');
    } else {
      if (expiredEl) expiredEl.style.display = 'none';
      if (widget) widget.querySelector('.cdw-units').style.display = '';
      setStatus('running', 'Counting down · ' + previewSettings.tzMode.toUpperCase());
    }
  }

  /* =================================================================
     SNIPPET GENERATION — fully self-contained HTML fragment
     ================================================================= */
  function buildSnippetCss(id, s) {
    var t = THEMES[s.theme];
    var sz = SIZES[s.size];
    return (
      '#' + id + '{--cdw-accent:' + s.accent + ';display:inline-flex;flex-direction:column;align-items:center;gap:16px;' +
      'padding:28px 32px;border-radius:20px;background:' + t.bg + ';color:#f4f5fa;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;' +
      'text-align:center;box-shadow:0 20px 50px -20px rgba(0,0,0,.5);box-sizing:border-box;max-width:100%}' +
      '#' + id + ' *{box-sizing:border-box}' +
      '#' + id + ' .cdw-label{font-size:15px;font-weight:700;letter-spacing:-.01em;color:var(--cdw-accent)}' +
      '#' + id + ' .cdw-units{display:flex;align-items:stretch;gap:14px;flex-wrap:wrap;justify-content:center}' +
      '#' + id + ' .cdw-unit{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:' + sz.minW + '}' +
      '#' + id + ' .cdw-num{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-weight:700;font-variant-numeric:tabular-nums;' +
      'line-height:1;padding:' + sz.pad + ';border-radius:12px;background:' + t.numBg + ';border:1px solid rgba(255,255,255,.1);min-width:' + sz.minW + ';font-size:' + sz.num + ';color:' + t.numColor + '}' +
      '#' + id + ' .cdw-unit-label{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:' + t.sub + '}' +
      '#' + id + ' .cdw-expired{font-size:20px;font-weight:700;background:linear-gradient(135deg,var(--cdw-accent),#d946ef);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;display:none}'
    );
  }

  function generateSnippet() {
    var s = readSettings();
    var ms = targetMs(s);
    if (ms === null) {
      WUS.toast('Pick a target date first', 'error');
      return null;
    }
    var dParts = s.dateStr.split('-').map(Number);
    var tParts = s.timeStr.split(':').map(Number);
    var id = 'cdw-' + WUS.uid().slice(3);
    var css = buildSnippetCss(id, s);
    var labelsHtml = s.showLabels
      ? { days: '<span class="cdw-unit-label">Days</span>', hours: '<span class="cdw-unit-label">Hours</span>', minutes: '<span class="cdw-unit-label">Min</span>', seconds: '<span class="cdw-unit-label">Sec</span>' }
      : { days: '', hours: '', minutes: '', seconds: '' };

    var html =
      '<div id="' + id + '">\n' +
      '  <style>' + css + '</style>\n' +
      '  <div class="cdw-label">' + WUS.escapeHtml(s.label) + '</div>\n' +
      '  <div class="cdw-units">\n' +
      '    <div class="cdw-unit"><span class="cdw-num" data-cdw="days">00</span>' + labelsHtml.days + '</div>\n' +
      '    <div class="cdw-unit"><span class="cdw-num" data-cdw="hours">00</span>' + labelsHtml.hours + '</div>\n' +
      '    <div class="cdw-unit"><span class="cdw-num" data-cdw="minutes">00</span>' + labelsHtml.minutes + '</div>\n' +
      '    <div class="cdw-unit"><span class="cdw-num" data-cdw="seconds">00</span>' + labelsHtml.seconds + '</div>\n' +
      '  </div>\n' +
      '  <div class="cdw-expired" data-cdw="expired">' + WUS.escapeHtml(s.expiredMsg) + '</div>\n' +
      '  <script>\n' +
      '  (function(){\n' +
      '    var root=document.getElementById(' + JSON.stringify(id) + ');\n' +
      '    var mode=' + JSON.stringify(s.tzMode) + ';\n' +
      '    var y=' + dParts[0] + ',mo=' + dParts[1] + ',d=' + dParts[2] + ',h=' + (tParts[0] || 0) + ',mi=' + (tParts[1] || 0) + ',se=' + (tParts[2] || 0) + ';\n' +
      '    function targetMs(){ return mode===\'utc\' ? Date.UTC(y,mo-1,d,h,mi,se) : new Date(y,mo-1,d,h,mi,se).getTime(); }\n' +
      '    function pad2(n){ return (n<10?\'0\':\'\')+n; }\n' +
      '    function tick(){\n' +
      '      var diff=Math.max(0,targetMs()-Date.now());\n' +
      '      var tot=Math.floor(diff/1000);\n' +
      '      var days=Math.floor(tot/86400), hours=Math.floor((tot%86400)/3600), mins=Math.floor((tot%3600)/60), secs=tot%60;\n' +
      '      root.querySelector(\'[data-cdw="days"]\').textContent=String(days);\n' +
      '      root.querySelector(\'[data-cdw="hours"]\').textContent=pad2(hours);\n' +
      '      root.querySelector(\'[data-cdw="minutes"]\').textContent=pad2(mins);\n' +
      '      root.querySelector(\'[data-cdw="seconds"]\').textContent=pad2(secs);\n' +
      '      var expiredEl=root.querySelector(\'[data-cdw="expired"]\');\n' +
      '      var unitsEl=root.querySelector(\'.cdw-units\');\n' +
      '      if(diff<=0){ expiredEl.style.display=\'\'; unitsEl.style.display=\'none\'; clearInterval(timer); }\n' +
      '      else { expiredEl.style.display=\'none\'; unitsEl.style.display=\'\'; }\n' +
      '    }\n' +
      '    tick();\n' +
      '    var timer=setInterval(tick,1000);\n' +
      '  })();\n' +
      '  <\/script>\n' +
      '</div>';
    return html;
  }

  function renderSnippet() {
    var html = generateSnippet();
    if (html === null) return;
    lastSnippet = html;
    snippetOutput.textContent = html;
    var bytes = (function (str) { try { return new Blob([str]).size; } catch (e) { return new TextEncoder().encode(str).length; } })(html);
    snippetStats.textContent = html.split('\n').length + ' lines · ' + (bytes < 1024 ? bytes + ' B' : (bytes / 1024).toFixed(1) + ' KB');
    WUS.toast('Snippet generated ✓');
    persist();
  }

  function copySnippet() {
    if (!lastSnippet) { WUS.toast('Generate a snippet first', 'error'); return; }
    WUS.copy(lastSnippet, 'Snippet copied to clipboard');
  }

  function downloadSnippet() {
    if (!lastSnippet) { WUS.toast('Generate a snippet first', 'error'); return; }
    var doc = '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="UTF-8">\n<title>' +
      WUS.escapeHtml(readSettings().label) + '</title>\n</head>\n<body>\n' + lastSnippet + '\n</body>\n</html>\n';
    WUS.download('countdown-widget.html', doc, 'text/html;charset=utf-8');
    WUS.toast('Downloaded countdown-widget.html');
  }

  /* =================================================================
     RESET
     ================================================================= */
  function defaultDate() {
    var d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  }

  function resetForm() {
    fLabel.value = 'Product Launch';
    fDate.value = defaultDate();
    fTime.value = '18:00:00';
    fTimezone.value = 'local';
    fTheme.value = 'aurora';
    fAccent.value = '#6366f1';
    fSize.value = 'md';
    fExpired.value = "It's here!";
    fShowLabels.checked = true;
    rebuildPreview();
    snippetOutput.textContent = '';
    snippetStats.textContent = '';
    lastSnippet = '';
    persist();
    WUS.toast('Reset to defaults');
  }

  /* =================================================================
     PERSISTENCE
     ================================================================= */
  function persist() {
    WUS.store.set(STORE_KEY, readSettings());
  }
  function restore() {
    var saved = WUS.store.get(STORE_KEY, null);
    if (!saved) { resetForm(); return; }
    fLabel.value = saved.label || 'Product Launch';
    fDate.value = saved.dateStr || defaultDate();
    fTime.value = saved.timeStr || '18:00:00';
    fTimezone.value = saved.tzMode === 'utc' ? 'utc' : 'local';
    fTheme.value = THEMES[saved.theme] ? saved.theme : 'aurora';
    fAccent.value = saved.accent || '#6366f1';
    fSize.value = SIZES[saved.size] ? saved.size : 'md';
    fExpired.value = saved.expiredMsg || "It's here!";
    fShowLabels.checked = saved.showLabels !== false;
    rebuildPreview();
  }

  /* =================================================================
     SHORTCUTS HELP MODAL
     ================================================================= */
  var helpBackdrop = document.getElementById('helpBackdrop');
  var helpClose    = document.getElementById('helpClose');
  var shortcutRows = document.getElementById('shortcutRows');

  var SHORTCUTS = [
    { keys: ['mod', '⏎'], desc: 'Generate snippet' },
    { keys: ['mod', 'S'], desc: 'Download snippet' },
    { keys: ['?'], desc: 'Show this help' },
    { keys: ['Esc'], desc: 'Close dialog' }
  ];
  function buildShortcutTable() {
    var html = '';
    SHORTCUTS.forEach(function (s) {
      var kbds = s.keys.map(function (k) { return '<kbd>' + WUS.escapeHtml(k) + '</kbd>'; }).join('');
      html += '<tr><td>' + WUS.escapeHtml(s.desc) + '</td><td>' + kbds + '</td></tr>';
    });
    shortcutRows.innerHTML = html;
  }
  function openHelp() { helpBackdrop.hidden = false; helpClose.focus(); }
  function closeHelp() { helpBackdrop.hidden = true; }
  helpClose.addEventListener('click', closeHelp);
  helpBackdrop.addEventListener('click', function (e) { if (e.target === helpBackdrop) closeHelp(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !helpBackdrop.hidden) closeHelp(); });
  var helpBtns = document.querySelectorAll('[data-shortcut-help]');
  for (var i = 0; i < helpBtns.length; i++) helpBtns[i].addEventListener('click', openHelp);

  /* =================================================================
     WIRING
     ================================================================= */
  [fLabel, fDate, fTime, fTimezone, fTheme, fAccent, fSize, fExpired, fShowLabels].forEach(function (elm) {
    elm.addEventListener('input', function () { rebuildPreview(); persist(); });
    elm.addEventListener('change', function () { rebuildPreview(); persist(); });
  });

  document.getElementById('btnGenerate').addEventListener('click', renderSnippet);
  document.getElementById('btnCopySnippet').addEventListener('click', copySnippet);
  document.getElementById('btnDownloadSnippet').addEventListener('click', downloadSnippet);
  document.getElementById('btnReset').addEventListener('click', resetForm);

  WUS.registerShortcut('mod+enter', function () { renderSnippet(); }, 'Generate snippet');
  WUS.registerShortcut('mod+s', function () { downloadSnippet(); }, 'Download snippet');
  WUS.registerShortcut('?', function () { openHelp(); }, 'Show shortcuts');

  /* =================================================================
     INIT
     ================================================================= */
  buildShortcutTable();
  restore();
  setInterval(tickPreview, 1000);
})();
