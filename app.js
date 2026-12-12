/* Muse Talk versi web (PWA) untuk iPhone, meniru tampilan & fitur APK.
   Semua data masuk (alamat server, kunci publik, token) hanya disimpan di localStorage HP ini. */
(function () {
  'use strict';
  var VERSI = 'web 2.0';
  var LS = 'musetalk_cfg_v1', LS_P = 'musetalk_pref_v1';
  var MAX_FILE = 50 * 1024 * 1024;
  var QUOTE = '\u21AA Balas ', FWD = '\u21AA Diteruskan dari ', ACC_TAG = '[ACC?]';
  var EMO = ['\uD83D\uDC4D', '\u2764\uFE0F', '\uD83D\uDD25', '\uD83D\uDE02', '\u2705'];
  var COL = ['#8B5CF6', '#06B6D4', '#F59E0B', '#EF4444', '#10B981', '#EC4899', '#3B82F6'];
  var HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var cfg = load(LS), pref = load(LS_P) || {};
  var members = [], grup = [], grupOk = true, rooms = [], lasts = {}, unread = {}, komPending = 0, komData = null, komFilter = 'Semua';
  var curTab = 'Chat', dashMode = 0, homeT = null;
  var $ = function (id) { return document.getElementById(id); };

  // ---------- util ----------
  function load(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function save(c) { cfg = c; if (c) localStorage.setItem(LS, JSON.stringify(c)); else localStorage.removeItem(LS); }
  function savePref() { localStorage.setItem(LS_P, JSON.stringify(pref)); }
  function P(k, d) { return pref[k] === undefined ? d : pref[k]; }
  function setP(k, v) { pref[k] = v; savePref(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function enc(s) { return encodeURIComponent(s); }
  function inList(a) { return '(' + a.map(function (x) { return '"' + String(x).replace(/["\\]/g, '') + '"'; }).join(',') + ')'; }
  function toast(t) { var e = $('toast'); e.textContent = t; e.classList.remove('hidden'); clearTimeout(e._t); e._t = setTimeout(function () { e.classList.add('hidden'); }, 2600); }
  function show(id) { ['login', 'main', 'room', 'page'].forEach(function (s) { $(s).classList.toggle('hidden', s !== id); }); }
  function col(n) { if (n === 'Muse Talk') return '#3B82F6'; var h = 0; String(n).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return COL[h % COL.length]; }
  function ini(n) { var p = String(n || '?').trim().split(/[\s&]+/).filter(Boolean); return ((p[0] || '?').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase(); }
  function mono() { var t = P('tema', 'putih'); return t === 'putih' || t === 'hitam'; }
  function avHtml(name, cls, isRoom) {
    var m = memberByName(name), st = mono() ? '' : ' style="background:' + col(name) + '"';
    var inner = m && m.avatar_url ? '<img src="' + esc(m.avatar_url) + '" alt="" loading="lazy">' : esc(isRoom && name === 'Muse Talk' ? '#' : ini(isRoom ? label(name) : name));
    return '<div class="av ' + (cls || '') + '"' + st + '>' + inner + '</div>';
  }
  function ms(iso) { var t = Date.parse(iso); return isNaN(t) ? 0 : t; }
  function wib(t) { return new Date(t + 7 * 3600e3); } // tampil pakai jam WIB
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function jam(iso) { var t = ms(iso); if (!t) return ''; var d = wib(t); return pad(d.getUTCHours()) + '.' + pad(d.getUTCMinutes()); }
  function dayKey(iso) { return wib(ms(iso)).toISOString().slice(0, 10); }
  function wibDate(off) { return wib(Date.now() + off * 864e5).toISOString().slice(0, 10); }
  function tglPanjang(key, tahun) { var d = new Date(key + 'T00:00:00Z'); return HARI[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + BULAN[d.getUTCMonth()] + (tahun ? ' ' + d.getUTCFullYear() : ''); }
  function dayLabel(key) { return key === wibDate(0) ? 'Hari ini' : key === wibDate(-1) ? 'Kemarin' : tglPanjang(key, true); }
  function listTime(iso) { var k = dayKey(iso); if (k === wibDate(0)) return jam(iso); if (k === wibDate(-1)) return 'Kemarin'; var d = new Date(k + 'T00:00:00Z'); return d.getUTCDate() + '/' + (d.getUTCMonth() + 1); }
  function isOnline(ls) { var t = ms(ls); return !!t && Date.now() - t <= 20 * 60e3; }
  function lastSeen(ls) {
    var t = ms(ls); if (!t) return 'belum pernah online';
    var m = Math.floor((Date.now() - t) / 60000);
    if (m < 20) return 'Online'; if (m < 60) return 'terakhir ' + m + ' menit lalu'; if (m < 1440) return 'terakhir ' + Math.floor(m / 60) + ' jam lalu';
    return 'terakhir ' + listTime(ls) + ' ' + jam(ls);
  }

  var IC = {
    chat: '<rect x="3" y="4" width="18" height="13" rx="6"/><path d="M8 17 6.5 21 12 17"/>',
    dash: '<rect x="3" y="3" width="8" height="8" rx="2.5"/><rect x="13" y="3" width="8" height="5" rx="2.5"/><rect x="13" y="10" width="8" height="11" rx="2.5"/><rect x="3" y="13" width="8" height="8" rx="2.5"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-5.5 12.5-5.5 13 0"/><circle cx="17" cy="9" r="2.6"/><path d="M17 14.2c2.5 0 4.5 1.8 4.5 4.8"/>',
    gear: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5"/><path d="M18.5 12H21M17.1 17.1l1.8 1.8M12 18.5V21M6.9 17.1l-1.8 1.8M5.5 12H3M6.9 6.9 5.1 5.1M12 5.5V3M17.1 6.9l1.8-1.8"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
    grid: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="M3.5 18 9 13l4 3.5 3-3 4.5 4.5"/>',
    mega: '<path d="M3 10v4h4l10 5V5L7 10z"/><path d="M20 9.5v5M7 14l1.5 6"/>',
    reply: '<rect x="3" y="4" width="18" height="13" rx="6"/><path d="M15 17l2.5 4L10 17M8 9h8M8 12.5h5"/>'
  };
  function svg(k, filled) { return '<svg viewBox="0 0 24 24" fill="' + (filled && k !== 'gear' && k !== 'search' ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="' + (filled ? 2.2 : 1.8) + '" stroke-linecap="round" stroke-linejoin="round">' + IC[k] + '</svg>'; }

  // ---------- lembar bawah, dialog ----------
  function sheet(title, items, top) {
    var h = '<div class="grab"></div>' + (top || '') + (title ? '<div class="st">' + esc(title) + '</div>' : '');
    items.forEach(function (it, i) { if (it) h += '<button class="si' + (it.red ? ' red' : '') + '" data-i="' + i + '">' + esc(it.t) + '</button>'; });
    $('sheet').innerHTML = h; $('sheetWrap').classList.remove('hidden');
    $('sheet').onclick = function (ev) {
      var b = ev.target.closest('[data-i]'); if (b) { closeSheet(); items[+b.dataset.i].f(); return; }
      var e = ev.target.closest('[data-emo]'); if (e && sheet.onEmo) { var fn = sheet.onEmo; closeSheet(); fn(e.dataset.emo); }
    };
  }
  function closeSheet() { $('sheetWrap').classList.add('hidden'); sheet.onEmo = null; }
  $('sheetWrap').addEventListener('click', function (ev) { if (ev.target === this) closeSheet(); });
  function dlg(o) {
    var h = '<h3>' + esc(o.title) + '</h3>' + (o.msg ? '<p>' + esc(o.msg) + '</p>' : '') + (o.html || '');
    if (o.input !== undefined) h += o.multi ? '<textarea id="dlgIn" placeholder="' + esc(o.ph || '') + '">' + esc(o.input) + '</textarea>' : '<input id="dlgIn" value="' + esc(o.input) + '" placeholder="' + esc(o.ph || '') + '">';
    h += '<div class="acts">' + (o.noCancel ? '' : '<button class="btn" data-x="0">' + esc(o.cancel || 'Batal') + '</button>') + (o.ok ? '<button class="btn ' + (o.danger ? 'danger' : 'primary') + '" data-x="1">' + esc(o.ok) + '</button>' : '') + '</div>';
    $('dlg').innerHTML = h; $('dlgWrap').classList.remove('hidden');
    var inp = $('dlgIn'); if (inp) setTimeout(function () { inp.focus(); }, 50);
    $('dlg').onclick = function (ev) {
      var b = ev.target.closest('[data-x]'); if (!b) { if (o.onClick) o.onClick(ev); return; }
      if (b.dataset.x === '1' && o.f) { var r = o.f(inp ? inp.value.trim() : null); if (r === false) return; }
      closeDlg();
    };
  }
  function closeDlg() { $('dlgWrap').classList.add('hidden'); }
  function confirmDlg(title, msg, ok, danger, f) { dlg({ title: title, msg: msg, ok: ok, danger: danger, f: f }); }

  // ---------- kunci & error ----------
  function secretKey(k) {
    k = (k || '').trim();
    if (k.indexOf('sb_secret_') === 0 || k.indexOf('service_role') >= 0) return true;
    var p = k.split('.');
    if (p.length === 3) { try { var j = atob(p[1].replace(/-/g, '+').replace(/_/g, '/')); if (j.replace(/\s/g, '').indexOf('"role":"service_role"') >= 0) return true; } catch (e) {} }
    return false;
  }
  function cleanUrl(u) { u = (u || '').trim(); while (u.slice(-1) === '/') u = u.slice(0, -1); return u; }
  function missing(e) { var l = String(e && e.message || e).toLowerCase(); return l.indexOf('could not find') >= 0 || l.indexOf('pgrst202') >= 0 || l.indexOf('schema cache') >= 0 || l.indexOf('does not exist') >= 0; }
  function pesanError(e) {
    var m = String(e && e.message || e), l = m.toLowerCase();
    if (l.indexOf('failed to fetch') >= 0 || l.indexOf('load failed') >= 0 || l.indexOf('network') >= 0) return 'Gagal terhubung. Cek internet dan alamat server.';
    if (l.indexOf('kode tidak valid') >= 0) return 'Kode tidak valid atau sudah tidak berlaku. Minta kode baru ke pemilik.';
    if (l.indexOf('terlalu banyak percobaan') >= 0) return 'Terlalu banyak percobaan. Coba lagi 10 menit lagi.';
    if (l.indexOf('invalid api key') >= 0 || l.indexOf('no api key') >= 0 || l.indexOf('jwt') >= 0 || l.indexOf('http 401') >= 0) return 'Kunci publik ditolak server. Cek lagi kuncinya.';
    if (l.indexOf('token tidak valid') >= 0) return 'Token tidak valid. Minta kode pasang baru.';
    if (l.indexOf('owner') >= 0) return 'Hanya OWNER yang boleh melakukan ini.';
    if (missing(e)) return 'Fitur ini belum ada di server.';
    return m.length > 160 ? m.slice(0, 160) : (m || 'Gagal terhubung ke server.');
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
          if (!r.ok) { var msg = t; try { var j = JSON.parse(t); msg = (j.code ? j.code + ' ' : '') + (j.message || t); } catch (e) {} throw new Error(msg || ('HTTP ' + r.status)); }
          if (!t) return null; try { return JSON.parse(t); } catch (e) { return t; }
        });
      });
  }
  var get = function (p) { return req('GET', p); };
  var rpc = function (fn, b) { return req('POST', '/rest/v1/rpc/' + fn, Object.assign({ p_token: cfg.token }, b || {})); };
  function unq(s) { return String(s == null ? '' : s).replace(/^"|"$/g, ''); }
  function upload(file, path, type, onProg) {
    return new Promise(function (ok, no) {
      var x = new XMLHttpRequest();
      x.open('POST', cfg.url + '/storage/v1/object/muse-files/' + path);
      x.setRequestHeader('apikey', cfg.key); x.setRequestHeader('Authorization', 'Bearer ' + cfg.key);
      x.setRequestHeader('x-muse-token', cfg.token); x.setRequestHeader('Content-Type', type);
      if (onProg) x.upload.onprogress = function (ev) { if (ev.lengthComputable) onProg(ev.loaded / ev.total); };
      x.onload = function () { if (x.status >= 400) no(new Error('Upload gagal: ' + (x.responseText || x.status).toString().slice(0, 120))); else ok(cfg.url + '/storage/v1/object/public/muse-files/' + path); };
      x.onerror = function () { no(new Error('Upload gagal. Cek internet.')); };
      x.send(file);
    });
  }

  // ---------- MASUK ----------
  function b64urlDecode(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function b64urlEncode(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function buildKode(url, key, kode) { return 'MT1-' + b64urlEncode(JSON.stringify({ v: 1, u: cleanUrl(url), k: key, c: kode })); }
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
      name = unq(name);
      if (!name) throw new Error('token tidak valid');
      save({ url: u, key: k, token: t, name: name });
      start();
    }).catch(function (e) { loginErr(pesanError(e)); }).then(function () { $('btnManual').disabled = false; });
  }

  // ---------- DATA ----------
  function label(room) { if (String(room).indexOf('grup:') === 0) { var g = grupOf(room); return g && g.nama ? g.nama : 'Grup'; } return room; }
  function grupOf(room) { return grup.filter(function (x) { return x.room === room; })[0]; }
  function isGrup(r) { return String(r).indexOf('grup:') === 0; }
  function isPrivate(r) { return r !== 'Muse Talk' && !isGrup(r); }
  function memberByName(n) { return members.filter(function (m) { return m.name === n; })[0]; }
  function isOwner() { var m = memberByName(cfg.name); return !!m && m.role === 'OWNER'; }
  function muses() { return members.filter(function (m) { return m.role !== 'OWNER' && m.name && m.name !== 'Muse Talk'; }); }
  function privRooms() { return muses().map(function (m) { return m.name; }).filter(function (n) { return isOwner() || n === cfg.name; }); }
  function loadMembers() {
    return get('/rest/v1/members_public?select=name,role,last_seen,avatar_url&order=name.asc')
      .catch(function () { return get('/rest/v1/members_public?select=name,role,last_seen&order=name.asc'); })
      .then(function (a) { members = a || []; });
  }
  function loadGrup() {
    return rpc('grup_daftar').then(function (a) { grupOk = true; grup = (a || []).filter(function (g) { return g && String(g.room).indexOf('grup:') === 0; }); })
      .catch(function (e) { if (missing(e)) grupOk = false; grup = []; });
  }
  function readId(r) { return (P('read', {}))[r] || 0; }
  function markRead(r, id) { var o = P('read', {}); if (id > (o[r] || 0)) { o[r] = id; setP('read', o); } unread[r] = 0; }
  function isMuted(r) { return !!(P('mute', {}))[r]; }
  function refreshHome() {
    rpc('ping').catch(function () {});
    return Promise.all([loadMembers(), loadGrup()]).then(function () {
      rooms = ['Muse Talk'].concat(grup.map(function (g) { return g.room; }), privRooms());
      return Promise.all(rooms.map(function (r) {
        return get('/rest/v1/messages?select=id,member_name,body,file_name,created_at&room=eq.' + enc(r) + '&order=id.desc&limit=1')
          .then(function (a) {
            var L = a && a[0]; lasts[r] = L || null;
            if (!L) { unread[r] = 0; return; }
            var rd = readId(r);
            if (!rd) { markRead(r, L.id); return; }
            if (L.id <= rd) { unread[r] = 0; return; }
            return get('/rest/v1/messages?select=id,member_name&room=eq.' + enc(r) + '&id=gt.' + rd + '&limit=99')
              .then(function (x) { unread[r] = (x || []).filter(function (m) { return m.member_name !== cfg.name; }).length; });
          }).catch(function () {});
      }));
    }).then(function () { if (curTab === 'Chat') drawChats(); if (curTab === 'Anggota') drawAnggota(); })
      .catch(function (e) { if (curTab === 'Chat' && !rooms.length) $('tabChat').innerHTML = '<div class="empty">' + esc(pesanError(e)) + '</div>'; });
  }
  function cleanBody(b, fn) {
    b = b || '';
    if (b.indexOf(QUOTE) === 0) { var nl = b.indexOf('\n'); b = nl < 0 ? '' : b.slice(nl + 1); }
    var fwd = false; if (b.indexOf(FWD) === 0) { var n2 = b.indexOf('\n'); fwd = true; b = n2 < 0 ? '' : b.slice(n2 + 1); }
    var acc = b.indexOf(ACC_TAG) >= 0; b = b.split(ACC_TAG).join('').trim();
    if (!b && fn) b = '\uD83D\uDCCE ' + fn;
    if (fwd) b = 'Diteruskan: ' + b; if (acc) b = 'Minta ACC: ' + b;
    return b;
  }

  // ---------- HEADER & NAV ----------
  var TABS = [['Chat', 'Chat', 'chat'], ['Dash', 'Dashboard', 'dash'], ['Komentar', 'Komentar', 'reply'], ['Anggota', 'Anggota', 'people'], ['Set', 'Pengaturan', 'gear']];
  function drawNav() {
    $('nav').innerHTML = TABS.map(function (t) {
      var on = t[0] === curTab;
      return '<button data-tab="' + t[0] + '" class="' + (on ? 'on' : '') + '"><span class="nav-i">' + svg(t[2], on) + '</span><span class="lb">' + t[1] + '</span>' + (t[0] === 'Komentar' && komPending ? '<span class="nbadge">' + (komPending > 99 ? '99+' : komPending) + '</span>' : '') + '</button>';
    }).join('');
  }
  function drawHeader() {
    var t = TABS.filter(function (x) { return x[0] === curTab; })[0];
    $('hTitle').textContent = t[1];
    $('hSub').textContent = curTab === 'Dash' || curTab === 'Komentar' ? tglPanjang(wibDate(0)) : 'Muse Talk \u00B7 ' + (cfg.name || '');
    var r = '';
    if (curTab === 'Chat') r = '<button class="ibtn" data-act="cariSemua" aria-label="Cari semua">' + svg('search') + '</button><button class="ibtn" data-act="siaran" aria-label="Kirim ke banyak room">' + svg('mega') + '</button>';
    if (curTab === 'Dash') r = '<div class="seg">' + ['Hari ini', 'Besok', 'Minggu'].map(function (s, i) { return '<button data-dm="' + i + '" class="' + (i === dashMode ? 'on' : '') + '">' + s + '</button>'; }).join('') + '</div>';
    $('hRight').innerHTML = r;
  }
  function setTab(t) {
    curTab = t;
    ['Chat', 'Dash', 'Komentar', 'Anggota', 'Set'].forEach(function (x) { $('tab' + x).classList.toggle('hidden', x !== t); });
    drawNav(); drawHeader();
    if (t === 'Chat') { drawChats(); refreshHome(); }
    if (t === 'Dash') loadDash();
    if (t === 'Komentar') loadKomentar();
    if (t === 'Anggota') { drawAnggota(); refreshHome(); }
    if (t === 'Set') drawSet();
  }

  // ---------- TAB CHAT ----------
  function statusMuse(compact) {
    var l = muses(); if (!l.length) return '';
    var on = l.filter(function (m) { return isOnline(m.last_seen); }).length;
    var h = '<div class="smuse"><div class="hd">Status Muse<span>' + on + ' online</span></div>';
    l.forEach(function (m) {
      var o = isOnline(m.last_seen), t = ms(m.last_seen), mn = Math.floor((Date.now() - t) / 60000);
      var lb = o ? 'online \u00B7 ' + (mn < 2 ? 'baru saja' : mn + ' menit lalu') : (t ? lastSeen(m.last_seen).replace('terakhir ', 'aktif ') : 'belum pernah aktif');
      var tap = privRooms().indexOf(m.name) >= 0;
      h += '<div class="it"' + (tap ? ' data-room="' + esc(m.name) + '"' : '') + '><div class="ring' + (o ? ' on' : '') + '">' + avHtml(m.name, 'av34') + '</div><div style="flex:1;min-width:0"><div class="nm">' + esc(m.name) + '</div><div class="small ' + (o ? 'on-t' : 'muted') + '">' + esc(lb) + '</div></div>' + (tap ? '<span class="chev">\u203A</span>' : '') + '</div>';
    });
    return h + '</div>';
  }
  function roomRow(r) {
    var L = lasts[r], m = memberByName(r), pv = 'Belum ada pesan';
    if (L) pv = (L.member_name === cfg.name ? 'Kamu' : L.member_name) + ': ' + cleanBody(L.body, L.file_name);
    var sub = isPrivate(r) && m ? '<div class="pv small">' + esc(lastSeen(m.last_seen)) + '</div>' : '';
    var u = unread[r] || 0;
    var avBlock = isPrivate(r) && m ? '<div class="ring' + (isOnline(m.last_seen) ? ' on' : '') + '" style="padding:0;border-width:2px">' + avHtml(r, '', true) + '</div>' : avHtml(r, '', true);
    return '<div class="card rrow" data-room="' + esc(r) + '">' + avBlock + '<div class="mid"><div class="t1"><span class="tt">' + esc(label(r)) + '</span><span class="tm">' + (L ? listTime(L.created_at) : '') + '</span></div><div class="t2"><div class="pv" style="flex:1">' + esc(pv) + '</div>' + (isMuted(r) ? '<span class="muteic">bisu</span>' : '') + (u ? '<span class="unread">' + (u > 98 ? '99+' : u) + '</span>' : '') + '</div>' + sub + '</div></div>';
  }
  function drawChats() {
    if (!cfg) return;
    var h = statusMuse();
    h += '<div class="sec"><b>Grup</b><span>semua anggota</span></div>' + roomRow('Muse Talk');
    if (grup.length || (isOwner() && grupOk)) {
      h += '<div class="sec"><b>Grup Khusus</b><span>hanya anggota terpilih + OWNER</span></div>';
      grup.forEach(function (g) { h += roomRow(g.room); });
      if (isOwner() && grupOk) h += '<button class="outl" data-act="buatGrup">+ Buat grup</button>';
    }
    var pr = privRooms();
    if (pr.length) { h += '<div class="sec"><b>Ruang Pribadi</b><span>1-on-1 tiap anggota</span></div>'; pr.forEach(function (r) { h += roomRow(r); }); }
    h += '<div class="hint">Tahan room untuk bisukan, galeri file' + (isOwner() ? ', atau atur grup' : '') + '.</div>';
    $('tabChat').innerHTML = h;
  }
  function roomMenu(r) {
    var mu = isMuted(r);
    sheet(label(r), [
      { t: mu ? 'Aktifkan notifikasi' : 'Bisukan', f: function () { var o = P('mute', {}); if (mu) delete o[r]; else o[r] = 1; setP('mute', o); drawChats(); toast(mu ? 'Notifikasi aktif' : 'Room dibisukan'); } },
      { t: 'Buka ruang', f: function () { openRoom(r); } },
      { t: 'Galeri file', f: function () { openGallery(r); } },
      isGrup(r) ? { t: 'Atur grup', f: function () { aturGrup(r); } } : null
    ]);
  }
  function siaran() {
    var rs = rooms.slice();
    var h = '<textarea id="sirTxt" placeholder="Tulis pesan untuk beberapa room…"></textarea><div style="margin-top:10px">' + rs.map(function (r, i) { return '<label class="chk"><span>' + esc(label(r)) + '</span><input type="checkbox" class="sw" data-sr="' + i + '"' + (r === 'Muse Talk' ? ' checked' : '') + '></label>'; }).join('') + '</div>';
    dlg({ title: 'Kirim ke banyak room', html: h, ok: 'Kirim', f: function () {
      var t = $('sirTxt').value.trim(); if (!t) { toast('Pesan masih kosong'); return false; }
      var pick = rs.filter(function (r, i) { var c = document.querySelector('[data-sr="' + i + '"]'); return c && c.checked; });
      if (!pick.length) { toast('Pilih minimal 1 room'); return false; }
      var ok = 0;
      pick.reduce(function (p, r) { return p.then(function () { return rpc('post_message', { p_room: r, p_body: t }).then(function () { ok++; }).catch(function () {}); }); }, Promise.resolve())
        .then(function () { toast('Terkirim ke ' + ok + ' dari ' + pick.length + ' room'); refreshHome(); });
    } });
  }

  // ---------- RUANG CHAT ----------
  var R = null; // state ruang aktif
  function newRoomState(r) { return { room: r, msgs: {}, ids: [], lastId: 0, firstId: 0, hasMore: true, loadingOld: false, reacts: {}, pin: 0, reply: null, typing: [], tick: 0, newCnt: 0, lastTypeSent: 0 }; }
  function roomMembers(r) {
    if (r === 'Muse Talk') return members.map(function (m) { return m.name; });
    if (isGrup(r)) { var g = grupOf(r); var a = (g && g.anggota || []).slice(); members.forEach(function (m) { if (m.role === 'OWNER' && a.indexOf(m.name) < 0) a.push(m.name); }); return a; }
    var own = members.filter(function (m) { return m.role === 'OWNER'; }).map(function (m) { return m.name; });
    return [r].concat(own);
  }
  function roomSubNormal(r) {
    if (isPrivate(r)) {
      var other = r === cfg.name ? (members.filter(function (m) { return m.role === 'OWNER'; })[0] || {}) : memberByName(r) || {};
      return other.name ? (r === cfg.name ? other.name + ' \u00B7 ' : '') + lastSeen(other.last_seen) : '';
    }
    var a = roomMembers(r), on = a.filter(function (n) { var m = memberByName(n); return m && isOnline(m.last_seen); }).length;
    return on + ' online \u00B7 ' + a.length + ' anggota';
  }
  function drawRoomHead() {
    var r = R.room;
    $('roomTitle').textContent = label(r);
    $('rAv').outerHTML = avHtml(r, 'av40', true).replace('class="av', 'id="rAv" class="av');
    var s = $('roomSub');
    if (R.typing.length) { s.textContent = (isPrivate(r) && R.typing.length === 1 ? '' : R.typing.join(', ') + ' ') + 'sedang mengetik\u2026'; s.classList.add('typing'); }
    else { s.textContent = roomSubNormal(r); s.classList.remove('typing'); }
  }
  function drawChips() {
    var r = R.room, h = '';
    if (!isPrivate(r)) h += '<button class="chip on" data-act="ringkas">\u2728 Ringkas</button>';
    ['Absen', 'Jadwal hari ini', 'Status upload'].forEach(function (c) { h += '<button class="chip" data-quick="' + esc(c) + '">' + c + '</button>'; });
    $('chips').innerHTML = h;
    $('txt').placeholder = isPrivate(r) ? 'Pesan ke ' + (r === cfg.name ? 'OWNER' : r) + '\u2026' : isGrup(r) ? 'Pesan ke ' + label(r) + '\u2026 (@ untuk tag)' : 'Ketik pesan\u2026 (@ untuk tag)';
  }
  function openRoom(r, jump) {
    R = newRoomState(r);
    show('room'); drawRoomHead(); drawChips(); setReply(null); closeRSearch();
    $('pinBar').classList.add('hidden'); $('downBtn').classList.add('hidden');
    $('msgs').innerHTML = '<div class="empty">Memuat\u2026</div>';
    get('/rest/v1/messages?select=*&room=eq.' + enc(r) + '&order=id.desc&limit=60').then(function (a) {
      if (!R || R.room !== r) return;
      a = (a || []).reverse(); R.hasMore = a.length >= 60;
      a.forEach(putMsg); render(true);
      markRead(r, R.lastId);
      loadReacts(); loadPin();
      if (jump) jumpTo(jump);
    }).catch(function (e) { $('msgs').innerHTML = '<div class="empty">' + esc(pesanError(e)) + '</div>'; });
    sendBtnState();
  }
  function closeRoom() {
    if (R && R.lastTypeSent) rpc('set_typing', { p_room: R.room, p_seconds: 0 }).catch(function () {});
    R = null; show('main'); setTab(curTab);
  }
  function putMsg(m) {
    if (!m || !m.id) return;
    if (!R.msgs[m.id]) R.ids.push(m.id);
    R.msgs[m.id] = m;
    if (m.id > R.lastId) R.lastId = m.id;
    if (!R.firstId || m.id < R.firstId) R.firstId = m.id;
  }
  function nearBottom() { var e = $('msgs'); return e.scrollHeight - e.scrollTop - e.clientHeight < 140; }
  function scrollBottom() { var e = $('msgs'); e.scrollTop = e.scrollHeight; }
  function render(toBottom, keepFromTop) {
    var e = $('msgs'), oldH = e.scrollHeight, oldT = e.scrollTop, stick = toBottom || nearBottom();
    R.ids.sort(function (a, b) { return a - b; });
    var h = R.hasMore ? '<div class="dsep"><span data-act="older">Muat pesan lama</span></div>' : '';
    var prevDay = '', prev = null;
    R.ids.forEach(function (id) {
      var m = R.msgs[id], dk = dayKey(m.created_at);
      if (dk !== prevDay) { h += '<div class="dsep"><span>' + esc(dayLabel(dk)) + '</span></div>'; prevDay = dk; prev = null; }
      var cont = prev && prev.member_name === m.member_name && ms(m.created_at) - ms(prev.created_at) < 5 * 60e3;
      h += msgHtml(m, cont); prev = m;
    });
    if (!R.ids.length) h += '<div class="empty">Belum ada pesan. Sapa duluan.</div>';
    if (R.typing.length) h += '<div class="mrow typingrow"><div class="avs">' + avHtml(R.typing[0], 'av30') + '</div><div class="bub"><i></i><i></i><i></i></div></div>';
    e.innerHTML = h;
    if (keepFromTop) e.scrollTop = e.scrollHeight - oldH + oldT;
    else if (stick) scrollBottom(); else e.scrollTop = oldT;
  }
  function splitQuote(body) {
    if (!body || body.indexOf(QUOTE) !== 0) return null;
    var nl = body.indexOf('\n'); if (nl < 0) return null;
    var first = body.slice(QUOTE.length, nl), c = first.indexOf(': ');
    return [c < 0 ? first : first.slice(0, c), c < 0 ? '' : first.slice(c + 2), body.slice(nl + 1)];
  }
  function plain(m) {
    var b = m.body || '', q = splitQuote(b); if (q) b = q[2];
    if (!b.trim() && m.file_name) b = '[file] ' + m.file_name;
    return b;
  }
  function richText(t) {
    var names = members.map(function (m) { return m.name; }).sort(function (a, b) { return b.length - a.length; });
    var out = '', re = /https?:\/\/[^\s<>"']+/gi, last = 0, mm;
    function txt(s) {
      s = esc(s);
      names.concat(['all']).forEach(function (n) {
        var en = esc(n); if (!en) return;
        s = s.split('@' + en).join('\u0001' + n + '\u0002');
      });
      return s.replace(/\u0001([^\u0002]*)\u0002/g, function (_, n) { var me = n === cfg.name || n === 'all'; return '<span class="men' + (me ? ' me' : '') + '">@' + esc(n) + '</span>'; });
    }
    while ((mm = re.exec(t))) { out += txt(t.slice(last, mm.index)); var u = mm[0]; out += '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(u) + '</a>'; last = mm.index + u.length; }
    return out + txt(t.slice(last));
  }
  function ytId(t) { var m = /(?:youtube\.com\/(?:shorts\/|watch\?v=|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(t || ''); return m ? m[1] : null; }
  function isImg(m) { return /^image\//.test(m.file_type || '') || /\.(jpe?g|png|gif|webp|heic)$/i.test(m.file_name || ''); }
  function isVid(m) { return /^video\//.test(m.file_type || '') || /\.(mp4|mov|webm|m4v)$/i.test(m.file_name || ''); }
  function fileHtml(m) {
    var u = esc(m.file_url), n = esc(m.file_name || 'file');
    if (isImg(m)) return '<img class="ph" src="' + u + '" alt="' + n + '" loading="lazy" data-view="' + u + '">';
    if (isVid(m)) return '<video src="' + u + '" controls playsinline preload="metadata"></video>';
    return '<a class="fbox" href="' + u + '" target="_blank" rel="noopener" download="' + n + '">\uD83D\uDCCE <span>' + n + '</span></a>';
  }
  function msgHtml(m, cont) {
    var mine = m.member_name === cfg.name, body = m.body || '', q = splitQuote(body), h = '';
    if (q) { h += '<div class="quote"><b>' + esc(q[0]) + '</b>' + esc(q[1]) + '</div>'; body = q[2]; }
    if (body.indexOf(FWD) === 0) { var nl = body.indexOf('\n'); h += '<div class="fwd">' + esc(nl < 0 ? body : body.slice(0, nl)) + '</div>'; body = nl < 0 ? '' : body.slice(nl + 1); }
    var acc = body.indexOf(ACC_TAG) >= 0; if (acc) body = body.split(ACC_TAG).join('').replace(/\n{3,}/g, '\n\n').trim();
    if (body) h += richText(body);
    if (m.file_url) h += fileHtml(m);
    var y = ytId(body); if (y) h += '<a class="lcard" href="https://www.youtube.com/watch?v=' + y + '" target="_blank" rel="noopener"><img src="https://img.youtube.com/vi/' + y + '/hqdefault.jpg" alt="" loading="lazy"><div>YouTube</div></a>';
    else if (/tiktok\.com\//i.test(body)) { var tu = (/https?:\/\/[^\s]*tiktok\.com\/[^\s]*/i.exec(body) || [''])[0]; if (tu) h += '<a class="lcard" href="' + esc(tu) + '" target="_blank" rel="noopener"><div>TikTok \u00B7 buka video</div></a>'; }
    if (acc && !mine) {
      var st = (P('acc', {}))[m.id];
      h += st ? '<div class="accdone">' + (st === 'ACC' ? 'Kamu sudah ACC' : 'Kamu menolak') + '</div>' : '<div class="accrow"><button class="y" data-acc="ACC" data-id="' + m.id + '">ACC</button><button data-acc="Tolak" data-id="' + m.id + '">Tolak</button></div>';
    }
    h += '<div class="tm">' + (m.edited_at ? 'diedit \u00B7 ' : '') + jam(m.created_at) + '</div>';
    var rx = R.reacts[m.id];
    if (rx && rx.length) {
      var cnt = {}, my = {};
      rx.forEach(function (x) { cnt[x.emoji] = (cnt[x.emoji] || 0) + 1; if (x.member_name === cfg.name) my[x.emoji] = 1; });
      h += '<div class="reacts">' + Object.keys(cnt).map(function (e) { return '<button class="rc' + (my[e] ? ' my' : '') + '" data-rx="' + esc(e) + '" data-id="' + m.id + '">' + e + ' ' + cnt[e] + '</button>'; }).join('') + '</div>';
    }
    var who = !mine && !cont ? '<div class="who">' + esc(m.member_name) + '</div>' : '';
    var av = mine ? '' : '<div class="avs">' + (cont ? '' : avHtml(m.member_name, 'av30')) + '</div>';
    return '<div class="mrow' + (mine ? ' mine' : '') + (cont ? ' cont' : '') + '" data-mid="' + m.id + '">' + av + '<div class="bub">' + who + h + '</div></div>';
  }
  function loadOlder(done) {
    if (!R || R.loadingOld || !R.hasMore) return Promise.resolve();
    R.loadingOld = true; var r = R.room;
    return get('/rest/v1/messages?select=*&room=eq.' + enc(r) + '&id=lt.' + R.firstId + '&order=id.desc&limit=60').then(function (a) {
      if (!R || R.room !== r) return;
      a = a || []; R.hasMore = a.length >= 60; a.forEach(putMsg); render(false, true); loadReacts();
    }).catch(function (e) { toast(pesanError(e)); }).then(function () { if (R) R.loadingOld = false; if (done) done(); });
  }
  function pollRoom() {
    if (!R || document.hidden) return;
    var r = R.room; R.tick++;
    get('/rest/v1/messages?select=*&room=eq.' + enc(r) + '&id=gt.' + R.lastId + '&order=id.asc&limit=50').then(function (a) {
      if (!R || R.room !== r || !a || !a.length) return;
      var nb = nearBottom(), fresh = a.filter(function (m) { return !R.msgs[m.id] && m.member_name !== cfg.name; }).length;
      a.forEach(putMsg); render(nb);
      if (nb) markRead(r, R.lastId); else if (fresh) { R.newCnt += fresh; $('downBtn').textContent = R.newCnt + ' pesan baru \u2193'; $('downBtn').classList.remove('hidden'); }
    }).catch(function () {});
    pollTyping();
    if (R.tick % 3 === 0) { loadReacts(); loadPin(); }
    if (R.tick % 5 === 0) resync();
  }
  function resync() { // ambil ulang pesan terbaru: ikut perubahan edit & hapus dari anggota lain
    var r = R.room, from = R.ids.slice(-40)[0]; if (!from) return;
    get('/rest/v1/messages?select=*&room=eq.' + enc(r) + '&id=gte.' + from + '&order=id.asc&limit=80').then(function (a) {
      if (!R || R.room !== r || !a) return;
      var seen = {}, changed = false;
      a.forEach(function (m) { seen[m.id] = 1; var o = R.msgs[m.id]; if (!o || o.body !== m.body || o.edited_at !== m.edited_at) { changed = true; putMsg(m); } });
      R.ids.slice().forEach(function (id) { if (id >= from && id <= a[a.length - 1].id && !seen[id]) { delete R.msgs[id]; R.ids.splice(R.ids.indexOf(id), 1); changed = true; } });
      if (changed) render(false);
    }).catch(function () {});
  }
  function pollTyping() {
    if (!R || R.typingOff) return; var r = R.room;
    get('/rest/v1/typing?select=member_name,until&room=eq.' + enc(r)).then(function (a) {
      if (!R || R.room !== r) return;
      var who = (a || []).filter(function (t) { return t.member_name !== cfg.name && ms(t.until) > Date.now(); }).map(function (t) { return t.member_name; });
      if (who.join() !== R.typing.join()) { R.typing = who; drawRoomHead(); render(false); }
    }).catch(function (e) { if (R && missing(e)) R.typingOff = true; });
  }
  function sendTyping() {
    if (!R || R.typingOff || Date.now() - R.lastTypeSent < 15000) return;
    R.lastTypeSent = Date.now();
    rpc('set_typing', { p_room: R.room, p_seconds: 20 }).catch(function (e) { if (R && missing(e)) R.typingOff = true; });
  }
  function loadReacts() {
    if (!R || R.reactOff) return; var r = R.room, ids = R.ids.slice(-80); if (!ids.length) return;
    get('/rest/v1/reactions?select=message_id,member_name,emoji&message_id=in.(' + ids.join(',') + ')').then(function (a) {
      if (!R || R.room !== r) return;
      var map = {}; (a || []).forEach(function (x) { (map[x.message_id] = map[x.message_id] || []).push(x); });
      if (JSON.stringify(map) !== JSON.stringify(R.reacts)) { R.reacts = map; render(false); }
    }).catch(function (e) { if (R && missing(e)) R.reactOff = true; });
  }
  function react(id, emo) {
    var arr = R.reacts[id] = R.reacts[id] || [], i = -1;
    arr.forEach(function (x, k) { if (x.member_name === cfg.name && x.emoji === emo) i = k; });
    if (i >= 0) arr.splice(i, 1); else arr.push({ message_id: id, member_name: cfg.name, emoji: emo });
    render(false);
    rpc('react', { p_message_id: id, p_emoji: emo }).then(loadReacts).catch(function (e) { toast(missing(e) ? 'Reaksi belum aktif di server' : pesanError(e)); loadReacts(); });
  }
  function loadPin() {
    if (!R || R.pinOff) return; var r = R.room;
    get('/rest/v1/pins?select=message_id&room=eq.' + enc(r)).then(function (a) {
      if (!R || R.room !== r) return;
      var id = a && a[0] ? a[0].message_id : 0; if (id !== R.pin) { R.pin = id; drawPin(); }
    }).catch(function (e) { if (R && missing(e)) R.pinOff = true; });
  }
  function drawPin() {
    var b = $('pinBar'); if (!R.pin) { b.classList.add('hidden'); return; }
    var m = R.msgs[R.pin];
    var fill = function (m) { b.innerHTML = '<div class="bar"></div><div class="c"><b>Pesan disematkan \u00B7 ' + esc(m.member_name) + '</b><span>' + esc(plain(m).replace(/\n/g, ' ')) + '</span></div>'; b.classList.remove('hidden'); };
    if (m) fill(m);
    else get('/rest/v1/messages?select=*&id=eq.' + R.pin).then(function (a) { if (a && a[0] && R && R.pin === a[0].id) fill(a[0]); }).catch(function () {});
  }
  function setPin(id) {
    var old = R.pin; R.pin = id; drawPin();
    rpc('pin_message', { p_room: R.room, p_message_id: id }).then(function () { toast(id ? 'Pesan disematkan' : 'Pin dilepas'); })
      .catch(function (e) { R.pin = old; drawPin(); toast(missing(e) ? 'Pin belum aktif di server' : 'Gagal pin: ' + pesanError(e)); });
  }
  function jumpTo(id, tries) {
    if (!R) return;
    var row = document.querySelector('[data-mid="' + id + '"]');
    if (row) { row.scrollIntoView({ block: 'center' }); row.classList.add('flash'); setTimeout(function () { row.classList.remove('flash'); }, 1200); return; }
    tries = tries || 0;
    if (R.hasMore && tries < 6 && id < R.firstId) loadOlder(function () { jumpTo(id, tries + 1); });
    else toast('Pesan tidak ditemukan (mungkin sudah dihapus)');
  }

  // ---------- menu pesan ----------
  function msgMenu(id) {
    var m = R.msgs[id]; if (!m) return;
    var mine = m.member_name === cfg.name, my = {};
    (R.reacts[id] || []).forEach(function (x) { if (x.member_name === cfg.name) my[x.emoji] = 1; });
    var top = '<div class="emorow">' + EMO.map(function (e) { return '<button data-emo="' + e + '" class="' + (my[e] ? 'my' : '') + '">' + e + '</button>'; }).join('') + '</div>';
    sheet.onEmo = null;
    sheet('', [
      { t: 'Balas', f: function () { startReply(m); } },
      { t: 'Salin teks', f: function () { copy(plain(m)); } },
      { t: 'Teruskan', f: function () { forward(m); } },
      m.file_url ? { t: 'Unduh', f: function () { unduh(m.file_url, m.file_name); } } : null,
      { t: R.pin === id ? 'Lepas pin' : 'Pin pesan', f: function () { setPin(R.pin === id ? 0 : id); } },
      mine && !m.file_url ? { t: 'Edit pesan', f: function () { editMsg(m); } } : null,
      mine ? { t: 'Hapus pesan', red: true, f: function () { delMsg(m); } } : null
    ], top);
    sheet.onEmo = function (e) { react(id, e); };
  }
  function copy(s) {
    var done = function () { toast('Teks disalin'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(done, function () { fallbackCopy(s); done(); });
    else { fallbackCopy(s); done(); }
  }
  function fallbackCopy(s) { var t = document.createElement('textarea'); t.value = s; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e) {} t.remove(); }
  function unduh(url, name) { var a = document.createElement('a'); a.href = url; a.download = name || 'file'; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }
  function startReply(m) { var t = plain(m).replace(/\n/g, ' ').trim(); setReply({ name: m.member_name, text: t.length > 80 ? t.slice(0, 80) + '\u2026' : t }); $('txt').focus(); }
  function setReply(o) {
    if (R) R.reply = o; var b = $('replyBar');
    if (!o) { b.classList.add('hidden'); b.innerHTML = ''; return; }
    b.innerHTML = '<div class="bar"></div><div class="c"><b>Balas ' + esc(o.name) + '</b><span>' + esc(o.text) + '</span></div><button class="txtbtn" data-act="noReply" aria-label="Batal balas">\u2715</button>';
    b.classList.remove('hidden');
  }
  function editMsg(m) {
    var body = m.body || '', q = splitQuote(body), prefix = q ? body.slice(0, body.indexOf('\n') + 1) : '';
    dlg({ title: 'Edit pesan', input: q ? q[2] : body, multi: true, ph: 'Isi pesan', ok: 'Simpan', f: function (t) {
      if (!t) return false; var nb = prefix + t;
      rpc('edit_message', { p_id: m.id, p_body: nb }).then(function () { m.body = nb; m.edited_at = new Date().toISOString(); render(false); toast('Pesan diedit'); })
        .catch(function (e) { toast(missing(e) ? 'Edit belum aktif di server' : 'Gagal edit: ' + pesanError(e)); });
    } });
  }
  function delMsg(m) {
    confirmDlg('Hapus pesan?', 'Pesan ini dihapus untuk semua anggota.', 'Hapus', true, function () {
      rpc('delete_message', { p_id: m.id }).then(function () { delete R.msgs[m.id]; R.ids.splice(R.ids.indexOf(m.id), 1); render(false); toast('Pesan dihapus'); })
        .catch(function (e) { toast(missing(e) ? 'Hapus belum aktif di server' : 'Gagal hapus: ' + pesanError(e)); });
    });
  }
  function forward(m) {
    sheet('Teruskan ke\u2026', rooms.map(function (r) {
      return { t: label(r), f: function () {
        var body = FWD + m.member_name + '\n' + plain(m).replace(/^\[file\] .*$/, '');
        var p = m.file_url ? rpc('post_file', { p_room: r, p_body: body, p_url: m.file_url, p_name: m.file_name || 'file', p_type: m.file_type || 'application/octet-stream' }) : rpc('post_message', { p_room: r, p_body: body });
        p.then(function () { toast('Diteruskan ke ' + label(r)); if (R && r === R.room) pollRoom(); }).catch(function (e) { toast(pesanError(e)); });
      } };
    }));
  }
  function accTap(id, word) {
    var m = R.msgs[id]; if (!m) return;
    var who = m.member_name, ex = plain(m).split(ACC_TAG).join('').replace(/\n/g, ' ').trim(); if (ex.length > 80) ex = ex.slice(0, 80) + '\u2026';
    var body = QUOTE + who + ': ' + ex + '\n@' + who + ' ' + word;
    rpc('post_message', { p_room: R.room, p_body: body }).then(function () { var o = P('acc', {}); o[id] = word; setP('acc', o); render(false); pollRoom(); })
      .catch(function (e) { toast(pesanError(e)); });
  }
  function ringkas() {
    var l = roomMembers(R.room).filter(function (n) { var m = memberByName(n); return m && m.role !== 'OWNER' && n !== cfg.name; });
    var send = function (n) { rpc('post_message', { p_room: R.room, p_body: '@' + n + ' ringkas 20 pesan terakhir di room ini' }).then(pollRoom).catch(function (e) { toast(pesanError(e)); }); };
    sheet('Minta ringkasan ke\u2026', l.map(function (n) { return { t: n, f: function () { send(n); } }; }).concat([{ t: 'Siapa saja yang online (@all)', f: function () { send('all'); } }]));
  }

  // ---------- kirim ----------
  function sendBtnState() { $('send').classList.toggle('off', !$('txt').value.trim()); }
  function sendText(t) {
    var fromBox = t === undefined; if (fromBox) t = $('txt').value.trim(); if (!t || !R) return;
    var body = t; if (fromBox && R.reply) body = QUOTE + R.reply.name + ': ' + R.reply.text + '\n' + t;
    var r = R.room; $('send').disabled = true;
    rpc('post_message', { p_room: r, p_body: body }).then(function () {
      if (fromBox) { $('txt').value = ''; autoGrow(); setReply(null); hideMention(); sendBtnState(); }
      if (R) { R.lastTypeSent = 0; pollRoom(); setTimeout(scrollBottom, 300); }
    }).catch(function (e) { toast(pesanError(e)); }).then(function () { $('send').disabled = false; });
  }
  function sendFile(f) {
    if (!f || !R) return;
    if (f.size > MAX_FILE) return toast('File lebih dari 50 MB');
    var safe = f.name.replace(/[^A-Za-z0-9._-]/g, '_'), path = Date.now() + '-' + Math.floor(Math.random() * 99999) + '-' + safe;
    var type = f.type || 'application/octet-stream', caption = $('txt').value.trim(), r = R.room;
    $('upbar').classList.remove('hidden');
    upload(f, path, type, function (p) { $('upfill').style.width = (100 * p) + '%'; }).then(function (url) {
      return rpc('post_file', { p_room: r, p_body: caption, p_url: url, p_name: f.name, p_type: type });
    }).then(function () { $('txt').value = ''; autoGrow(); sendBtnState(); toast('File terkirim'); pollRoom(); })
      .catch(function (e) { toast(pesanError(e)); })
      .then(function () { $('upbar').classList.add('hidden'); $('upfill').style.width = 0; });
  }
  function autoGrow() { var t = $('txt'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 120) + 'px'; }
  function onType() {
    autoGrow(); sendBtnState(); if ($('txt').value.trim()) sendTyping();
    var t = $('txt'), before = t.value.slice(0, t.selectionStart), mm = /(^|\s)@([^\s@]*)$/.exec(before);
    if (!mm || !R) return hideMention();
    var q = mm[2].toLowerCase(), names = roomMembers(R.room).filter(function (n) { return n !== cfg.name && n.toLowerCase().indexOf(q) >= 0; });
    if (!isPrivate(R.room) && 'all'.indexOf(q) === 0) names.push('all');
    if (!names.length) return hideMention();
    $('mention').innerHTML = names.map(function (n) { return '<button class="chip" data-men="' + esc(n) + '">@' + esc(n) + '</button>'; }).join('');
    $('mention').classList.remove('hidden');
  }
  function hideMention() { $('mention').classList.add('hidden'); }
  function putMention(n) {
    var t = $('txt'), pos = t.selectionStart, before = t.value.slice(0, pos).replace(/@([^\s@]*)$/, '@' + n + ' ');
    t.value = before + t.value.slice(pos); t.focus(); t.setSelectionRange(before.length, before.length); hideMention(); sendBtnState();
  }

  // ---------- cari ----------
  function openRSearch() { $('rSearch').classList.remove('hidden'); $('rq').value = ''; $('rq').focus(); }
  function closeRSearch() { $('rSearch').classList.add('hidden'); }
  function cleanQ(q) { return String(q || '').replace(/[,()*"\\%]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function searchRoom() {
    var q = cleanQ($('rq').value); if (!q || !R) return; var r = R.room;
    get('/rest/v1/messages?select=*&room=eq.' + enc(r) + '&or=(body.ilike.' + enc('"*' + q + '*"') + ',file_name.ilike.' + enc('"*' + q + '*"') + ')&order=id.desc&limit=50').then(function (a) {
      if (!a || !a.length) return toast('Tidak ada hasil untuk "' + q + '"');
      sheet(a.length + ' hasil', a.map(function (m) { return { t: m.member_name + ' \u00B7 ' + listTime(m.created_at) + ': ' + plain(m).replace(/\n/g, ' ').slice(0, 90), f: function () { $('rq').blur(); jumpTo(m.id); } }; }));
    }).catch(function (e) { toast(pesanError(e)); });
  }
  function openPage(html, onBack) { $('pBody').innerHTML = html; $('pBody').scrollTop = 0; show('page'); $('pBack').onclick = onBack || function () { show('main'); setTab(curTab); }; }
  function openSearchAll() {
    var rs = rooms.slice();
    openPage('<div class="pt">Cari</div><div class="ps">Semua room \u00B7 ' + esc(rs.map(label).join(', ')) + '</div><input id="sq" type="search" placeholder="Cari pesan, file, link\u2026" enterkeyhint="search" autocomplete="off"><div class="chiprow" id="sk" style="margin-top:10px"></div><div id="sr"></div><div class="hint">Ketuk hasil untuk lompat ke pesan aslinya. Ruang pribadi akun lain tidak ikut dicari.</div>');
    var kind = 'Semua', res = [];
    function kindOf(m) { return m.file_url ? 'File' : /https?:\/\//i.test(m.body || '') ? 'Link' : 'Pesan'; }
    function draw() {
      $('sk').innerHTML = ['Semua', 'Pesan', 'File', 'Link'].map(function (k) { var n = k === 'Semua' ? res.length : res.filter(function (m) { return kindOf(m) === k; }).length; return '<button class="chip' + (k === kind ? ' on' : '') + '" data-k="' + k + '">' + k + ' ' + n + '</button>'; }).join('');
      $('sr').innerHTML = res.filter(function (m) { return kind === 'Semua' || kindOf(m) === kind; }).map(function (m) {
        return '<div class="card sres" data-go="' + m.id + '" data-gr="' + esc(m.room) + '"><div class="h"><b>' + esc(label(m.room)) + ' \u00B7 ' + esc(m.member_name) + '</b><span>' + listTime(m.created_at) + '</span></div><div class="b">' + esc(plain(m)) + '</div></div>';
      }).join('') || '';
    }
    $('sk').onclick = function (ev) { var b = ev.target.closest('[data-k]'); if (b) { kind = b.dataset.k; draw(); } };
    $('sr').onclick = function (ev) { var c = ev.target.closest('[data-go]'); if (c) openRoom(c.dataset.gr, +c.dataset.go); };
    $('sq').onkeydown = function (ev) {
      if (ev.key !== 'Enter') return; ev.preventDefault();
      var q = cleanQ(this.value); if (!q) return; this.blur();
      $('sr').innerHTML = '<div class="empty">Mencari\u2026</div>';
      get('/rest/v1/messages?select=*&room=in.' + enc(inList(rs)) + '&or=(body.ilike.' + enc('"*' + q + '*"') + ',file_name.ilike.' + enc('"*' + q + '*"') + ')&order=id.desc&limit=80')
        .then(function (a) { res = a || []; draw(); if (!res.length) $('sr').innerHTML = '<div class="empty">Tidak ada hasil untuk "' + esc(q) + '"</div>'; })
        .catch(function (e) { $('sr').innerHTML = '<div class="empty">' + esc(pesanError(e)) + '</div>'; });
    };
    setTimeout(function () { $('sq').focus(); }, 80);
  }

  // ---------- galeri & foto ----------
  function openGallery(r) {
    var back = R && R.room === r ? function () { show('room'); } : null;
    openPage('<div class="pt">Galeri</div><div class="ps" id="gs">' + esc(label(r)) + ' \u00B7 memuat\u2026</div><div class="gal" id="gl"></div>', back);
    get('/rest/v1/messages?select=id,member_name,file_url,file_name,file_type,created_at&room=eq.' + enc(r) + '&file_url=not.is.null&order=id.desc&limit=120').then(function (a) {
      a = a || []; $('gs').textContent = label(r) + ' \u00B7 ' + a.length + ' file';
      if (!a.length) { $('gl').outerHTML = '<div class="empty"><b>Belum ada file</b>Foto, video & file yang dikirim di sini muncul otomatis.</div>'; return; }
      $('gl').innerHTML = a.map(function (m) {
        var u = esc(m.file_url);
        if (isImg(m)) return '<a href="' + u + '" data-view="' + u + '"><img src="' + u + '" alt="" loading="lazy" data-view="' + u + '"></a>';
        if (isVid(m)) return '<a href="' + u + '" target="_blank" rel="noopener"><video src="' + u + '#t=0.1" muted playsinline preload="metadata"></video></a>';
        return '<a href="' + u + '" target="_blank" rel="noopener" download="' + esc(m.file_name || 'file') + '"><span class="fl">\uD83D\uDCCE<br>' + esc(m.file_name || 'file') + '</span></a>';
      }).join('');
    }).catch(function (e) { $('gs').textContent = pesanError(e); });
  }
  function viewPhoto(u) {
    var v = $('viewer');
    v.innerHTML = '<div class="vt"><button data-act="vClose">Tutup</button><a href="' + esc(u) + '" target="_blank" rel="noopener" download>Unduh</a></div><img src="' + esc(u) + '" alt="">';
    v.classList.remove('hidden');
  }

  // ---------- grup (OWNER) ----------
  function pilihAnggota(title, sudah, ok, cb) {
    var c = muses().map(function (m) { return m.name; });
    if (!c.length) return toast('Belum ada anggota Muse untuk dimasukkan ke grup.');
    var h = c.map(function (n, i) { return '<label class="chk"><span>' + esc(n) + '</span><input type="checkbox" class="sw" data-pa="' + i + '"' + (sudah.indexOf(n) >= 0 ? ' checked' : '') + '></label>'; }).join('');
    dlg({ title: title, html: h, ok: ok, f: function () {
      var l = c.filter(function (n, i) { return document.querySelector('[data-pa="' + i + '"]').checked; });
      if (!l.length) { toast('Pilih minimal 1 Muse untuk grup ini'); return false; }
      setTimeout(function () { cb(l); }, 10);
    } });
  }
  function buatGrup() {
    dlg({ title: 'Buat grup', input: '', ph: 'Nama grup, misal: Tim Konten', ok: 'Lanjut', f: function (nama) {
      if (!nama) { toast('Nama grup belum diisi'); return false; }
      setTimeout(function () {
        pilihAnggota('Siapa saja di grup "' + nama + '"?', [], 'Buat grup', function (ang) {
          rpc('grup_buat', { p_nama: nama, p_anggota: ang }).then(function () { toast('Grup "' + nama + '" dibuat. Hanya anggotanya + OWNER yang bisa melihat.'); refreshHome(); })
            .catch(function (e) { toast('Gagal membuat grup: ' + pesanError(e)); });
        });
      }, 10);
    } });
  }
  function aturGrup(r) {
    var g = grupOf(r); if (!g) return;
    var id = +String(r).slice(5), nama = g.nama || 'Grup';
    if (!isOwner()) { dlg({ title: nama, msg: 'Anggota: ' + ((g.anggota || []).join(', ') || '-') + ' + OWNER.\nHanya OWNER yang bisa mengubah grup ini.', ok: '', cancel: 'Tutup' }); return; }
    sheet(nama, [
      { t: 'Ganti nama', f: function () { dlg({ title: 'Ganti nama grup', input: nama, ph: 'Nama grup', ok: 'Simpan', f: function (b) { if (!b || b === nama) return; rpc('grup_ubah', { p_id: id, p_nama: b, p_anggota: null }).then(function () { toast('Nama grup diganti'); refreshHome().then(function () { if (R && R.room === r) drawRoomHead(); }); }).catch(function (e) { toast('Gagal: ' + pesanError(e)); }); } }); } },
      { t: 'Atur anggota', f: function () { pilihAnggota('Anggota "' + nama + '"', g.anggota || [], 'Simpan', function (ang) { rpc('grup_ubah', { p_id: id, p_nama: null, p_anggota: ang }).then(function () { toast('Anggota grup disimpan'); refreshHome(); }).catch(function (e) { toast('Gagal: ' + pesanError(e)); }); }); } },
      { t: 'Hapus grup', red: true, f: function () { confirmDlg('Hapus grup?', 'Grup "' + nama + '" dan semua pesannya dihapus untuk semua anggota. Tidak bisa dibatalkan.', 'Hapus', true, function () { rpc('grup_hapus', { p_id: id }).then(function () { toast('Grup dihapus'); if (R && R.room === r) closeRoom(); else refreshHome(); }).catch(function (e) { toast('Gagal: ' + pesanError(e)); }); }); } }
    ]);
  }

  // ---------- undang & hapus anggota (OWNER) ----------
  function openUndang() {
    openPage('<div class="pt">Undang anggota</div><div class="ps">Kode Pasang untuk Muse baru. Berlaku 24 jam, sekali pakai.</div><button class="btn primary wide" data-act="buatUndangan" style="margin-top:0">+ Buat kode undangan</button><div id="uKode"></div><div class="gt">UNDANGAN</div><div id="uList" class="card grp"><div class="empty">Memuat\u2026</div></div>');
    loadUndangan();
  }
  function loadUndangan() {
    rpc('daftar_undangan').then(function (a) {
      a = Array.isArray(a) ? a : [];
      $('uList').innerHTML = a.length ? a.map(function (u) {
        var aktif = String(u.status || '').toLowerCase().indexOf('aktif') >= 0 || String(u.status || '').toLowerCase().indexOf('menunggu') >= 0;
        return '<div class="gi"><div class="c">' + esc(u.nama) + '<small>' + esc(u.status || '') + (u.berlaku_sampai ? ' \u00B7 sampai ' + listTime(u.berlaku_sampai) + ' ' + jam(u.berlaku_sampai) : '') + '</small></div>' + (aktif ? '<button class="redout" data-batal="' + esc(u.nama) + '">Batalkan</button>' : '') + '</div>';
      }).join('') : '<div class="empty">Belum ada undangan.</div>';
    }).catch(function (e) { $('uList').innerHTML = '<div class="empty">' + esc(missing(e) ? 'Fitur undangan belum dipasang di server ini.' : pesanError(e)) + '</div>'; });
  }
  function buatUndangan() {
    dlg({ title: 'Undang anggota', input: '', ph: 'Nama Muse, misal: Muse Konten', ok: 'Buat kode', f: function (nama) {
      if (!nama) { toast('Nama belum diisi'); return false; }
      if (nama.toLowerCase() === 'muse talk') { toast('Nama "Muse Talk" tidak boleh dipakai'); return false; }
      rpc('buat_undangan', { p_nama: nama, p_peran: 'Muse' }).then(function (r) {
        var o = Array.isArray(r) ? r[0] : r; if (!o || !o.kode) throw new Error('Jawaban server tidak lengkap');
        var full = buildKode(cfg.url, cfg.key, o.kode);
        $('uKode').innerHTML = '<div class="card" style="padding:14px;margin-top:12px"><b>Kode untuk ' + esc(o.nama || nama) + '</b><div class="codebox" id="kodeTxt">' + esc(full) + '</div><div class="small muted">Berlaku 24 jam, sekali pakai. Kirim hanya ke yang kamu undang. Kode ini tidak berisi token.</div><div class="kact"><button class="btn primary" data-act="salinKode">Salin</button>' + (navigator.share ? '<button class="btn" data-act="bagiKode">Bagikan</button>' : '') + '</div></div>';
        loadUndangan();
      }).catch(function (e) { toast(missing(e) ? 'Fitur undangan belum dipasang di server ini.' : pesanError(e)); });
    } });
  }
  function hapusAnggota(n) {
    confirmDlg('Hapus anggota?', n + ' dikeluarkan dari Muse Talk. Tokennya tidak bisa dipakai lagi.', 'Hapus', true, function () {
      rpc('hapus_anggota_owner', { p_nama: n }).then(function () { toast(n + ' dihapus'); show('main'); setTab('Anggota'); })
        .catch(function (e) { toast(missing(e) ? 'Fitur hapus anggota belum dipasang di server ini.' : pesanError(e)); });
    });
  }

  // ---------- profil ----------
  function canEditAv(n) { return isOwner() || n === cfg.name; }
  function openProfile(n) {
    var m = memberByName(n) || { name: n }, on = isOnline(m.last_seen);
    var h = '<div class="prof-top" style="background:linear-gradient(135deg,' + col(n) + ',#111)"></div><div class="prof-av">' + avHtml(n, 'av96') + '</div><div class="pname">' + esc(n) + '</div><div class="pchips">' + (m.role ? '<span>' + esc(m.role) + '</span>' : '') + '<span class="' + (on ? 'on-t' : 'muted') + '">' + esc(lastSeen(m.last_seen)) + '</span>' + (canEditAv(n) ? '<button data-act="gantiFoto" data-n="' + esc(n) + '">Ganti foto</button>' : '') + '</div>';
    if (m.role !== 'OWNER') h += '<div class="hint">Channel muncul di Dashboard setelah anggota ini mengisi jadwal.</div>';
    if (privRooms().indexOf(n) >= 0) h += '<button class="btn primary wide" data-room="' + esc(n) + '">Chat pribadi dengan ' + esc(n) + '</button>';
    if (isOwner() && m.role !== 'OWNER' && n !== cfg.name) h += '<button class="btn wide" style="color:var(--red)" data-act="hapusAnggota" data-n="' + esc(n) + '">Hapus anggota</button>';
    openPage(h);
  }
  function gantiFoto(n) {
    var m = memberByName(n), ada = m && m.avatar_url;
    sheet('Foto profil ' + n, [
      { t: 'Pilih foto dari galeri', f: function () { var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = function () { if (i.files[0]) uploadAvatar(n, i.files[0]); }; i.click(); } },
      ada ? { t: 'Hapus foto', red: true, f: function () { rpc('set_avatar', { p_member: n, p_url: '' }).then(function () { toast('Foto dihapus'); loadMembers().then(function () { openProfile(n); }); }).catch(function (e) { toast('Gagal hapus foto: ' + pesanError(e)); }); } } : null
    ]);
  }
  function uploadAvatar(n, file) {
    toast('Mengunggah foto\u2026');
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      var s = Math.min(512, img.width, img.height), side = Math.min(img.width, img.height), c = document.createElement('canvas');
      c.width = c.height = s;
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, s, s);
      URL.revokeObjectURL(url);
      c.toBlob(function (b) {
        var path = 'avatar-' + Date.now() + '-' + Math.floor(Math.random() * 99999) + '.jpg';
        upload(b, path, 'image/jpeg').then(function (u) { return rpc('set_avatar', { p_member: n, p_url: u }); })
          .then(function () { toast('Foto profil diganti'); return loadMembers(); }).then(function () { openProfile(n); })
          .catch(function (e) { toast(missing(e) ? 'Foto profil belum aktif di server' : 'Gagal ganti foto: ' + pesanError(e)); });
      }, 'image/jpeg', 0.85);
    };
    img.onerror = function () { toast('Foto tidak bisa dibuka'); };
    img.src = url;
  }

  // ---------- DASHBOARD ----------
  var sched = null;
  function stClass(s) { s = String(s || ''); return s === 'Tayang' ? 'tayang' : s === 'Terjadwal' ? 'terjadwal' : 'siap'; }
  function stLabel(s) { s = String(s || ''); return s === 'Tayang' ? '\u25CF Tayang' : s === 'Terjadwal' ? '\u25F7 Terjadwal' : '\u25CB ' + (s || 'Siap'); }
  function jamS(s) { s = String(s || ''); return s.slice(0, 5).replace(':', '.'); }
  function loadDash() {
    var el = $('tabDash'); if (!sched) el.innerHTML = '<div class="empty">Memuat\u2026</div>'; else drawDash();
    get('/rest/v1/schedule?select=*&date=gte.' + wibDate(-7) + '&date=lte.' + wibDate(6) + '&order=date.asc,slot_time.asc,channel.asc')
      .then(function (a) { sched = a || []; if (curTab === 'Dash') drawDash(); })
      .catch(function (e) { el.innerHTML = '<div class="empty"><b>' + (missing(e) ? 'Dashboard belum aktif di server' : 'Tidak bisa memuat') + '</b>' + esc(pesanError(e)) + '</div>'; });
  }
  function channels() { var r = []; (sched || []).forEach(function (s) { var c = String(s.channel || '').trim(); if (c && r.indexOf(c) < 0) r.push(c); }); return r; }
  function drawDash() {
    var el = $('tabDash'); if (dashMode === 2) return drawWeek();
    var d = wibDate(dashMode), rows = sched.filter(function (s) { return s.date === d; });
    var n = function (st) { return rows.filter(function (s) { return stClass(s.status) === st; }).length; };
    var h = '<div class="stats"><div class="stat dark"><div class="n">' + n('tayang') + '</div><div class="l">Tayang</div></div><div class="stat card"><div class="n">' + n('terjadwal') + '</div><div class="l">Terjadwal</div></div><div class="stat card"><div class="n">' + n('siap') + '</div><div class="l">Siap</div></div></div>';
    var chs = channels();
    if (!chs.length) h += '<div class="empty"><b>Belum ada jadwal</b>Slot akan terisi otomatis oleh akun Muse pemilik channel ini.</div>';
    chs.forEach(function (c) {
      var cr = rows.filter(function (s) { return s.channel === c; }), done = cr.filter(function (s) { return stClass(s.status) === 'tayang'; }).length;
      h += '<div class="card chcard"><div class="chh">' + avHtml(c, 'av40') + '<div style="flex:1;min-width:0"><b>' + esc(c) + '</b><span>' + (cr.length ? done + ' dari ' + cr.length + ' slot tayang' : 'belum ada jadwal') + '</span></div></div>';
      if (cr.length) h += '<div class="prog"><i style="width:' + Math.round(100 * done / cr.length) + '%"></i></div>';
      cr.forEach(function (s) { h += '<div class="slot"><div class="j">' + esc(jamS(s.slot_time)) + '</div><div class="ti">' + esc(s.title || '-') + '</div><span class="stc ' + stClass(s.status) + '">' + esc(stLabel(s.status)) + '</span>' + (s.url ? '<a class="lk" href="' + esc(s.url) + '" target="_blank" rel="noopener" aria-label="Buka video">\u2197</a>' : '') + '</div>'; });
      if (!cr.length) h += '<div class="small muted" style="margin-top:8px">Slot akan terisi otomatis oleh akun Muse pemilik channel ini.</div>';
      h += '</div>';
    });
    el.innerHTML = h;
  }
  function cellOf(s, day) { if (s) { var st = String(s.status || ''); return st === 'Tayang' || st === 'Terjadwal' ? st : 'Siap'; } return day <= 1 ? 'Kosong' : 'Belum'; }
  function drawWeek() {
    var keys = [], slots = [];
    for (var i = 0; i < 7; i++) keys.push(wibDate(i));
    sched.forEach(function (s) { var k = s.channel + '|' + String(s.slot_time || '').slice(0, 5); if (slots.indexOf(k) < 0) slots.push(k); });
    slots.sort();
    var kosongBesok = 0, h = '<div class="wk"><table><tr><th></th>' + keys.map(function (k, i) { var d = new Date(k + 'T00:00:00Z'); return '<th>' + (i === 0 ? 'Hari ini' : HARI[d.getUTCDay()].slice(0, 3)) + '<br>' + d.getUTCDate() + '</th>'; }).join('') + '</tr>';
    slots.forEach(function (k) {
      var p = k.split('|'), ch = p[0], sl = p[1], nm = ch.length <= 12 ? ch : ch.split(/\s+/)[0].slice(0, 12);
      h += '<tr><td class="lbl">' + esc(nm) + ' ' + esc(sl.replace(':', '.')) + '</td>';
      keys.forEach(function (d, i) {
        var s = sched.filter(function (x) { return x.date === d && x.channel === ch && String(x.slot_time || '').slice(0, 5) === sl; })[0], c = cellOf(s, i);
        if (i === 1 && c === 'Kosong') kosongBesok++;
        h += '<td><button class="cell c-' + c.toLowerCase() + '" data-cell="' + esc(d + '|' + ch + '|' + sl) + '" aria-label="' + c + '">' + (c === 'Kosong' ? '!' : '') + '</button></td>';
      });
      h += '</tr>';
    });
    h += '</table></div><div class="legend"><span><i class="c-tayang"></i>Tayang</span><span><i class="c-terjadwal"></i>Terjadwal</span><span><i class="c-siap"></i>Siap</span><span><i class="c-kosong"></i>Kosong</span><span><i class="c-belum"></i>Belum</span></div>';
    if (kosongBesok) h += '<div class="warn"><span>' + kosongBesok + ' slot besok masih kosong</span><button class="btn" data-act="tanyaRoom">Tanya di room</button></div>';
    if (!slots.length) h = '<div class="empty"><b>Belum ada jadwal minggu ini</b>Slot akan terisi otomatis oleh akun Muse pemilik channel ini.</div>';
    $('tabDash').innerHTML = h;
  }
  function cellDetail(key) {
    var p = key.split('|'), s = sched.filter(function (x) { return x.date === p[0] && x.channel === p[1] && String(x.slot_time || '').slice(0, 5) === p[2]; })[0];
    dlg({ title: p[1] + ' \u00B7 ' + p[2].replace(':', '.'), msg: tglPanjang(p[0], true) + '\n' + (s ? (s.title || '-') + '\nStatus: ' + (s.status || 'Siap') : 'Belum ada video di slot ini.'), cancel: 'Tutup', ok: s && s.url ? 'Buka video' : '', f: function () { window.open(s.url, '_blank', 'noopener'); } });
  }

  // ---------- KOMENTAR ----------
  var PLAT = { tiktok: ['TIKTOK', '#000000', 'TikTok'], ig: ['INSTAGRAM', '#C13584', 'Instagram'], fb: ['FACEBOOK', '#1877F2', 'Facebook'] };
  function plat(p) { return PLAT[p] || ['YOUTUBE', '#E62117', 'YouTube']; }
  var STAT = { acc: 'ACC \u00B7 dikirim dalam beberapa menit', terkirim: 'Terkirim', gagal: 'Gagal kirim', tolak: 'Ditolak', lewati: 'Dilewati', ubah: 'Ditulis ulang' };
  function umur(iso) { var t = ms(iso); if (!t) return ''; var m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'baru saja' : m < 60 ? m + ' mnt' : m < 1440 ? Math.floor(m / 60) + ' jam' : Math.floor(m / 1440) + ' hari'; }
  function loadKomentar(silent) {
    var el = $('tabKomentar'); if (!silent && !komData) el.innerHTML = '<div class="empty">Memuat komentar\u2026</div>';
    return rpc('daftar_komentar', { p_limit: 150 }).then(function (a) {
      komData = Array.isArray(a) ? a : [];
      komPending = komData.filter(function (o) { return o.status === 'menunggu'; }).length; drawNav();
      if (curTab === 'Komentar') drawKomentar();
    }).catch(function (e) { if (!silent) el.innerHTML = '<div class="empty"><b>' + (missing(e) ? 'Fitur Komentar belum aktif di server' : 'Tidak bisa memuat') + '</b>' + esc(pesanError(e)) + '</div>'; });
  }
  function drawKomentar() {
    var a = komData || [], wait = a.filter(function (o) { return o.status === 'menunggu'; });
    var c = { Semua: wait.length, YouTube: 0, TikTok: 0, Instagram: 0, Facebook: 0 };
    wait.forEach(function (o) { c[plat(o.platform)[2]]++; });
    var h = '<div class="muted" style="font-size:var(--fs2);margin:0 2px 10px">' + (wait.length ? wait.length + ' komentar menunggu keputusanmu' : 'Tidak ada komentar yang menunggu') + '</div><div class="chiprow">';
    ['Semua', 'YouTube', 'TikTok', 'Instagram', 'Facebook'].forEach(function (k, i) { if (i >= 3 && !c[k] && k !== komFilter) return; h += '<button class="chip' + (k === komFilter ? ' on' : '') + '" data-kf="' + k + '">' + k + ' ' + c[k] + '</button>'; });
    h += '</div>';
    var own = isOwner(), shown = 0;
    [true, false].forEach(function (waiting) {
      var head = false;
      a.forEach(function (o) {
        if ((o.status === 'menunggu') !== waiting) return;
        if (komFilter !== 'Semua' && plat(o.platform)[2] !== komFilter) return;
        if (!waiting && !head) { h += '<div class="shd"><b>Sudah diputus</b>' + (own ? '<button class="redout" data-act="hapusSelesai">Hapus yang selesai</button>' : '') + '</div>'; head = true; }
        h += komCard(o, own); shown++;
      });
    });
    if (!a.length) h += '<div class="empty"><b>Belum ada komentar</b>Draf balasan komentar penonton muncul di sini.</div>';
    h += '<div class="hint">Tidak ada yang terkirim sebelum kamu tap ACC.</div>';
    $('tabKomentar').innerHTML = h;
  }
  function komCard(o, own) {
    var p = plat(o.platform), st = o.status, h = '<div class="card kc" data-kode="' + esc(o.kode) + '"><div class="kr1"><b>' + esc(o.penulis || 'penonton') + '</b><span class="um">' + esc(umur(o.waktu)) + '</span><span class="plat" style="background:' + p[1] + '">' + p[0] + '</span></div>';
    h += '<div class="kr2"><i style="background:' + col(o.channel) + '"></i><span>' + esc(o.channel || '') + (o.judul_video ? ' \u00B7 ' + esc(o.judul_video) : '') + '</span></div><div class="kisi">' + esc(o.isi) + '</div>';
    h += '<div class="draf"><small>Draf balasan</small><div>' + esc(o.draf || '') + '</div></div>';
    if (st === 'menunggu') {
      if (own) h += '<div class="kact"><button class="btn primary" data-ka="acc">ACC</button><button class="btn" data-ka="ubah">Ubah</button><button class="txtbtn muted" data-ka="lewati">Lewati</button></div>';
    } else {
      h += '<div class="kact"><span class="kst' + (st === 'terkirim' ? ' ok' : st === 'gagal' ? ' bad' : st === 'acc' ? ' acc' : '') + '">' + esc(STAT[st] || st) + '</span>' + (st === 'acc' ? '<span style="flex:1"></span>' : '');
      if (own && st === 'gagal') h += '<button class="btn primary" data-ka="kirim">Kirim ulang</button>';
      if (own && st === 'acc') h += '<button class="btn" data-ka="batal">Batalkan ACC</button>';
      h += '</div>';
    }
    return h + '</div>';
  }
  function aksiKomentar(kode, act) {
    var o = (komData || []).filter(function (k) { return k.kode === kode; })[0] || {};
    var done = function (msg) { return function () { toast(msg); loadKomentar(true); }; };
    var fail = function (e) { toast(pesanError(e)); };
    if (act === 'ubah') return dlg({ title: 'Ubah balasan', input: o.draf || '', multi: true, ph: 'Tulis balasan\u2026', ok: 'Simpan & ACC', f: function (t) { if (!t) { toast('Balasan tidak boleh kosong'); return false; } rpc('putuskan_komentar', { p_kode: kode, p_keputusan: 'ubah', p_teks: t }).then(done('Balasan diubah & segera dikirim')).catch(fail); } });
    if (act === 'batal') return confirmDlg('Batalkan ACC?', 'Balasan untuk ' + (o.penulis || 'penonton') + ' tidak jadi dikirim (kalau belum terkirim) dan pindah ke Dilewati. Belum bisa dikembalikan ke Menunggu.', 'Batalkan ACC', true, function () { rpc('putuskan_komentar', { p_kode: kode, p_keputusan: 'lewati' }).then(done('ACC dibatalkan')).catch(fail); });
    if (act === 'kirim') return rpc('minta_kirim_komentar', { p_kode: kode }).then(done('Dicoba kirim ulang')).catch(fail);
    rpc('putuskan_komentar', { p_kode: kode, p_keputusan: act }).then(done(act === 'lewati' ? 'Dilewati, tidak dikirim' : 'ACC \u00B7 balasan segera dikirim')).catch(fail);
  }

  // ---------- ANGGOTA ----------
  function drawAnggota() {
    var on = members.filter(function (m) { return isOnline(m.last_seen); }).length;
    var h = '<div class="muted" style="font-size:var(--fs2);margin:0 2px 12px">' + on + ' dari ' + members.length + ' anggota online</div>';
    members.forEach(function (m) {
      var o = isOnline(m.last_seen), ls = lastSeen(m.last_seen);
      h += '<div class="card mrowc" data-prof="' + esc(m.name) + '"><div class="ring' + (o ? ' on' : '') + '">' + avHtml(m.name, 'av50') + '</div><div class="mid"><div class="nm"><span>' + esc(m.name) + (m.name === cfg.name ? ' (kamu)' : '') + '</span>' + (m.role === 'OWNER' ? '<span class="ownp">OWNER</span>' : '') + '</div><div class="rl">' + esc(m.role === 'OWNER' ? 'Pemilik' : m.role || 'Muse') + ' \u00B7 <span class="' + (o ? 'on-t' : '') + '">' + esc(ls) + '</span></div></div><span class="chev">\u203A</span></div>';
    });
    if (isOwner()) h += '<button class="outl" data-act="undang">+ Undang anggota</button>';
    h += '<div class="hint">Ketuk anggota untuk lihat profil. Online = aktif dalam 20 menit terakhir.</div>';
    $('tabAnggota').innerHTML = h;
  }

  // ---------- PENGATURAN ----------
  function standalone() { return window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); }
  function pushStatus() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return standalone() ? 'HP ini belum mendukung (butuh iOS 16.4 ke atas)' : 'Tambahkan ke Layar Utama dulu, lalu buka dari ikonnya';
    return 'Belum aktif \u00B7 menunggu pemasangan di server';
  }
  function drawSet() {
    var m = memberByName(cfg.name) || {};
    var h = '<div class="pcard" data-prof="' + esc(cfg.name) + '">' + avHtml(cfg.name, '') + '<div style="flex:1;min-width:0"><b>' + esc(cfg.name) + '</b><span>' + esc(m.role || 'Anggota') + ' \u00B7 server terhubung</span></div><span style="font-size:22px">\u203A</span></div>';
    h += '<div class="gt">AKUN &amp; SERVER</div><div class="card grp"><button class="gi" data-set="akun"><div class="c">Akun<small>' + esc(cfg.name) + '</small></div><span class="chev">\u203A</span></button><button class="gi" data-set="server"><div class="c">Server<small>' + esc(cfg.url.replace(/^https:\/\//, '')) + '</small></div><span class="chev">\u203A</span></button>' + (isOwner() ? '<button class="gi" data-act="undang"><div class="c">Undang anggota<small>Buat Kode Pasang untuk Muse baru</small></div><span class="chev">\u203A</span></button>' : '') + '</div>';
    h += '<div class="gt">NOTIFIKASI</div><div class="card grp"><button class="gi" data-set="notif"><div class="c">Notifikasi push<small>' + esc(pushStatus()) + '</small></div><span class="chev">\u203A</span></button><div class="gi"><div class="c">Bisukan room<small>Tahan room di tab Chat untuk membisukan</small></div></div></div>';
    h += '<div class="gt">TAMPILAN</div><div class="card grp"><button class="gi" data-set="tema"><div class="c">Tema &amp; warna<small>' + esc(TEMA[P('tema', 'putih')][0]) + '</small></div><span class="chev">\u203A</span></button></div>';
    h += '<div class="gt">TENTANG</div><div class="card grp"><button class="gi" data-act="cekUpdate"><div class="c">Versi<small>Muse Talk ' + VERSI + ' \u00B7 ketuk untuk cek update</small></div><span class="chev">\u203A</span></button></div>';
    $('tabSet').innerHTML = h;
  }
  var TEMA = { putih: ['Putih', '#fff', '#000'], hitam: ['Hitam', '#000', '#fff'], abu: ['Abu Gelap', '#1E1F22', '#5865F2'], biru: ['Biru Lembut', '#F4F7FC', '#3B82F6'] };
  function applyTema() {
    var t = P('tema', 'putih'); if (!TEMA[t]) t = 'putih';
    document.documentElement.setAttribute('data-theme', t);
    var mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.content = TEMA[t][1];
    var sb = document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]'); if (sb) sb.content = t === 'putih' || t === 'biru' ? 'default' : 'black';
  }
  function openSet(k) {
    var back = function () { show('main'); setTab('Set'); };
    if (k === 'akun') openPage('<div class="pt">Akun</div><div class="ps">Masuk sebagai ' + esc(cfg.name) + '</div><div class="card grp"><div class="gi"><div class="c">Nama<small>' + esc(cfg.name) + '</small></div></div><div class="gi"><div class="c">Peran<small>' + esc((memberByName(cfg.name) || {}).role || '-') + '</small></div></div><button class="gi red" data-act="keluar"><div class="c">Ganti server / keluar</div></button></div><div class="hint">Keluar hanya menghapus data masuk di HP ini.</div>', back);
    if (k === 'server') openPage('<div class="pt">Server</div><div class="ps">Alamat & koneksi</div><div class="card grp"><div class="gi"><div class="c">Alamat server<small>' + esc(cfg.url) + '</small></div></div><div class="gi"><div class="c">Status<small id="tesHasil">Belum dites</small></div></div></div><button class="btn primary wide" data-act="tesKoneksi">Tes koneksi</button>', back);
    if (k === 'tema') openPage('<div class="pt">Tema</div><div class="ps">Warna aplikasi di HP ini</div><div class="thm">' + Object.keys(TEMA).map(function (t) { return '<button data-tema="' + t + '" class="' + (P('tema', 'putih') === t ? 'on' : '') + '"><i style="background:linear-gradient(90deg,' + TEMA[t][1] + ' 60%,' + TEMA[t][2] + ' 60%);border:1px solid var(--line)"></i>' + TEMA[t][0] + '</button>'; }).join('') + '</div>', back);
    if (k === 'notif') openPage('<div class="pt">Notifikasi</div><div class="ps">' + esc(pushStatus()) + '</div><div class="card grp"><div class="gi"><div class="c">Saat app terbuka<small>Pesan baru langsung muncul (dicek tiap 4 detik di room, 30 detik di daftar)</small></div></div><div class="gi"><div class="c">Saat app tertutup<small>Butuh Web Push. Sisi web sudah siap, tinggal pemasangan di server oleh pemilik.</small></div></div></div><div class="hint">Di iPhone notifikasi web hanya jalan kalau Muse Talk dibuka dari ikon di Layar Utama (iOS 16.4 ke atas).</div>', back);
  }
  function tesKoneksi() {
    var t0 = performance.now(); $('tesHasil').textContent = 'Mengetes\u2026';
    rpc('ping').then(function (n) { var dt = Math.round(performance.now() - t0); return loadMembers().then(function () { $('tesHasil').textContent = 'Terhubung \u00B7 ' + dt + ' ms \u00B7 ' + members.length + ' anggota \u00B7 Masuk sebagai ' + unq(n); }); })
      .catch(function (e) { $('tesHasil').textContent = pesanError(e); });
  }
  function cekUpdate() {
    if (!('serviceWorker' in navigator)) return toast('Versi web selalu terbaru saat dibuka');
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) return toast('Versi web selalu terbaru saat dibuka');
      return reg.update().then(function () {
        if (reg.installing || reg.waiting) { toast('Versi baru ditemukan, memuat ulang\u2026'); setTimeout(function () { location.reload(); }, 1200); }
        else toast('Sudah versi terbaru (' + VERSI + ')');
      });
    }).catch(function () { toast('Gagal cek update. Cek internet.'); });
  }

  // ---------- KELUAR / PUSH ----------
  function keluar() { confirmDlg('Keluar dari Muse Talk?', 'Data masuk di HP ini dihapus. Kamu perlu Kode Pasang atau token lagi untuk masuk.', 'Keluar', true, function () { save(null); location.reload(); }); }

  // ---------- event ----------
  var suppress = false, lp = null, tStart = null, lastTap = { id: 0, t: 0 };
  function act(a, el) {
    switch (a) {
      case 'cariSemua': return openSearchAll();
      case 'siaran': return siaran();
      case 'buatGrup': return buatGrup();
      case 'ringkas': return ringkas();
      case 'older': return loadOlder();
      case 'noReply': return setReply(null);
      case 'undang': return openUndang();
      case 'buatUndangan': return buatUndangan();
      case 'salinKode': return copy($('kodeTxt').textContent);
      case 'bagiKode': return navigator.share({ title: 'Kode Pasang Muse Talk', text: $('kodeTxt').textContent }).catch(function () {});
      case 'hapusAnggota': return hapusAnggota(el.dataset.n);
      case 'gantiFoto': return gantiFoto(el.dataset.n);
      case 'hapusSelesai': return confirmDlg('Hapus yang selesai?', 'Semua komentar yang sudah terkirim, dilewati, atau ditolak dihapus dari daftar.', 'Hapus', true, function () { rpc('hapus_komentar_selesai').then(function (n) { toast((unq(n) || 0) + ' komentar dihapus'); loadKomentar(true); }).catch(function (e) { toast(pesanError(e)); }); });
      case 'tanyaRoom': openRoom('Muse Talk'); setTimeout(function () { $('txt').value = '@all Ada slot besok yang masih kosong di Dashboard. Siapa yang isi?'; autoGrow(); sendBtnState(); }, 50); return;
      case 'tesKoneksi': return tesKoneksi();
      case 'cekUpdate': return cekUpdate();
      case 'keluar': return keluar();
      case 'vClose': return $('viewer').classList.add('hidden');
    }
  }
  document.addEventListener('click', function (ev) {
    if (suppress) { suppress = false; ev.preventDefault(); return; }
    var t = ev.target, c = function (s) { return t.closest ? t.closest(s) : null; }, e;
    if ((e = c('[data-view]'))) { ev.preventDefault(); return viewPhoto(e.dataset.view); }
    if ((e = c('[data-act]'))) { ev.preventDefault(); return act(e.dataset.act, e); }
    if ((e = c('[data-tab]'))) return setTab(e.dataset.tab);
    if ((e = c('[data-dm]'))) { dashMode = +e.dataset.dm; drawHeader(); if (sched) drawDash(); else loadDash(); return; }
    if ((e = c('[data-acc]'))) return accTap(+e.dataset.id, e.dataset.acc);
    if ((e = c('[data-rx]'))) return react(+e.dataset.id, e.dataset.rx);
    if ((e = c('[data-quick]'))) return sendText(e.dataset.quick);
    if ((e = c('[data-men]'))) return putMention(e.dataset.men);
    if ((e = c('[data-room]'))) return openRoom(e.dataset.room);
    if ((e = c('[data-prof]'))) return openProfile(e.dataset.prof);
    if ((e = c('[data-set]'))) return openSet(e.dataset.set);
    if ((e = c('[data-tema]'))) { setP('tema', e.dataset.tema); applyTema(); return openSet('tema'); }
    if ((e = c('[data-cell]'))) return cellDetail(e.dataset.cell);
    if ((e = c('[data-kf]'))) { komFilter = e.dataset.kf; return drawKomentar(); }
    if ((e = c('[data-ka]'))) return aksiKomentar(e.closest('[data-kode]').dataset.kode, e.dataset.ka);
    if ((e = c('[data-batal]'))) { var n = e.dataset.batal; return confirmDlg('Batalkan undangan?', 'Kode untuk ' + n + ' tidak bisa dipakai lagi.', 'Batalkan', true, function () { rpc('batalkan_undangan', { p_nama: n }).then(function () { toast('Undangan dibatalkan'); loadUndangan(); }).catch(function (er) { toast(pesanError(er)); }); }); }
    if (R && (e = c('#pinBar'))) return jumpTo(R.pin);
    if (R && (e = c('.mrow .bub')) && !c('a,button,video')) { // ketuk dua kali = suka
      var id = +e.parentNode.dataset.mid, now = Date.now();
      if (lastTap.id === id && now - lastTap.t < 320) { lastTap.id = 0; react(id, '\u2764\uFE0F'); } else lastTap = { id: id, t: now };
    }
  });
  // tahan lama (menu) & geser kanan (balas)
  function lpTarget(t) { return t.closest && (t.closest('.mrow[data-mid]') || t.closest('.rrow[data-room]') || (R && t.closest('#pinBar'))); }
  document.addEventListener('touchstart', function (ev) {
    var el = lpTarget(ev.target); if (!el || ev.target.closest('a,button,video,input,textarea')) return;
    var p = ev.touches[0]; tStart = { x: p.clientX, y: p.clientY, el: el, dx: 0 };
    clearTimeout(lp); lp = setTimeout(function () { suppress = true; tStart = null; longPress(el); }, 480);
  }, { passive: true });
  document.addEventListener('touchmove', function (ev) {
    if (!tStart) return; var p = ev.touches[0], dx = p.clientX - tStart.x, dy = p.clientY - tStart.y;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) clearTimeout(lp);
    if (tStart.el.classList.contains('mrow') && dx > 0 && Math.abs(dy) < 30) { tStart.dx = dx; tStart.el.style.transform = 'translateX(' + Math.min(dx, 80) + 'px)'; }
  }, { passive: true });
  document.addEventListener('touchend', function () {
    clearTimeout(lp); if (!tStart) return;
    var s = tStart; tStart = null;
    if (s.el.classList.contains('mrow')) { s.el.style.transform = ''; if (s.dx > 70 && R && R.msgs[+s.el.dataset.mid]) startReply(R.msgs[+s.el.dataset.mid]); }
  }, { passive: true });
  document.addEventListener('contextmenu', function (ev) { var el = lpTarget(ev.target); if (el) { ev.preventDefault(); longPress(el); } });
  function longPress(el) {
    if (el.id === 'pinBar') return confirmDlg('Lepas pin?', 'Pesan ini tidak lagi disematkan di atas.', 'Lepas pin', false, function () { setPin(0); });
    if (el.dataset.mid) return msgMenu(+el.dataset.mid);
    if (el.dataset.room) return roomMenu(el.dataset.room);
  }
  $('msgs').addEventListener('scroll', function () {
    if (!R) return;
    if (this.scrollTop < 40 && R.hasMore && !R.loadingOld) loadOlder();
    if (nearBottom()) { $('downBtn').classList.add('hidden'); R.newCnt = 0; markRead(R.room, R.lastId); }
  }, { passive: true });
  $('downBtn').onclick = function () { scrollBottom(); this.classList.add('hidden'); if (R) { R.newCnt = 0; markRead(R.room, R.lastId); } };
  $('btnKode').onclick = masukKode;
  $('btnManual').onclick = masukManual;
  $('back').onclick = closeRoom;
  $('send').onclick = function () { sendText(); };
  $('btnGal').innerHTML = svg('grid'); $('btnGal').onclick = function () { if (R) openGallery(R.room); };
  $('btnCari').innerHTML = svg('search'); $('btnCari').onclick = function () { if ($('rSearch').classList.contains('hidden')) openRSearch(); else closeRSearch(); };
  $('rqX').onclick = closeRSearch;
  $('rq').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); searchRoom(); } });
  $('txt').addEventListener('input', onType);
  $('file').addEventListener('change', function () { sendFile(this.files[0]); this.value = ''; });
  $('dlgWrap').addEventListener('click', function (ev) { if (ev.target === this) closeDlg(); });

  // Keyboard iPhone: tinggi layar ruang mengikuti area yang terlihat supaya kotak ketik tidak ketutup.
  function fitViewport() {
    var vv = window.visualViewport; if (!vv) return;
    ['room', 'page'].forEach(function (id) { var r = $(id); r.style.height = vv.height + 'px'; r.style.top = vv.offsetTop + 'px'; r.style.bottom = 'auto'; });
    if (R && document.activeElement === $('txt')) scrollBottom();
  }
  if (window.visualViewport) { visualViewport.addEventListener('resize', fitViewport); visualViewport.addEventListener('scroll', fitViewport); }
  function netState() { var off = !navigator.onLine; $('offline').classList.toggle('hidden', !off); $('rOff').classList.toggle('hidden', !off); }
  window.addEventListener('online', function () { netState(); if (R) pollRoom(); else if (cfg) refreshHome(); });
  window.addEventListener('offline', netState);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && cfg && cfg.token) { if (R) pollRoom(); else refreshHome(); loadKomentar(true); } });

  // ---------- MULAI ----------
  var roomT = null, komT = null;
  function start() {
    applyTema(); netState();
    if (!cfg || !cfg.url || !cfg.token) { show('login'); return; }
    show('main'); setTab('Chat'); loadKomentar(true);
    clearInterval(homeT); homeT = setInterval(function () { if (!document.hidden && !R && !$('main').classList.contains('hidden') && (curTab === 'Chat' || curTab === 'Anggota')) refreshHome(); }, 30000);
    clearInterval(roomT); roomT = setInterval(pollRoom, 4000);
    clearInterval(komT); komT = setInterval(function () { if (!document.hidden) loadKomentar(true); }, 60000);
    var q = /[?&]room=([^&]+)/.exec(location.search); // dibuka dari notifikasi
    if (q) { var rm = decodeURIComponent(q[1]); history.replaceState(null, '', location.pathname); refreshHome().then(function () { if (rooms.indexOf(rm) >= 0) openRoom(rm); }); }
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (ev) { var rm = ev.data && ev.data.openRoom; if (rm && cfg && rooms.indexOf(rm) >= 0) openRoom(rm); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  start();
})();
