/* ============================================================
   Security Molding — Part Library client (used by /upload and /library)
   Talks to /api/library (netlify/functions/library.mjs). The password is
   checked on the server (LIBRARY_PASSWORD), and remembered on this device
   so Julian only types it once per phone.
   ============================================================ */
(function () {
  var KEY = 'sm_library_pw';
  var CLOUD = 'dsbllwpbh';

  function pw() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function setPw(v) { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (e) {} }

  function call(action, data) {
    var body = Object.assign({ password: pw(), action: action }, data || {});
    return fetch('/api/library', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) { setPw(''); var e = new Error(j.error || 'Wrong password.'); e.auth = true; throw e; }
        if (!r.ok || !j.ok) throw new Error(j.error || ('Server error (' + r.status + ')'));
        return j;
      });
    }, function () { throw new Error('No connection. Check your signal and try again.'); });
  }

  function img(id, t) {
    return 'https://res.cloudinary.com/' + CLOUD + '/image/upload/' + (t || 'f_auto,q_auto,w_800') + '/' + id;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* Login overlay. Calls onOk() once the server accepts the password. */
  function login(onOk) {
    if (pw()) {
      call('check').then(onOk, function (e) { if (e.auth) show(); else { show(); err(e.message); } });
      return;
    }
    show();
    function err(m) { var p = document.getElementById('pl-err'); if (p) p.textContent = m; }
    function show() {
      if (document.getElementById('pl-login')) return;
      var d = document.createElement('div');
      d.id = 'pl-login';
      d.innerHTML =
        '<form id="pl-box" autocomplete="on">' +
        '<img src="assets/logo-security-molding-21spr2026-onblack.svg" alt="Security Molding">' +
        '<h2>Part Library</h2>' +
        '<p>Enter the library password. This device will remember it.</p>' +
        '<input id="pl-in" name="password" type="password" placeholder="Library password" autocomplete="current-password" required>' +
        '<button type="submit">Enter</button>' +
        '<p id="pl-err" role="alert"></p></form>';
      document.body.appendChild(d);
      document.body.style.overflow = 'hidden';
      var inp = document.getElementById('pl-in');
      setTimeout(function () { inp.focus(); }, 40);
      document.getElementById('pl-box').addEventListener('submit', function (ev) {
        ev.preventDefault();
        setPw(inp.value);
        err('Checking…');
        call('check').then(function () {
          d.remove(); document.body.style.overflow = ''; onOk();
        }, function (e) { err(e.message); inp.select(); });
      });
    }
  }

  window.PartLib = { call: call, img: img, esc: esc, login: login, cloud: CLOUD, logout: function () { setPw(''); location.reload(); } };
})();
