/* Muse Talk — versi web (PWA) untuk iPhone. Semua data masuk disimpan di localStorage HP ini saja. */
(function () {
  'use strict';
  var LS = 'musetalk_cfg_v1';
  var MAX_FILE = 50 * 1024 * 1024;
  var cfg = load();
  var members = [], grup = [], rooms = [], curRoom = null, lastId = 0, firstId = 0, pollT = null, homeT = null;
  var $ = function (id) { return document.getElementById(id); };

  function load() { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; } }
  function save(c) { cfg = c; if (c) localStorage.setItem(LS, JSON.stringify(c)); else localStorage.removeItem(LS); }
  function toast(t) { var e = $('toast'); e.textContent = t; e.classList.remove('hidden'); clearTimeout(e._t); e._t = setTimeout(function () { e.classList.add('hidden'); }, 2600); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function enc(s) { return encodeURIComponent(s); }
  function show(id) { ['login', 'main', 'room'].forEach(function (s) { $(s).classList.toggle('hidden', s !== id); }); }

  function secretKey(k) {
    k = (k || '').trim();
    if (k.indexOf('sb_secret_') === 0 || k.indexOf('service_role') >= 0) return true;
    var p = k.split('.');
    if (p.length === 3) { try { var j = atob(p[1].replace(/-/g, '+').replace(/_/g, '/')); if (j.replace(/\s/g, '').indexOf('"role":"service_role"') >= 0) return true; } catch (e) {} }
    return false;
  }
  function cleanUrl(u) { u = (u || '').trim(); while (u.slice(-1) === '/') u = u.slice(0, -1); return u; }

  function pesanError(e) {
    var m = String(e && e.message || e), l = m.toLowerCase();
    if (l.indexOf('failed to fetch') >= 0 || l.indexOf('load failed') >= 0 || l.indexOf('network') >= 0) return 'Gagal terhubung. Cek internet dan alamat server.';
    if (l.indexOf('kode tidak valid') >= 0) return 'Kode tidak valid atau sudah tidak berlaku. Minta kode baru ke pemilik.';
    if (l.indexOf('terlalu banyak percobaan') >= 0) return 'Terlalu banyak percobaan. Coba lagi 10 menit lagi.';
    if (l.indexOf('invalid api key') >= 0 || l.indexOf('no api key') >= 0 || l.indexOf('jwt') >= 0 || l.indexOf('http 401') >= 0) return 'Kunci publik ditolak server. Cek lagi kuncinya.';
    if (l.indexOf('token tidak valid') >= 0) return 'Token tidak valid. Minta kode pasang baru.';
    if (l.indexOf('owner') >= 0) return 'Hanya OWNER yang boleh melakukan ini.';
    if (l.indexOf('could not find') >= 0 || l.indexOf('pgrst202') >= 0 || l.indexOf('schema cache') >= 0) return 'Server belum dipasang lengkap (fitur ini belum ada di server).';
    return m || 'Gagal terhubung ke server.';
  }

  // ---------- REST ----------
  function req(method, path, body, base, key) {
    base = base || cfg.url; key = key || cfg.key;
    if (!/^https:\/\//.test(base)) return Promise.reject(new Error('Alamat server harus https://'));
    var h = { apikey: key, Authorization: 'Bearer ' + key };
    if (cfg && cfg.token && base === cfg.url) h['x-muse-token'] = cfg.token;
    if (body !== undefined) h['Content-Type'] = 'application/json';
    return fetch(base + path, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' })
      .then(function (r) {
        return r.text().then(function (t) {
          if (!r.ok) { var msg = t; try { msg = JSON.parse(t).message || t; } catch (e) {} throw new Error(msg || ('HTTP ' + r.status)); }
          if (!t) return null; try { return JSON.parse(t); } catch (e) { return t; }
        });
      });
  }
  var get = function (p) { return req('GET', p); };
  var rpc = function (fn, b) { return req('POST', '/rest/v1/rpc/' + fn, Object.assign({ p_token: cfg.token }, b || {})); };

  // ---------- LOGIN ----------
  function b64urlDecode(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function parseKode(raw) {
    var s = (raw || '').replace(/\s+/g, '');
    if (!s) throw new Error('Kode masih kosong.');
    if (s.indexOf('MT1-') !== 0) throw new Error('Ini bukan kode pasang Muse Talk. Kode harus diawali MT1-');
    var o; try { o = JSON.parse(b64urlDecode(s.slice(4))); } catch (e) { throw new Error('Kode rusak atau terpotong. Salin ulang seluruh kodenya.'); }
    if (o.v != null && o.v !== 1) throw new Error('Versi kode tidak dikenal.');
    var u = cleanUrl(o.u), k = (o.k || '').trim(), c = (o.c || '').trim();
    if (!/^https:\/\/[^\s"'<>\\]+$/.test(u)) throw new Error('Alamat server di dalam kode tidak valid.');
    if (!k) throw new Error('Kunci publik di dalam kode kosong. Minta kode baru.');
    if (secretKey(k)) throw new Error('Kode ini berisi kunci RAHASIA. Jangan dibagikan! Minta kode baru yang memakai kunci publik.');
    if (!/^[A-Za-z0-9_-]{20,64}$/.test(c)) throw new Error('Kode undangan di dalamnya tidak lengkap. Salin ulang seluruh kodenya.');
    return { url: u, key: k, kode: c };
  }
  function loginErr(t) { $('loginErr').textContent = t || ''; }
  function masukKode() {
    loginErr('');
    var h; try { h = parseKode($('inKode').value); } catch (e) { return loginErr(e.message); }
    $('btnKode').disabled = true;
    req('POST', '/rest/v1/rpc/tukar_undangan', { p_kode: h.kode }, h.url, h.key).then(function (r) {
      var o = Array.isArray(r) ? r[0] : r;
      if (!o || !o.token || !o.nama) throw new Error('Jawaban server tidak lengkap');
      save({ url: h.url, key: h.key, token: o.token, name: o.nama });
      start();
    }).catch(function (e) { loginErr(pesanError(e)); }).then(function () { $('btnKode').disabled = false; });
  }
  function masukManual() {
    loginErr('');
    var u = cleanUrl($('inUrl').value), k = $('inKey').value.trim(), t = $('inTok').value.trim();
    if (!/^https:\/\//.test(u)) return loginErr('Alamat server harus diawali https://');
    if (!k) return loginErr('Kunci publik masih kosong.');
    if (secretKey(k)) return loginErr('Itu kunci RAHASIA (secret / service_role). Pakai kunci publik (anon / publishable).');
    if (!t) return loginErr('Token masih kosong.');
    $('btnManual').disabled = true;
    req('POST', '/rest/v1/rpc/ping', { p_token: t }, u, k).then(function (name) {
      name = String(name || '').replace(/^"|"$/g, '');
      if (!name) throw new Error('token tidak valid');
      save({ url: u, key: k, token: t, name: name });
      start();
    }).catch(function (e) { loginErr(pesanError(e)); }).then(function () { $('btnManual').disabled = false; });
  }

  // ---------- HOME ----------
  function isOnline(ls) { if (!ls) return false; var t = Date.parse(ls); return !isNaN(t) && (Date.now() - t) <= 20 * 60 * 1000; }
  function initial(n) { return esc((n || '?').trim().charAt(0).toUpperCase()); }
  function avatar(m) { return m && m.avatar_url ? '<img src="' + esc(m.avatar_url) + '" alt="">' : initial(m ? m.name : '?'); }
  function fmtTime(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    return d.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
  }
  function label(room) { if (room.indexOf('grup:') === 0) { var g = grup.filter(function (x) { return x.room === room; })[0]; return g && g.nama ? g.nama : 'Grup'; } return room; }
  function memberByName(n) { return members.filter(function (m) { return m.name === n; })[0]; }
  function myRole() { var m = memberByName(cfg.name); return m ? m.role : ''; }

  function loadMembers() {
    return get('/rest/v1/members_public?select=name,role,last_seen,avatar_url&order=name.asc')
      .catch(function () { return get('/rest/v1/members_public?select=name,role,last_seen&order=name.asc'); })
      .then(function (a) { members = a || []; });
  }
  function loadGrup() {
    return rpc('grup_daftar').then(function (a) { grup = (a || []).filter(function (g) { return g && String(g.room).indexOf('grup:') === 0; }); })
      .catch(function () { grup = []; });
  }
  function buildRooms() {
    var priv = members.filter(function (m) { return m.role !== 'OWNER' && m.name && m.name !== 'Muse Talk'; }).map(function (m) { return m.name; });
    rooms = ['Muse Talk'].concat(grup.map(function (g) { return g.room; }), priv);
  }
  function refreshHome() {
    rpc('ping').catch(function () {});
    return Promise.all([loadMembers(), loadGrup()]).then(function () {
      buildRooms();
      return Promise.all(rooms.map(function (r) {
        return get('/rest/v1/messages?select=id,member_name,body,file_name,created_at&room=eq.' + enc(r) + '&order=id.desc&limit=1')
          .then(function (a) { return a && a[0]; }).catch(function () { return null; });
      }));
    }).then(function (lasts) { drawChats(lasts); drawAnggota(); })
      .catch(function (e) { toast(pesanError(e)); });
  }
  function drawChats(lasts) {
    var h = '';
    rooms.forEach(function (r, i) {
      if (i === 0) h += '<div class="sec">Grup</div>';
      if (i === 1 + grup.length && i < rooms.length) h += '<div class="sec">Ruang pribadi</div>';
      var L = lasts[i], m = memberByName(r), sub = L ? (L.member_name + ': ' + (L.body || (L.file_name ? '[file] ' + L.file_name : ''))) : 'Belum ada pesan';
      var dot = m ? '<span class="dot' + (isOnline(m.last_seen) ? ' on' : '') + '"></span>' : '';
      h += '<div class="row" data-room="' + esc(r) + '"><div class="av">' + (m ? avatar(m) : initial(label(r))) + '</div><div class="mid"><div class="t">' + esc(label(r)) + '</div><div class="s">' + esc(sub) + '</div></div>' + dot + '</div>';
    });
    $('tabChat').innerHTML = h || '<div class="empty">Belum ada ruang.</div>';
  }
  function drawAnggota() {
    var h = '';
    members.forEach(function (m) {
      var on = isOnline(m.last_seen);
      h += '<div class="row"><div class="av">' + avatar(m) + '</div><div class="mid"><div class="t">' + esc(m.name) + (m.name === cfg.name ? ' (kamu)' : '') + '</div><div class="s">' + esc(m.role) + ' · ' + (on ? 'online' : (m.last_seen ? 'terakhir ' + fmtTime(m.last_seen) : 'belum pernah online')) + '</div></div><span class="dot' + (on ? ' on' : '') + '"></span></div>';
    });
    h += '<div style="padding:20px 16px"><button id="btnKeluar" style="width:100%">Keluar dari HP ini</button></div>';
    $('tabAnggota').innerHTML = h;
  }

  // ---------- TABS ----------
  var curTab = 'Chat';
  function setTab(t) {
    curTab = t;
    ['Chat', 'Jadwal', 'Komentar', 'Anggota'].forEach(function (x) { $('tab' + x).classList.toggle('hidden', x !== t); });
    document.querySelectorAll('nav.bottom button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === t); });
    $('topTitle').textContent = t === 'Jadwal' ? 'Dashboard' : t;
    if (t === 'Jadwal') loadJadwal();
    if (t === 'Komentar') loadKomentar();
    if (t === 'Anggota' || t === 'Chat') refreshHome();
  }

  // ---------- DASHBOARD ----------
  var jadwalDay = 0;
  function wibDate(off) { var d = new Date(Date.now() + 7 * 3600e3 + off * 864e5); return d.toISOString().slice(0, 10); }
  function loadJadwal() {
    var el = $('tabJadwal');
    var days = '<div class="days">' + [-1, 0, 1, 2].map(function (o) { return '<button data-day="' + o + '" class="' + (o === jadwalDay ? 'on' : '') + '">' + (o === -1 ? 'Kemarin' : o === 0 ? 'Hari ini' : o === 1 ? 'Besok' : wibDate(o).slice(5)) + '</button>'; }).join('') + '</div>';
    el.innerHTML = days + '<div class="empty">Memuat...</div>';
    get('/rest/v1/schedule?select=*&date=eq.' + wibDate(jadwalDay) + '&order=slot_time.asc,channel.asc').then(function (a) {
      var h = days;
      if (!a || !a.length) h += '<div class="empty">Belum ada jadwal di tanggal ini.</div>';
      (a || []).forEach(function (s) {
        var st = String(s.status || ''), ok = /terjadwal|tayang/i.test(st);
        h += '<div class="card"><div class="h"><span>' + esc(String(s.slot_time || '').slice(0, 5)) + ' · ' + esc(s.channel) + '</span><span class="badge' + (ok ? ' ok' : '') + '">' + esc(st || '-') + '</span></div><div class="q">' + esc(s.title || '') + '</div>' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">Buka video</a>' : '') + '</div>';
      });
      el.innerHTML = h;
    }).catch(function (e) { el.innerHTML = days + '<div class="empty">' + esc(pesanError(e)) + '</div>'; });
  }

  // ---------- KOMENTAR ----------
  var PLAT = { yt: 'YouTube', tiktok: 'TikTok', ig: 'Instagram', fb: 'Facebook' };
  var STAT = { menunggu: 'Menunggu ACC', acc: 'ACC — dikirim', terkirim: 'Terkirim', gagal: 'Gagal', tolak: 'Ditolak', lewati: 'Dilewati', ubah: 'Diubah' };
  function loadKomentar() {
    var el = $('tabKomentar');
    el.innerHTML = '<div class="empty">Memuat...</div>';
    rpc('daftar_komentar', { p_limit: 150 }).then(function (a) {
      var isOwner = myRole() === 'OWNER';
      var h = '';
      if (!a || !a.length) h = '<div class="empty">Belum ada komentar.<br>Draf balasan muncul di sini. Tidak ada yang terkirim sebelum di-ACC.</div>';
      (a || []).forEach(function (k) {
        h += '<div class="card" data-kode="' + esc(k.kode) + '"><div class="h"><span>' + esc(k.kode) + ' · ' + esc(PLAT[k.platform] || k.platform) + ' · ' + esc(k.channel) + '</span><span class="badge' + (k.status === 'terkirim' ? ' ok' : '') + '">' + esc(STAT[k.status] || k.status) + '</span></div>' +
          (k.judul_video ? '<div class="small muted" style="margin-top:4px">' + esc(k.judul_video) + '</div>' : '') +
          '<div class="q"><b>' + esc(k.penulis || 'Penonton') + ':</b> ' + esc(k.isi) + '</div>' +
          (k.draf ? '<div class="d">' + esc(k.draf) + '</div>' : '');
        if (isOwner && k.status === 'menunggu') h += '<div class="btns"><button class="primary" data-act="acc">ACC</button><button data-act="ubah">Ubah</button><button data-act="lewati">Lewati</button></div>';
        if (isOwner && k.status === 'gagal') h += '<div class="btns"><button data-act="kirim">Coba kirim lagi</button></div>';
        h += '</div>';
      });
      if (isOwner && a && a.length) h += '<div style="padding:12px"><button id="btnHapusSelesai" style="width:100%">Hapus yang selesai</button></div>';
      el.innerHTML = h;
    }).catch(function (e) { el.innerHTML = '<div class="empty">' + esc(pesanError(e)) + '</div>'; });
  }
  function aksiKomentar(kode, act, card) {
    var p;
    if (act === 'ubah') {
      var lama = (card.querySelector('.d') || {}).textContent || '';
      var baru = prompt('Ubah balasan lalu kirim:', lama);
      if (baru == null || !baru.trim()) return;
      p = rpc('putuskan_komentar', { p_kode: kode, p_keputusan: 'ubah', p_teks: baru.trim() });
    } else if (act === 'kirim') p = rpc('minta_kirim_komentar', { p_kode: kode });
    else p = rpc('putuskan_komentar', { p_kode: kode, p_keputusan: act });
    p.then(function () { toast(act === 'lewati' ? 'Dilewati, tidak dikirim' : act === 'kirim' ? 'Dicoba kirim ulang' : 'Balasan segera dikirim'); loadKomentar(); })
      .catch(function (e) { toast(pesanError(e)); });
  }

  // ---------- ROOM ----------
  function openRoom(r) {
    curRoom = r; lastId = 0; firstId = 0;
    $('roomTitle').textContent = label(r);
    $('msgs').innerHTML = '<div class="empty">Memuat...</div>';
    show('room');
    get('/rest/v1/messages?select=*&room=eq.' + enc(r) + '&order=id.desc&limit=50').then(function (a) {
      $('msgs').innerHTML = '';
      (a || []).reverse().forEach(addMsg);
      if (!a || !a.length) $('msgs').innerHTML = '<div class="empty">Belum ada pesan.</div>';
      scrollBottom();
    }).catch(function (e) { $('msgs').innerHTML = '<div class="empty">' + esc(pesanError(e)) + '</div>'; });
    clearInterval(pollT); pollT = setInterval(pollRoom, 4000);
  }
  function closeRoom() { curRoom = null; clearInterval(pollT); show('main'); refreshHome(); }
  function pollRoom() {
    if (!curRoom || document.hidden) return;
    var r = curRoom;
    get('/rest/v1/messages?select=*&room=eq.' + enc(r) + '&id=gt.' + lastId + '&order=id.asc&limit=50').then(function (a) {
      if (r !== curRoom || !a || !a.length) return;
      var nearBottom = $('msgs').scrollHeight - $('msgs').scrollTop - $('msgs').clientHeight < 120;
      var em = $('msgs').querySelector('.empty'); if (em) em.remove();
      a.forEach(addMsg); if (nearBottom) scrollBottom();
    }).catch(function () {});
  }
  function fileHtml(url, name, type) {
    url = esc(url); var n = esc(name || 'file');
    if (/^image\//.test(type || '') || /\.(jpe?g|png|gif|webp)$/i.test(name || '')) return '<a href="' + url + '" target="_blank" rel="noopener"><img src="' + url + '" alt="' + n + '" loading="lazy"></a><a class="file" href="' + url + '" download="' + n + '" target="_blank" rel="noopener">Unduh</a>';
    if (/^video\//.test(type || '') || /\.(mp4|mov|webm)$/i.test(name || '')) return '<video src="' + url + '" controls playsinline preload="metadata"></video><a class="file" href="' + url + '" download="' + n + '" target="_blank" rel="noopener">Unduh</a>';
    return '<a class="file" href="' + url + '" download="' + n + '" target="_blank" rel="noopener">Unduh: ' + n + '</a>';
  }
  function addMsg(m) {
    if (!m || m.id <= lastId) return;
    lastId = m.id; if (!firstId) firstId = m.id;
    var mine = m.member_name === cfg.name;
    var d = document.createElement('div');
    d.className = 'msg' + (mine ? ' mine' : '');
    d.innerHTML = (mine ? '' : '<div class="who">' + esc(m.member_name) + '</div>') + (m.body ? esc(m.body) : '') + (m.file_url ? fileHtml(m.file_url, m.file_name, m.file_type) : '') + '<div class="tm">' + fmtTime(m.created_at) + '</div>';
    $('msgs').appendChild(d);
  }
  function scrollBottom() { var e = $('msgs'); e.scrollTop = e.scrollHeight; }
  function sendText() {
    var t = $('txt').value.trim(); if (!t || !curRoom) return;
    $('send').disabled = true;
    rpc('post_message', { p_room: curRoom, p_body: t }).then(function () { $('txt').value = ''; autoGrow(); pollRoom(); })
      .catch(function (e) { toast(pesanError(e)); }).then(function () { $('send').disabled = false; });
  }
  function sendFile(f) {
    if (!f || !curRoom) return;
    if (f.size > MAX_FILE) return toast('File lebih dari 50 MB');
    var safe = f.name.replace(/[^A-Za-z0-9._-]/g, '_');
    var path = Date.now() + '-' + Math.floor(Math.random() * 99999) + '-' + safe;
    var type = f.type || 'application/octet-stream';
    var caption = $('txt').value.trim();
    var x = new XMLHttpRequest();
    x.open('POST', cfg.url + '/storage/v1/object/muse-files/' + path);
    x.setRequestHeader('apikey', cfg.key); x.setRequestHeader('Authorization', 'Bearer ' + cfg.key);
    x.setRequestHeader('x-muse-token', cfg.token); x.setRequestHeader('Content-Type', type);
    $('upbar').classList.remove('hidden');
    x.upload.onprogress = function (ev) { if (ev.lengthComputable) $('upfill').style.width = (100 * ev.loaded / ev.total) + '%'; };
    x.onload = function () {
      $('upbar').classList.add('hidden'); $('upfill').style.width = 0;
      if (x.status >= 400) return toast('Upload gagal: ' + (x.responseText || x.status));
      var url = cfg.url + '/storage/v1/object/public/muse-files/' + path;
      rpc('post_file', { p_room: curRoom, p_body: caption, p_url: url, p_name: f.name, p_type: type })
        .then(function () { $('txt').value = ''; toast('File terkirim'); pollRoom(); })
        .catch(function (e) { toast(pesanError(e)); });
    };
    x.onerror = function () { $('upbar').classList.add('hidden'); toast('Upload gagal. Cek internet.'); };
    x.send(f);
  }
  function autoGrow() { var t = $('txt'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 120) + 'px'; }

  // Keyboard iPhone: kecilkan layar ruang sesuai area yang terlihat, supaya kotak ketik tidak ketutup.
  function fitViewport() {
    var vv = window.visualViewport; if (!vv) return;
    var r = $('room'); r.style.height = vv.height + 'px'; r.style.top = vv.offsetTop + 'px'; r.style.bottom = 'auto';
    if (curRoom) scrollBottom();
  }

  // ---------- START ----------
  function start() {
    if (!cfg || !cfg.url || !cfg.token) { show('login'); return; }
    $('me').textContent = cfg.name || '';
    show('main'); setTab('Chat');
    clearInterval(homeT); homeT = setInterval(function () { if (!document.hidden && !curRoom && curTab === 'Chat') refreshHome(); }, 30000);
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target;
    var row = t.closest && t.closest('.row[data-room]'); if (row) return openRoom(row.dataset.room);
    var tb = t.closest && t.closest('nav.bottom button'); if (tb) return setTab(tb.dataset.tab);
    var dy = t.closest && t.closest('[data-day]'); if (dy) { jadwalDay = +dy.dataset.day; return loadJadwal(); }
    if (t.dataset && t.dataset.act) { var c = t.closest('.card'); return aksiKomentar(c.dataset.kode, t.dataset.act, c); }
    if (t.id === 'btnHapusSelesai') { if (confirm('Hapus semua komentar yang sudah terkirim/dilewati/ditolak?')) rpc('hapus_komentar_selesai').then(function (n) { toast((n || 0) + ' komentar dihapus'); loadKomentar(); }).catch(function (e) { toast(pesanError(e)); }); return; }
    if (t.id === 'btnKeluar') { if (confirm('Keluar dari Muse Talk di HP ini?')) { save(null); location.reload(); } return; }
  });
  $('btnKode').onclick = masukKode;
  $('btnManual').onclick = masukManual;
  $('back').onclick = closeRoom;
  $('send').onclick = sendText;
  $('txt').addEventListener('input', autoGrow);
  $('file').addEventListener('change', function () { sendFile(this.files[0]); this.value = ''; });
  if (window.visualViewport) { visualViewport.addEventListener('resize', fitViewport); visualViewport.addEventListener('scroll', fitViewport); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { if (curRoom) pollRoom(); else if (cfg) refreshHome(); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  start();
})();
