/*
 * অধ্যায়ের পেজ: data/chapter-NN.json পড়ে অডিও তালিকা আর MCQ দেখায়।
 * পেজের <body>-তে দুটো তথ্য থাকে:
 *   data-chapter="01"  (দুই অঙ্কে অধ্যায় নম্বর)
 *   data-root="../../" (সাইটের মূল ফোল্ডার পর্যন্ত পথ)
 *   data-level="n5"  (লেভেল; n5 ছাড়া অন্য লেভেলের ডেটা data/<লেভেল>/ ফোল্ডারে)
 * অডিও ফাইল: audio/n5/chapter-NN/001.mp3, 002.mp3 ...
 * ফাইল না থাকলে বোতামে "শীঘ্রই আসছে" দেখায়।
 */
(function () {
  'use strict';

  var body = document.body;
  var NN = body.getAttribute('data-chapter');
  var ROOT = body.getAttribute('data-root') || '../../';
  var LEVEL = body.getAttribute('data-level') || 'n5';
  // N5-এর ডেটা data/chapter-NN.json-এ; নতুন লেভেলের ডেটা data/n4/chapter-NN.json-এর মতো আলাদা ফোল্ডারে
  var DATA_URL = ROOT + 'data/' + (LEVEL === 'n5' ? '' : LEVEL + '/') + 'chapter-' + NN + '.json';
  var AUDIO_DIR = ROOT + 'audio/' + LEVEL + '/chapter-' + NN + '/';
  var LETTERS = ['ক', 'খ', 'গ', 'ঘ'];

  var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z" fill="currentColor"/></svg>';

  function bn(n) {
    return String(n).replace(/[0-9]/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; });
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var $ = function (id) { return document.getElementById(id); };

  function showError(msg) {
    var box = el('div', 'notice');
    box.appendChild(el('strong', null, 'পেজটা লোড হয়নি। '));
    box.appendChild(document.createTextNode(msg));
    $('app').innerHTML = '';
    $('app').appendChild(box);
  }

  /* ---------------- অডিও ---------------- */
  var current = null; // { audio, btn }

  function setBtn(btn, state) {
    btn.className = 'play ' + state;
    btn.disabled = state === 'soon' || state === 'checking';
    if (state === 'soon') {
      btn.textContent = 'শীঘ্রই আসছে';
      btn.setAttribute('aria-label', 'অডিও শীঘ্রই আসছে');
    } else if (state === 'checking') {
      btn.textContent = '…';
      btn.setAttribute('aria-label', 'অডিও খোঁজা হচ্ছে');
    } else if (state === 'playing') {
      btn.innerHTML = ICON_PAUSE;
      btn.setAttribute('aria-label', 'থামাও');
    } else {
      btn.innerHTML = ICON_PLAY;
      btn.setAttribute('aria-label', 'শোনো');
    }
  }

  function stopCurrent() {
    if (!current) return;
    current.audio.pause();
    current.audio.currentTime = 0;
    setBtn(current.btn, 'ready');
    current = null;
  }

  function onPlay(btn, url) {
    if (current && current.btn === btn) { stopCurrent(); return; }
    stopCurrent();
    var audio = btn._audio || (btn._audio = new Audio(url));
    audio.onended = function () { if (current && current.btn === btn) { setBtn(btn, 'ready'); current = null; } };
    audio.onerror = function () { if (current && current.btn === btn) current = null; setBtn(btn, 'soon'); };
    current = { audio: audio, btn: btn };
    setBtn(btn, 'playing');
    var p = audio.play();
    if (p && p.catch) p.catch(function () { if (current && current.btn === btn) current = null; setBtn(btn, 'soon'); });
  }

  // ফাইলটা আসলেই অডিও কিনা দেখে (কিছু সার্ভার না-থাকা ফাইলের জায়গায় HTML পেজ পাঠায়)
  function looksLikeAudio(res) {
    if (!res.ok) return false;
    var ct = (res.headers.get('content-type') || '').toLowerCase();
    return ct === '' || ct.indexOf('audio') !== -1 || ct.indexOf('mpeg') !== -1 || ct.indexOf('octet-stream') !== -1;
  }

  function checkAudio(url) {
    return fetch(url, { method: 'HEAD', cache: 'no-cache' }).then(function (res) {
      if (res.status === 405 || res.status === 501) {
        return fetch(url, { headers: { Range: 'bytes=0-1' }, cache: 'no-cache' }).then(looksLikeAudio);
      }
      return looksLikeAudio(res);
    }).catch(function () { return false; });
  }

  // একসাথে বেশি অনুরোধ না পাঠিয়ে ৬টা করে যাচাই
  function checkAll(jobs) {
    var i = 0;
    function next() {
      if (i >= jobs.length) return Promise.resolve();
      var job = jobs[i++];
      return checkAudio(job.url).then(function (ok) {
        setBtn(job.btn, ok ? 'ready' : 'soon');
        if (ok) job.btn.onclick = function () { onPlay(job.btn, job.url); };
      }).then(next);
    }
    var workers = [];
    for (var w = 0; w < 6; w++) workers.push(next());
    return Promise.all(workers);
  }

  function renderAudio(data, root) {
    var jobs = [];
    var total = 0;
    data.audio.forEach(function (g) {
      if (g.group) root.appendChild(el('h3', 'group-title', g.group));
      g.items.forEach(function (it) {
        total++;
        var row = el('div', 'line');
        row.id = 'line-' + it.no;
        row.appendChild(el('span', 'n', bn(it.no) + '.'));
        var b = el('div', 'body');
        var ja = el('div', 'ja', it.jp);
        ja.setAttribute('lang', 'ja');
        b.appendChild(ja);
        if (it.romaji) b.appendChild(el('div', 'ro', it.romaji));
        if (it.bn) b.appendChild(el('div', 'bn', it.bn));
        row.appendChild(b);
        var btn = el('button', 'play');
        btn.type = 'button';
        setBtn(btn, 'checking');
        row.appendChild(btn);
        root.appendChild(row);
        jobs.push({ btn: btn, url: AUDIO_DIR + it.file });
      });
    });
    $('audio-count').textContent = bn(total) + 'টা বাক্য';
    checkAll(jobs);
  }

  /* ---------------- MCQ ---------------- */
  function renderMcq(data, root) {
    var answered = 0, correct = 0, total = data.mcq.length;
    var scoreBox = $('score');
    var progress = $('mcq-progress');

    function updateProgress() {
      progress.textContent = bn(total) + 'টার মধ্যে ' + bn(answered) + 'টা করা হয়েছে';
    }

    function showScore() {
      scoreBox.innerHTML = '';
      scoreBox.hidden = false;
      scoreBox.appendChild(el('div', null, 'তোমার স্কোর'));
      scoreBox.appendChild(el('div', 'big', bn(correct) + ' / ' + bn(total)));
      var msg = correct === total ? 'দারুণ! সবগুলো ঠিক হয়েছে।'
        : correct >= Math.ceil(total / 2) ? 'ভালো হয়েছে। ভুলগুলো আরেকবার দেখে নাও।'
        : 'অধ্যায়টা আরেকবার পড়ে আবার চেষ্টা করো।';
      scoreBox.appendChild(el('p', null, msg));
      var again = el('button', 'btn', 'আবার চেষ্টা করো');
      again.type = 'button';
      again.onclick = function () { build(); root.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      scoreBox.appendChild(again);
    }

    function build() {
      answered = 0; correct = 0;
      root.innerHTML = '';
      scoreBox.hidden = true;
      updateProgress();
      data.mcq.forEach(function (q) {
        var box = el('div', 'q');
        var qt = el('p', 'qt');
        qt.appendChild(el('b', null, bn(q.no) + '.'));
        qt.appendChild(document.createTextNode(q.question));
        box.appendChild(qt);
        var opts = el('div', 'opts');
        var buttons = [];
        q.options.forEach(function (o, i) {
          var ob = el('button', 'opt');
          ob.type = 'button';
          ob.appendChild(el('span', 'k', LETTERS[i]));
          ob.appendChild(el('span', 'ot', o));
          ob.onclick = function () {
            buttons.forEach(function (x) { x.disabled = true; });
            buttons[q.answer].classList.add('right');
            var v;
            if (i === q.answer) {
              correct++;
              v = el('p', 'verdict ok', '✓ ঠিক উত্তর!');
            } else {
              ob.classList.add('wrong');
              v = el('p', 'verdict no', '✗ ভুল। সঠিক উত্তর: (' + LETTERS[q.answer] + ') ' + q.options[q.answer]);
            }
            if (q.explain) v.appendChild(el('span', null, ' (' + q.explain + ')'));
            box.appendChild(v);
            answered++;
            updateProgress();
            if (answered === total) showScore();
          };
          buttons.push(ob);
          opts.appendChild(ob);
        });
        box.appendChild(opts);
        root.appendChild(box);
      });
    }
    build();
  }

  /* ---------------- শুরু ---------------- */
  if (location.protocol === 'file:') {
    showError('ফাইলটা সরাসরি কম্পিউটার থেকে খোলা হয়েছে। এই পেজ ওয়েব সার্ভারে (হোস্টিংয়ে বা লোকাল সার্ভারে) রাখলে তবেই কাজ করবে। README দেখো।');
    return;
  }
  fetch(DATA_URL, { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      document.title = data.label + ': ' + data.title + ' | জাপানি ভাষা ' + LEVEL.toUpperCase();
      $('ch-label').textContent = data.label;
      $('ch-title').textContent = data.title;
      renderAudio(data, $('audio-list'));
      renderMcq(data, $('mcq-list'));
      $('loading').hidden = true;
      $('content').hidden = false;
    })
    .catch(function () {
      showError('অধ্যায়ের ডেটা (' + DATA_URL.replace(ROOT, '') + ') পাওয়া যায়নি। একটু পরে আবার চেষ্টা করো।');
    });
})();
