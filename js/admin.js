/* ============================================================
   Security Molding — Admin entry (shared across all pages)
   Discreet bottom-right badge → password modal → slide-in panel.
   Styles live in css/brand.css (#adm*). Include with:
     <script src="js/admin.js" defer></script>
   Client-side gate only — NOT real security (password is in source).
   Shares sessionStorage key with the per-page gates on internal pages.
   ============================================================ */
(function () {
  var KEY = 'securitymolding_auth', PASS = 'oneword';

  // Internal pages surfaced in the panel. Add an entry to extend.
  var LINKS = [
    {
      href: 'status.html',
      label: 'Project Status',
      desc: 'Dated build log — what\'s been done',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2 5 4-14 2 7h6"/></svg>'
    },
    {
      href: 'brand-standard.html',
      label: 'Brand Standard',
      desc: 'Colors, type, logo &amp; voice',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r="2.5"/><circle cx="18" cy="12" r="2.5"/><circle cx="7" cy="6" r="2.5"/><path d="M5 21c0-5 3-8 7-8 2 0 3 1 3 2.5S15 18 13 18"/></svg>'
    },
    {
      href: 'study-guide.html',
      label: 'Plastics Study Guide',
      desc: 'Interactive walkthrough for Julian',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6c-2-1.5-5-1.5-8 0v13c3-1.5 6-1.5 8 0M12 6c2-1.5 5-1.5 8 0v13c-3-1.5-6-1.5-8 0M12 6v13"/></svg>'
    },
    {
      href: 'email-launch.html',
      label: 'Customer Launch Email',
      desc: 'EmailOctopus campaign — copy the HTML',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>'
    },
    {
      href: 'cards',
      label: 'Cards &amp; Signatures',
      desc: 'Business cards + email signatures for Jeannie &amp; Julian',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M5 16c.5-1.5 1.7-2.2 3-2.2s2.5.7 3 2.2M14 10h4M14 14h3"/></svg>'
    },
    {
      href: 'photos',
      label: 'Photo Library',
      desc: 'All shop photos — pick ones for the site, see cleanups',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>'
    },
    {
      href: 'gallery.html',
      label: 'Retouch Gallery',
      desc: 'Shop photos — source vs Gemini vs OpenAI',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>'
    },
    {
      href: 'match',
      label: 'Part Finder (concept)',
      desc: 'Describe a part, see ones like it',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>'
    },
    {
      href: 'part-info',
      label: 'Part Information',
      desc: 'Tell the finder what each part does',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg>'
    },
    {
      href: 'podcast',
      label: 'One Word: Plastics (concept)',
      desc: 'Podcast page and sample episode',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13a8 8 0 0 1 16 0M4 13v5h3v-6H4zM20 13v5h-3v-6h3z"/></svg>'
    },
    {
      href: 'record',
      label: 'Tell a Part Story (concept)',
      desc: 'Record or choose audio for an episode',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>'
    },
    {
      href: 'library',
      label: 'Part Library',
      desc: 'Cleaned part photos — approve, then build a prospect link',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>'
    },
    {
      href: 'upload',
      label: 'Upload Part Photos',
      desc: 'From a phone — AI cleanup runs automatically',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>'
    },
    {
      href: 'lightbox',
      label: 'Lightbox Cleanups',
      desc: 'Part photos before/after, with the AI prompts used',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/><path d="m6.5 10 1.5-1.5L9.5 10M14.5 14l1.5 1.5 1.5-1.5"/></svg>'
    }
  ];

  var linksHtml = LINKS.map(function (l) {
    return '<a href="' + l.href + '"><span class="adm-ic">' + l.icon +
      '</span><span class="adm-txt"><b>' + l.label + '</b><small>' + l.desc + '</small></span></a>';
  }).join('');

  var markup =
    '<div id="adm"><button id="adm-btn" type="button" aria-label="Admin access" aria-haspopup="dialog" aria-expanded="false">A</button></div>' +
    '<div id="adm-lock" hidden><div id="adm-lock-box" role="dialog" aria-modal="true" aria-labelledby="adm-lock-title">' +
      '<img src="assets/logo-security-molding-21spr2026-onblack.svg" alt="Security Molding" onerror="this.style.display=\'none\'">' +
      '<h2 id="adm-lock-title">Admin Access</h2>' +
      '<p class="adm-lock-sub">Internal area · enter the password to continue.</p>' +
      '<input id="adm-lock-input" type="password" placeholder="Enter password" autocomplete="current-password">' +
      '<button id="adm-lock-btn" type="button">Enter</button>' +
      '<p id="adm-lock-error" role="alert"></p>' +
    '</div></div>' +
    '<div id="adm-scrim" hidden></div>' +
    '<aside id="adm-panel" role="dialog" aria-modal="true" aria-label="Admin links" aria-hidden="true">' +
      '<div class="adm-panel-head"><div class="adm-panel-brand"><span class="adm-eyebrow">Security Molding</span><h3>Admin</h3></div>' +
      '<button id="adm-panel-close" type="button" aria-label="Close admin panel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' +
      '<nav class="adm-links">' + linksHtml + '</nav>' +
      '<div class="adm-panel-foot"><button id="adm-lock-out" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg> Lock &amp; sign out</button></div>' +
    '</aside>';

  var holder = document.createElement('div');
  holder.innerHTML = markup;
  while (holder.firstChild) document.body.appendChild(holder.firstChild);

  var btn = document.getElementById('adm-btn');
  if (!btn) return;
  var lock = document.getElementById('adm-lock'),
      lockInput = document.getElementById('adm-lock-input'),
      lockBtn = document.getElementById('adm-lock-btn'),
      lockBox = document.getElementById('adm-lock-box'),
      lockErr = document.getElementById('adm-lock-error'),
      panel = document.getElementById('adm-panel'),
      scrim = document.getElementById('adm-scrim'),
      panelClose = document.getElementById('adm-panel-close'),
      signOut = document.getElementById('adm-lock-out');

  function authed() { try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function openPanel() { scrim.hidden = false; panel.classList.add('open'); panel.setAttribute('aria-hidden', 'false'); btn.setAttribute('aria-expanded', 'true'); document.body.style.overflow = 'hidden'; }
  function closePanel() { panel.classList.remove('open'); scrim.hidden = true; panel.setAttribute('aria-hidden', 'true'); btn.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; }
  function openLock() { lock.hidden = false; lockErr.textContent = ''; lockInput.value = ''; setTimeout(function () { lockInput.focus(); }, 30); }
  function closeLock() { lock.hidden = true; }
  function tryPass() {
    if (lockInput.value === PASS) { try { sessionStorage.setItem(KEY, '1'); } catch (e) {} closeLock(); openPanel(); }
    else { lockErr.textContent = 'Incorrect password. Try again.'; lockBox.classList.remove('adm-shake'); void lockBox.offsetWidth; lockBox.classList.add('adm-shake'); lockInput.select(); }
  }

  btn.addEventListener('click', function (e) { e.stopPropagation(); if (authed()) openPanel(); else openLock(); });
  lockBtn.addEventListener('click', tryPass);
  lockInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') tryPass(); });
  panelClose.addEventListener('click', closePanel);
  scrim.addEventListener('click', closePanel);
  signOut.addEventListener('click', function () { try { sessionStorage.removeItem(KEY); } catch (e) {} closePanel(); });
  lock.addEventListener('click', function (e) { if (e.target === lock) closeLock(); });
  document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (!lock.hidden) closeLock(); else if (panel.classList.contains('open')) closePanel(); });
})();
