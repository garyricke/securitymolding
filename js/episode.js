/* One Word: Plastics — draws an episode page. Used by /podcast (sample) and /record (draft preview).
   SMEpisode(el, { title, who, parts:[{name,img,bg,what}], audio?, duration }).
   Chapters and text are placeholders until transcription is built: nothing here is presented as
   something a person said. */
(function () {
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var nb = function (s) { s = esc(s).trim(); var i = s.lastIndexOf(' '); return i > 0 && s.length - i <= 16 ? s.slice(0, i) + '&nbsp;' + s.slice(i + 1) : s; };
  var img = function (p, t) { return 'https://res.cloudinary.com/dsbllwpbh/image/upload/' + t + '/f_auto,q_auto/' + p.img; };
  var fmt = function (s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  var PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  var SECS = [
    { at: 0, t: 'What this part does', x: 'The storyteller’s own words on what the part is and where you’d find it.' },
    { at: .16, t: 'Why someone needed it', x: 'Who asked for it and the problem they were trying to fix.' },
    { at: .34, t: 'How we made it', x: 'The mold, the material, the press and the people who worked on it.' },
    { at: .58, t: 'What went wrong', x: 'The challenge, what we tried, and what finally worked. A quote from the recording goes here, with a link to hear it.' },
    { at: .84, t: 'Where it is today', x: 'What happened next, and what the part taught us.' }
  ];
  window.SMEpisode = function (el, ep) {
    var d = ep.duration || 420, p0 = ep.parts[0];
    el.className = 'ep';
    el.innerHTML = '<div class="ep__hero"><div><div><h2>' + nb(ep.title) + '</h2><p class="by">Told by ' + nb(ep.who) + '</p>' +
      '<div class="pl"><div class="pl__row"><button type="button" class="pl__play" aria-label="Play">' + PLAY + '</button><div class="pl__mid"><p class="pl__now">' + SECS[0].t + '</p><input type="range" class="pl__bar" min="0" max="1000" value="0" aria-label="Place in the episode"><p class="pl__t">0:00 of ' + fmt(d) + '</p></div></div>' + (ep.audio ? '<audio preload="metadata"></audio>' : '') + '</div></div>' +
      '<img src="' + img(p0, 'c_fill,g_center,w_900,h_900') + '" alt="' + esc(p0.name) + '"></div></div>' +
      '<div class="ep__body"><nav class="chs" aria-label="Chapters"><h3>Chapters</h3><ol>' + SECS.map(function (s, i) { return '<li><button type="button" data-i="' + i + '">' + s.t + '<span>' + fmt(s.at * d) + '</span></button></li>'; }).join('') + '</ol></nav><div>' +
      SECS.map(function (s, i) { return '<section class="ep__sec" id="sec' + i + '"><h3>' + s.t + '</h3><div class="slot"><p>' + nb(s.x) + '</p></div></section>' + (i === 1 ? '<section class="ep__sec"><h3>See it up&nbsp;close</h3><div class="ep__parts">' + ep.parts.map(function (p) { return '<figure><img src="' + img(p, 'c_fill,g_center,w_640,h_800') + '" alt="' + esc(p.name) + '"><figcaption><b>' + nb(p.name) + '</b>' + nb(p.what || '') + '</figcaption></figure>'; }).join('') + '</div></section>' : ''); }).join('') +
      '<section class="ep__sec"><h3>Good to&nbsp;know</h3><div class="slot"><p>Background we look up, like the history of the part, how the material behaves, or the safety rules behind it. Every fact links to its&nbsp;source.</p></div></section>' +
      '<section class="ep__sec"><h3>Read the&nbsp;recording</h3><div class="slot"><p>The full written version, so people can read along or search&nbsp;it.</p></div></section>' +
      '<div class="ep__cta"><h3>Thinking about a part of your&nbsp;own?</h3><p>Describe it and we’ll show you parts from our shop that work in a similar&nbsp;way.</p><a class="btn btn--primary" href="match">Find parts like yours</a></div></div></div>';
    var au = el.querySelector('audio'), pb = el.querySelector('.pl__play'), bar = el.querySelector('.pl__bar'), tt = el.querySelector('.pl__t'), now = el.querySelector('.pl__now'), chs = el.querySelectorAll('.chs button'), pos = 0;
    function paint() {
      var i = 0; SECS.forEach(function (s, k) { if (pos >= s.at * d - .05) i = k; });
      bar.value = pos / d * 1000; tt.textContent = fmt(pos) + ' of ' + fmt(d); now.textContent = SECS[i].t;
      chs.forEach(function (b, k) { b.setAttribute('aria-current', String(k === i)); });
    }
    function seek(s) { pos = s; if (au) au.currentTime = s; paint(); }
    if (au) {
      au.src = ep.audio;
      au.addEventListener('timeupdate', function () { pos = au.currentTime; paint(); });
      ['play', 'pause', 'ended'].forEach(function (n) { au.addEventListener(n, function () { pb.innerHTML = au.paused ? PLAY : PAUSE; pb.setAttribute('aria-label', au.paused ? 'Play' : 'Pause'); }); });
    }
    pb.addEventListener('click', function () { if (au) { if (au.paused) au.play(); else au.pause(); } else now.textContent = 'Sample only. There’s no recording yet.'; });
    bar.addEventListener('input', function () { seek(bar.value / 1000 * d); });
    chs.forEach(function (b) { b.addEventListener('click', function () { seek(SECS[+b.dataset.i].at * d); el.querySelector('#sec' + b.dataset.i).scrollIntoView({ behavior: 'smooth' }); }); });
    paint();
  };
})();
