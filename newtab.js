(function () {
  'use strict';

  const STORAGE_KEY = 'breezetab';
  const DB_NAME = 'BreezeTabFiles';
  const DB_VERSION = 1;

  const ENGINES = {
    google: { name: 'Google', url: 'https://www.google.com/search?q=' },
    bing: { name: 'Bing', url: 'https://www.bing.com/search?q=' },
    duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
    baidu: { name: 'Baidu', url: 'https://www.baidu.com/s?wd=' },
  };

  const ENGINE_KEYS = Object.keys(ENGINES);
  const DEFAULT_LINKS = [
    { id: '1', name: 'Gmail', url: 'https://mail.google.com', icon: '' },
    { id: '2', name: 'GitHub', url: 'https://github.com', icon: '' },
    { id: '3', name: 'YouTube', url: 'https://youtube.com', icon: '' },
    { id: '4', name: 'Reddit', url: 'https://reddit.com', icon: '' },
  ];

  const AUDIO_EXTS = ['.mp3', '.flac', '.wav', '.ogg', '.aac', '.m4a', '.wma', '.opus', '.webm'];

  let state = {
    engineIdx: 0,
    customEngines: [],
    links: [],
    wallpaperUrl: '',
    theme: 'dark',
    bgType: 'wallpaper',
    bgFileName: '',
    tracks: [],
    currentTrackIdx: -1,
    volume: 0.8,
    webdavUrl: '',
    webdavUser: '',
    webdavPass: '',
  };

  function getAllEngines() {
    var merged = {};
    Object.keys(ENGINES).forEach(function (k) { merged[k] = ENGINES[k]; });
    state.customEngines.forEach(function (ce) { merged[ce.id] = { name: ce.name, url: ce.url }; });
    return merged;
  }

  function getAllEngineKeys() {
    return Object.keys(ENGINES).concat(state.customEngines.map(function (ce) { return ce.id; }));
  }

  function populateEngineSelect() {
    var sel = $('#default-engine');
    sel.innerHTML = '';
    getAllEngineKeys().forEach(function (key) {
      var opt = document.createElement('option');
      opt.value = key;
      opt.textContent = getAllEngines()[key].name;
      sel.appendChild(opt);
    });
  }

  function renderCustomEngines() {
    var list = $('#custom-engine-list');
    list.innerHTML = '';
    state.customEngines.forEach(function (ce) {
      var row = document.createElement('div');
      row.className = 'link-edit-row';
      row.innerHTML = '<span>' + escapeHtml(ce.name) + ' (' + escapeHtml(ce.url) + ')</span>' +
        '<button class="remove-engine-btn" data-id="' + ce.id + '">Remove</button>';
      list.appendChild(row);
    });
  }

  let db = null;
  let audio = null;
  let playlistVisible = false;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  /* IndexedDB helpers */
  function openDB() {
    return new Promise(function (resolve, reject) {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        const d = e.target.result;
        if (!d.objectStoreNames.contains('files')) {
          d.createObjectStore('files');
        }
      };
      req.onsuccess = function (e) { resolve(e.target.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function dbPut(key, data) {
    return new Promise(function (resolve, reject) {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put(data, key);
      tx.oncomplete = resolve;
      tx.onerror = function () { reject(tx.error); };
    });
  }

  function dbGet(key) {
    return new Promise(function (resolve, reject) {
      const tx = db.transaction('files', 'readonly');
      const req = tx.objectStore('files').get(key);
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function dbDelete(key) {
    return new Promise(function (resolve, reject) {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').delete(key);
      tx.oncomplete = resolve;
      tx.onerror = function () { reject(tx.error); };
    });
  }

  function toBase64(str) {
    var bytes = new TextEncoder().encode(str);
    var binary = '';
    for (var i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  /* State persistence */
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        state.engineIdx = saved.engineIdx || 0;
        state.customEngines = saved.customEngines || [];
        state.links = saved.links && saved.links.length ? saved.links : DEFAULT_LINKS;
        state.wallpaperUrl = saved.wallpaperUrl || '';
        state.theme = saved.theme || 'dark';
        state.bgType = saved.bgType || 'wallpaper';
        state.bgFileName = saved.bgFileName || '';
        state.tracks = (saved.tracks || []).map(function (t) {
          return {
            id: t.id || getNextId(),
            name: t.name || 'Unknown',
            artist: t.artist || '',
            source: t.source || 'local',
            webdavHost: t.webdavHost || '',
            webdavPath: t.webdavPath || '',
            webdavUser: t.webdavUser || '',
            webdavPass: t.webdavPass || '',
            duration: t.duration || 0,
            blobUrl: '',
            blob: null,
          };
        });
        state.currentTrackIdx = saved.currentTrackIdx !== undefined ? saved.currentTrackIdx : -1;
        state.volume = saved.volume !== undefined ? saved.volume : 0.8;
        state.webdavUrl = saved.webdavUrl || '';
        state.webdavUser = saved.webdavUser || '';
        state.webdavPass = saved.webdavPass || '';
        return;
      }
    } catch (e) {}
    state.links = DEFAULT_LINKS;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        engineIdx: state.engineIdx,
        customEngines: state.customEngines,
        links: state.links,
        wallpaperUrl: state.wallpaperUrl,
        theme: state.theme,
        bgType: state.bgType,
        bgFileName: state.bgFileName,
        tracks: state.tracks.map(function (t) {
          return {
            id: t.id,
            name: t.name,
            artist: t.artist,
            source: t.source,
            webdavHost: t.webdavHost,
            webdavPath: t.webdavPath,
            webdavUser: t.webdavUser,
            webdavPass: t.webdavPass,
            duration: t.duration,
          };
        }),
        currentTrackIdx: state.currentTrackIdx,
        volume: state.volume,
        webdavUrl: state.webdavUrl,
        webdavUser: state.webdavUser,
        webdavPass: state.webdavPass,
      }));
    } catch (e) {}
  }

  /* Clock */
  function updateClock() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    $('#clock').textContent = h + ':' + m;

    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    $('#date').textContent = days[now.getDay()] + ', ' + months[now.getMonth()] + ' ' + now.getDate();

    const hour = now.getHours();
    let greeting = 'Good evening';
    if (hour < 12) greeting = 'Good morning';
    else if (hour < 18) greeting = 'Good afternoon';
    $('#greeting').textContent = greeting;
  }

  /* Background */
  function setWallpaper(url) {
    const w = $('#wallpaper');
    const vw = $('#bg-video-wrap');
    const vi = $('#bg-video');
    if (url) {
      w.style.backgroundImage = 'url(' + JSON.stringify(url) + ')';
      w.style.display = '';
      vw.classList.add('hidden');
      vi.pause();
      vi.src = '';
    } else {
      const seed = 'breeze-' + Date.now();
      const ww = window.innerWidth;
      const wh = window.innerHeight;
      w.style.backgroundImage = 'url(https://picsum.photos/seed/' + seed + '/' + ww + '/' + wh + ')';
      w.style.display = '';
      vw.classList.add('hidden');
    vi.pause();
    vi.src = '';
    }
  }

  function setImageBackground(dataUrl) {
    const w = $('#wallpaper');
    const vw = $('#bg-video-wrap');
    const vi = $('#bg-video');
    w.style.backgroundImage = 'url(' + dataUrl + ')';
    w.style.display = '';
    vw.classList.add('hidden');
    vi.pause();
    vi.src = '';
  }

  function setVideoBackground(url) {
    const w = $('#wallpaper');
    const vw = $('#bg-video-wrap');
    const vi = $('#bg-video');
    w.style.display = 'none';
    vw.classList.remove('hidden');
    vi.src = url;
    vi.load();
    vi.play().catch(function () {});
  }

  async function loadBackground() {
    if (state.bgType === 'wallpaper') {
      setWallpaper(state.wallpaperUrl);
    } else if (state.bgType === 'image') {
      try {
        const data = await dbGet('bg-image');
        if (data) {
          setImageBackground(data);
        } else {
          setWallpaper(state.wallpaperUrl);
        }
      } catch (e) {
        setWallpaper(state.wallpaperUrl);
      }
    } else if (state.bgType === 'video') {
      try {
        const data = await dbGet('bg-video');
        if (data) {
          const blob = new Blob([data]);
          const url = URL.createObjectURL(blob);
          setVideoBackground(url);
        } else {
          setWallpaper(state.wallpaperUrl);
        }
      } catch (e) {
        setWallpaper(state.wallpaperUrl);
      }
    }
  }

  /* Theme */
  function resolveTheme(pref) {
    if (pref === 'auto') {
      return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    return pref;
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const isLight = theme === 'light';
    document.getElementById('theme-icon-sun').style.display = isLight ? '' : 'none';
    document.getElementById('theme-icon-moon').style.display = isLight ? 'none' : '';
    document.getElementById('theme-select').value = state.theme;
  }

  function cycleTheme() {
    const order = ['dark', 'light', 'auto'];
    const idx = order.indexOf(state.theme);
    state.theme = order[(idx + 1) % order.length];
    applyTheme(resolveTheme(state.theme));
    saveState();
  }

  /* Search */
  function updateEngineLabel() {
    var keys = getAllEngineKeys();
    var engines = getAllEngines();
    var engine = engines[keys[state.engineIdx]];
    if (!engine) { state.engineIdx = 0; engine = engines[keys[0]]; }
    $('#search-engine-label').textContent = engine.name;
    $('#default-engine').value = keys[state.engineIdx];
  }

  function cycleEngine() {
    var keys = getAllEngineKeys();
    state.engineIdx = (state.engineIdx + 1) % keys.length;
    updateEngineLabel();
    saveState();
  }

  function doSearch(query) {
    var keys = getAllEngineKeys();
    var engines = getAllEngines();
    var engine = engines[keys[state.engineIdx]] || engines[keys[0]];
    var isUrl = /^https?:\/\//i.test(query) || (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?\.[a-z]{2,}($|\/)/i.test(query) && !/\s/.test(query));

    if (isUrl) {
      var url = query.startsWith('http') ? query : 'https://' + query;
      window.location.href = url;
    } else {
      window.location.href = engine.url + encodeURIComponent(query);
    }
  }

  /* Quick links */
  function renderLinks() {
    const grid = $('#link-grid');
    grid.innerHTML = '';
    state.links.forEach(function (link) {
      const a = document.createElement('a');
      a.className = 'link-item';
      a.href = link.url;
      a.target = '_self';
      a.rel = 'noopener';
      a.title = link.name;

      const iconDiv = document.createElement('div');
      iconDiv.className = 'link-icon';
      if (link.icon) {
        const img = document.createElement('img');
        img.src = link.icon;
        img.alt = '';
        img.loading = 'lazy';
        iconDiv.appendChild(img);
      } else {
        iconDiv.textContent = link.name.charAt(0).toUpperCase();
        iconDiv.style.background = stringToColor(link.name);
      }

      const label = document.createElement('span');
      label.className = 'link-label';
      label.textContent = link.name;

      a.appendChild(iconDiv);
      a.appendChild(label);

      a.addEventListener('click', function (e) {
        e.preventDefault();
        window.location.href = link.url;
      });

      a.addEventListener('contextmenu', function (e) {
        e.preventDefault();
        openEditModal(link.id);
      });

      grid.appendChild(a);
    });
  }

  function stringToColor(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash) % 360;
    return 'hsl(' + hue + ', 50%, 35%)';
  }

  function renderLinkEditor() {
    const editor = $('#link-editor');
    editor.innerHTML = '';
    state.links.forEach(function (link) {
      const row = document.createElement('div');
      row.className = 'link-edit-row';
      row.innerHTML = '<span>' + escapeHtml(link.name) + '</span>' +
        '<button class="edit-link-btn" data-id="' + link.id + '">Edit</button>';
      row.querySelector('.edit-link-btn').addEventListener('click', function () {
        openEditModal(link.id);
      });
      editor.appendChild(row);
    });
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  let modalTargetId = null;

  function openEditModal(id) {
    const link = state.links.find(function (l) { return l.id === id; });
    if (!link) return;
    modalTargetId = id;
    $('#edit-name').value = link.name;
    $('#edit-url').value = link.url;
    $('#edit-icon').value = link.icon || '';
    $('#edit-modal').classList.remove('hidden');
    $('#edit-name').focus();
  }

  function closeEditModal() {
    $('#edit-modal').classList.add('hidden');
    modalTargetId = null;
  }

  function getNextId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* Music player */
  function formatTime(sec) {
    if (isNaN(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ':' + String(s).padStart(2, '0');
  }

  function updateMusicUI() {
    const hasTracks = state.tracks.length > 0;
    $('#music-empty-state').classList.toggle('hidden', hasTracks);
    $('#music-controls').classList.toggle('hidden', !hasTracks);
    $('#music-info').classList.toggle('hidden', !hasTracks);
    $('#music-progress-wrap').classList.toggle('hidden', !hasTracks);
    $('#music-extra').classList.toggle('hidden', !hasTracks);

    if (!hasTracks) {
      updateMusicSourceInfo();
      return;
    }

    const track = state.tracks[state.currentTrackIdx];
    const nameEl = $('#music-track-name');
    const artistEl = $('#music-track-artist');
    const playIcon = $('#play-icon');
    const pauseIcon = $('#pause-icon');

    if (track) {
      nameEl.textContent = track.name;
      artistEl.textContent = track.artist || '';
      const isPlaying = audio && !audio.paused;
      playIcon.style.display = isPlaying ? 'none' : '';
      pauseIcon.style.display = isPlaying ? '' : 'none';
    } else {
      nameEl.textContent = '';
      artistEl.textContent = '';
      playIcon.style.display = '';
      pauseIcon.style.display = 'none';
    }

    renderPlaylist();
    updateMusicSourceInfo();
  }

  function renderPlaylist() {
    const container = $('#playlist-tracks');
    const empty = $('#playlist-empty');
    container.innerHTML = '';
    if (state.tracks.length === 0) {
      empty.style.display = '';
      return;
    }
    empty.style.display = 'none';

    state.tracks.forEach(function (track, i) {
      const div = document.createElement('div');
      div.className = 'playlist-track' + (i === state.currentTrackIdx ? ' active' : '');
      div.innerHTML =
        '<span class="playlist-track-idx">' + (i + 1) + '</span>' +
        '<div class="playlist-track-info">' +
          '<div class="playlist-track-name">' + escapeHtml(track.name) + '</div>' +
          '<div class="playlist-track-artist">' + escapeHtml(track.artist || '') + '</div>' +
        '</div>' +
        '<span class="playlist-track-dur">' + (track.duration ? formatTime(track.duration) : '--:--') + '</span>' +
        '<button class="playlist-track-remove" data-idx="' + i + '">&times;</button>';

      div.addEventListener('click', function (e) {
        if (e.target.closest('.playlist-track-remove')) return;
        playTrack(i);
      });

      div.querySelector('.playlist-track-remove').addEventListener('click', function (e) {
        e.stopPropagation();
        removeTrack(i);
      });

      container.appendChild(div);
    });
  }

  function loadWebdavTrack(track) {
    function doPlay(url) {
      audio.src = url;
      audio.load();
      audio.play().catch(function () {});
    }

    var dlProgress = $('#music-dl-progress');
    var dlBar = $('#music-dl-bar');

    if (db && track.id) {
      dbGet('track-' + track.id).then(function (data) {
        if (data && data.byteLength > 0) {
          var blob = new Blob([data]);
          track.blobUrl = URL.createObjectURL(blob);
          track.blob = blob;
          doPlay(track.blobUrl);
          updateMusicUI();
          return;
        }
        startDownload();
      }).catch(function () { startDownload(); });
    } else {
      startDownload();
    }

    function startDownload() {
      dlProgress.classList.remove('hidden');
      webdavFetchFile(track.webdavHost, track.webdavUser, track.webdavPass, track.webdavPath, function (pct) {
        dlBar.style.width = pct + '%';
        dlBar.textContent = pct + '%';
      }).then(function (data) {
        dlProgress.classList.add('hidden');
        dlBar.style.width = '0';
        dlBar.textContent = '';
        var blob = new Blob([data]);
        track.blobUrl = URL.createObjectURL(blob);
        track.blob = blob;
        if (db && track.id) dbPut('track-' + track.id, data).catch(function () {});
        doPlay(track.blobUrl);
        updateMusicUI();
      }).catch(function (e) {
        dlProgress.classList.add('hidden');
        dlBar.style.width = '0';
        dlBar.textContent = '';
        $('#music-track-name').textContent = 'Failed: ' + track.name;
      });
    }
  }

  function playTrack(idx) {
    if (idx < 0 || idx >= state.tracks.length) return;
    state.currentTrackIdx = idx;
    const track = state.tracks[idx];

    function doPlay(url) {
      audio.src = url;
      audio.load();
      audio.play().catch(function () {});
    }

    if (track.blobUrl) {
      doPlay(track.blobUrl);
    } else if (track.source === 'webdav' && track.webdavHost && track.webdavPath) {
      $('#music-track-name').textContent = 'Loading ' + track.name + '...';
      loadWebdavTrack(track);
    } else if (track.url) {
      doPlay(track.url);
    } else {
      $('#music-track-name').textContent = 'Unavailable — re-import';
    }
    saveState();
    updateMusicUI();
  }

  function togglePlay() {
    if (state.tracks.length === 0) return;
    if (state.currentTrackIdx < 0) {
      playTrack(0);
      return;
    }
    if (audio.paused) {
      audio.play().catch(function () {});
    } else {
      audio.pause();
    }
    updateMusicUI();
  }

  function nextTrack() {
    if (state.tracks.length === 0) return;
    const idx = (state.currentTrackIdx + 1) % state.tracks.length;
    playTrack(idx);
  }

  function prevTrack() {
    if (state.tracks.length === 0) return;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const idx = (state.currentTrackIdx - 1 + state.tracks.length) % state.tracks.length;
    playTrack(idx);
  }

  function removeTrack(idx) {
    const track = state.tracks[idx];
    if (track.blobUrl) {
      URL.revokeObjectURL(track.blobUrl);
    }
    if (track.id && db) {
      dbDelete('track-' + track.id).catch(function () {});
    }
    state.tracks.splice(idx, 1);
    if (state.tracks.length === 0) {
      state.currentTrackIdx = -1;
      audio.pause();
      audio.src = '';
    } else if (idx <= state.currentTrackIdx) {
      state.currentTrackIdx = Math.max(0, state.currentTrackIdx - 1);
      if (state.currentTrackIdx >= state.tracks.length) {
        state.currentTrackIdx = state.tracks.length - 1;
      }
    }
    saveState();
    updateMusicUI();
    if (state.tracks.length > 0 && state.currentTrackIdx >= 0) {
      playTrack(state.currentTrackIdx);
    }
  }

  function addTracks(newTracks) {
    newTracks.forEach(function (t) {
      state.tracks.push(t);
    });
    if (state.currentTrackIdx < 0 && state.tracks.length > 0) {
      state.currentTrackIdx = 0;
    }
    saveState();
    updateMusicUI();
    if (audio.paused && state.tracks.length > 0 && state.currentTrackIdx >= 0) {
      playTrack(state.currentTrackIdx);
    }
  }

  function togglePlaylist() {
    playlistVisible = !playlistVisible;
    $('#playlist-panel').classList.toggle('hidden', !playlistVisible);
  }

  function updateMusicSourceInfo() {
    const el = $('#music-source-info');
    if (state.tracks.length === 0) {
      el.textContent = 'No tracks loaded. Use the playlist to add music.';
    } else {
      el.textContent = state.tracks.length + ' track(s) loaded. ' + (state.currentTrackIdx >= 0 ? 'Now playing: ' + state.tracks[state.currentTrackIdx].name : 'No track selected.');
    }
  }

  /* WebDAV */
  function webdavBuildUrl(url, path) {
    var base = url.replace(/\/+$/, '') + '/';
    if (!path || path === '/') return base;
    if (path.indexOf('://') !== -1) return path;
    if (path.charAt(0) === '/') {
      var m = url.match(/^https?:\/\/[^\/]+/);
      return (m ? m[0] : '') + path;
    }
    return base + path;
  }

  async function webdavListFiles(url, user, pass, path) {
    const fullUrl = webdavBuildUrl(url, path);
    const headers = { 'Depth': '1' };
    if (user) {
      headers['Authorization'] = 'Basic ' + toBase64(user + ':' + pass);
    }
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 15000);
    var res;
    try {
      res = await fetch(fullUrl, { method: 'PROPFIND', headers: headers, signal: controller.signal });
    } catch (e) {
      clearTimeout(timer);
      if (e.name === 'AbortError') throw new Error('Timeout');
      throw e;
    }
    clearTimeout(timer);
    if (!res.ok) throw new Error('WebDAV error: ' + res.status);
    const text = await res.text();
    const parser = new DOMParser();
    const xml = parser.parseFromString(text, 'text/xml');
    const responses = xml.querySelectorAll('d\\:response, response');
    const items = [];
    responses.forEach(function (resp) {
      const href = resp.querySelector('d\\:href, href');
      if (!href) return;
      let name = href.textContent.replace(/\/$/, '').split('/').pop() || '/';
      const isDir = resp.querySelector('d\\:collection, collection') !== null;
      const contentType = resp.querySelector('d\\:getcontenttype, getcontenttype');
      items.push({ name: decodeURIComponent(name), path: href.textContent, isDir: isDir, contentType: contentType ? contentType.textContent : '' });
    });
    items.sort(function (a, b) {
      if (a.isDir && !b.isDir) return -1;
      if (!a.isDir && b.isDir) return 1;
      return a.name.localeCompare(b.name);
    });
    return items;
  }

  async function webdavFetchFile(url, user, pass, filePath, onProgress) {
    var fullUrl = webdavBuildUrl(url, filePath);
    var headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    };
    if (user) {
      headers['Authorization'] = 'Basic ' + toBase64(user + ':' + pass);
    }
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 120000);
    try {
      var res = await fetch(fullUrl, { headers: headers, signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var total = parseInt(res.headers.get('Content-Length')) || 0;
      var received = 0;
      var chunks = [];
      var reader = res.body.getReader();
      while (true) {
        var result = await reader.read();
        if (result.done) break;
        chunks.push(result.value);
        received += result.value.byteLength;
        if (onProgress && total) onProgress(Math.round(received / total * 100));
      }
      var buf = new Uint8Array(received);
      var pos = 0;
      for (var i = 0; i < chunks.length; i++) {
        buf.set(new Uint8Array(chunks[i]), pos);
        pos += chunks[i].byteLength;
      }
      return buf.buffer;
    } catch (e) {
      clearTimeout(timer);
      if (e.name === 'AbortError') throw new Error('Timeout');
      throw e;
    }
  }

  let webdavCurrentPath = '/';
  let webdavServerUrl = '';

  async function openWebdavBrowser(url, user, pass) {
    webdavServerUrl = url;
    webdavCurrentPath = '/';
    $('#webdav-browser').classList.remove('hidden');
    await webdavNavigate('/');
  }

  async function webdavNavigate(path) {
    const status = $('#webdav-status');
    const container = $('#webdav-files');
    const pathEl = $('#webdav-path');

    status.textContent = 'Loading...';
    container.innerHTML = '';

    try {
      const items = await webdavListFiles(webdavServerUrl, state.webdavUser, state.webdavPass, path);
      webdavCurrentPath = path;
      pathEl.textContent = 'Path: ' + (path || '/');

      container.innerHTML = '';

      if (path !== '/') {
        const parent = document.createElement('div');
        parent.className = 'webdav-file folder';
        parent.innerHTML = '<span class="w-icon">..</span><span class="w-name">..</span>';
        parent.addEventListener('click', function () {
          const parts = path.replace(/\/$/, '').split('/');
          parts.pop();
          webdavNavigate(parts.join('/') || '/');
        });
        container.appendChild(parent);
      }

      items.forEach(function (item) {
        if (item.name === '' || item.path === path || item.path.replace(/\/$/, '') === path.replace(/\/$/, '')) return;
        const div = document.createElement('div');
        div.className = 'webdav-file' + (item.isDir ? ' folder' : '');

        const ext = item.name.toLowerCase().slice(item.name.lastIndexOf('.'));
        const isAudio = AUDIO_EXTS.indexOf(ext) !== -1;

        div.innerHTML =
          '<span class="w-icon">' + (item.isDir ? '&#128193;' : (isAudio ? '&#9835;' : '&#128196;')) + '</span>' +
          '<span class="w-name">' + escapeHtml(item.name) + '</span>';

        if (item.isDir) {
          div.addEventListener('click', function () {
            webdavNavigate(item.path);
          });
        } else if (isAudio) {
          const addBtn = document.createElement('button');
          addBtn.className = 'w-add';
          addBtn.textContent = 'Add';
          addBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            webdavAddTrack(item.path, item.name);
          });
          div.appendChild(addBtn);
        }

        container.appendChild(div);
      });

      status.textContent = items.length + ' item(s)';
    } catch (e) {
      status.textContent = 'Error: ' + e.message;
    }
  }

  async function webdavAddTrack(filePath, fileName) {
    const status = $('#webdav-status');
    const progWrap = $('#webdav-progress-wrap');
    const progFill = $('#webdav-progress-fill');
    try {
      status.textContent = 'Downloading ' + fileName + '...';
      progWrap.classList.remove('hidden');
      progFill.style.width = '0';
      var dirUrl = webdavBuildUrl(webdavServerUrl, webdavCurrentPath);
      var fetchUrl = webdavBuildUrl(dirUrl, filePath);
      const data = await webdavFetchFile(fetchUrl, state.webdavUser, state.webdavPass, fetchUrl, function (pct) {
        progFill.style.width = pct + '%';
        status.textContent = 'Downloading ' + fileName + ' (' + pct + '%)';
      });
      progWrap.classList.add('hidden');
      progFill.style.width = '0';
      const blob = new Blob([data]);
      const url = URL.createObjectURL(blob);
      const name = fileName.replace(/\.[^.]+$/, '');
      var trackId = getNextId();
      if (db) dbPut('track-' + trackId, data).catch(function () {});
      addTracks([{
        id: trackId,
        name: name,
        artist: 'WebDAV',
        source: 'webdav',
        webdavHost: webdavServerUrl,
        webdavPath: fetchUrl,
        webdavUser: state.webdavUser,
        webdavPass: state.webdavPass,
        duration: 0,
        blobUrl: url,
        blob: blob,
      }]);
      status.textContent = 'Added ' + fileName;
    } catch (e) {
      progWrap.classList.add('hidden');
      progFill.style.width = '0';
      status.textContent = 'Error: ' + e.message;
      console.error('WebDAV fetch failed', e);
    }
  }

  /* Local files */
  function handleLocalFiles(files) {
    var promises = [];
    for (var i = 0; i < files.length; i++) {
      promises.push(readAudioFile(files[i]));
    }
    Promise.all(promises).then(function (results) {
      var newTracks = [];
      results.forEach(function (item) {
        if (!item) return;
        var trackId = getNextId();
        if (db) dbPut('track-' + trackId, item.data).catch(function () {});
        var blob = new Blob([item.data]);
        var url = URL.createObjectURL(blob);
        newTracks.push({
          id: trackId,
          name: item.name,
          artist: '',
          source: 'local',
          webdavHost: '',
          webdavPath: '',
          webdavUser: '',
          webdavPass: '',
          duration: 0,
          blobUrl: url,
          blob: blob,
        });
      });
      if (newTracks.length > 0) addTracks(newTracks);
    });
  }

  function readAudioFile(file) {
    return new Promise(function (resolve) {
      var ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
      if (AUDIO_EXTS.indexOf(ext) === -1) { resolve(null); return; }
      var reader = new FileReader();
      reader.onload = function (e) {
        resolve({ data: e.target.result, name: file.name.replace(/\.[^.]+$/, '') });
      };
      reader.onerror = function () { resolve(null); };
      reader.readAsArrayBuffer(file);
    });
  }

  function openLocalFilePicker() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'audio/*';
    input.multiple = true;
    input.addEventListener('change', function () {
      if (input.files) handleLocalFiles(input.files);
    });
    input.click();
  }

  /* Settings */
  function openSettings() {
    $('#settings-overlay').classList.remove('hidden');
    $('#wallpaper-url').value = state.wallpaperUrl;
    populateEngineSelect();
    $('#default-engine').value = getAllEngineKeys()[state.engineIdx];
    $('#theme-select').value = state.theme;
    updateBgUI();
    updateMusicSourceInfo();
    renderCustomEngines();
  }

  function closeSettings() {
    $('#settings-overlay').classList.add('hidden');
  }

  function updateBgUI() {
    const btns = {
      wallpaper: $('#bg-wallpaper'),
      image: $('#bg-image'),
      video: $('#bg-video-btn'),
    };
    Object.keys(btns).forEach(function (k) {
      btns[k].classList.toggle('active', k === state.bgType);
    });

    const urlGroup = $('#bg-url-group');
    const uploadGroup = $('#bg-upload-group');
    const uploadBtn = $('#bg-upload-btn');
    const fileName = $('#bg-upload-name');
    const removeBtn = $('#bg-remove-btn');

    if (state.bgType === 'wallpaper') {
      urlGroup.style.display = '';
      uploadGroup.classList.add('hidden');
    } else {
      urlGroup.style.display = 'none';
      uploadGroup.classList.remove('hidden');
      uploadBtn.textContent = state.bgType === 'image' ? 'Choose image' : 'Choose video';
      $('#bg-file-input').accept = state.bgType === 'image' ? 'image/*' : 'video/*';
      if (state.bgFileName) {
        fileName.textContent = state.bgFileName;
        removeBtn.classList.remove('hidden');
      } else {
        fileName.textContent = 'No file selected';
        removeBtn.classList.add('hidden');
      }
    }
  }

  /* Init */
  function init() {
    loadState();
    updateClock();
    setInterval(updateClock, 1000);

    openDB().then(function (d) {
      db = d;
      loadBackground();
      return restoreTrackBlobs();
    }).then(function () {
      if (state.tracks.length > 0 && state.currentTrackIdx >= 0) {
        preloadTrack(state.currentTrackIdx);
      }
    }).catch(function () {
      setWallpaper(state.wallpaperUrl);
    });

    audio = $('#audio-player');
    audio.volume = state.volume;

    updateEngineLabel();
    renderLinks();

    /* Search events */
    $('#search-engine-label').addEventListener('click', cycleEngine);
    $('#search-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        const val = this.value.trim();
        if (val) doSearch(val);
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        cycleEngine();
      }
    });
    $('#search-btn').addEventListener('click', function () {
      const val = $('#search-input').value.trim();
      if (val) doSearch(val);
    });

    /* Quick links */
    $('#add-link-btn').addEventListener('click', function () {
      const name = prompt('Shortcut name:');
      if (!name) return;
      const url = prompt('URL:');
      if (!url) return;
      state.links.push({ id: getNextId(), name: name.trim(), url: url.trim(), icon: '' });
      renderLinks();
      saveState();
    });

    /* Theme */
    applyTheme(resolveTheme(state.theme));
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', function () {
      if (state.theme === 'auto') {
        applyTheme(resolveTheme('auto'));
      }
    });
    $('#theme-btn').addEventListener('click', cycleTheme);

    /* Settings */
    $('#settings-btn').addEventListener('click', openSettings);
    $('#settings-close').addEventListener('click', closeSettings);
    $('#settings-overlay').addEventListener('click', function (e) {
      if (e.target === this) closeSettings();
    });
    $('#refresh-wallpaper').addEventListener('click', function () {
      const url = $('#wallpaper-url').value.trim();
      state.wallpaperUrl = url;
      state.bgType = 'wallpaper';
      setWallpaper(url || '');
      saveState();
      updateBgUI();
    });
    $('#theme-select').addEventListener('change', function () {
      state.theme = this.value;
      applyTheme(resolveTheme(state.theme));
      saveState();
    });
    $('#default-engine').addEventListener('change', function () {
      var keys = getAllEngineKeys();
      var idx = keys.indexOf(this.value);
      if (idx !== -1) {
        state.engineIdx = idx;
        updateEngineLabel();
        saveState();
      }
    });

    /* Custom search engines */
    $('#add-engine-btn').addEventListener('click', function () {
      var name = $('#new-engine-name').value.trim();
      var url = $('#new-engine-url').value.trim();
      if (!name || !url) return;
      state.customEngines.push({ id: getNextId(), name: name, url: url });
      $('#new-engine-name').value = '';
      $('#new-engine-url').value = '';
      renderCustomEngines();
      saveState();
    });
    $('#custom-engine-list').addEventListener('click', function (e) {
      var btn = e.target.closest('.remove-engine-btn');
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      state.customEngines = state.customEngines.filter(function (ce) { return ce.id !== id; });
      renderCustomEngines();
      saveState();
    });

    /* Background upload */
    $('#bg-wallpaper').addEventListener('click', function () {
      state.bgType = 'wallpaper';
      saveState();
      updateBgUI();
      loadBackground();
    });
    $('#bg-image').addEventListener('click', function () {
      state.bgType = 'image';
      saveState();
      updateBgUI();
    });
    $('#bg-video-btn').addEventListener('click', function () {
      state.bgType = 'video';
      saveState();
      updateBgUI();
    });
    $('#bg-upload-btn').addEventListener('click', function () {
      $('#bg-file-input').click();
    });
    $('#bg-file-input').addEventListener('change', async function () {
      const file = this.files[0];
      if (!file) return;
      const isVideo = state.bgType === 'video';
      const key = isVideo ? 'bg-video' : 'bg-image';
      state.bgFileName = file.name;
      saveState();
      updateBgUI();

      const reader = new FileReader();
      reader.onload = async function (e) {
        if (isVideo) {
          const data = e.target.result;
          await dbPut(key, data);
          const blob = new Blob([data]);
          const url = URL.createObjectURL(blob);
          setVideoBackground(url);
        } else {
          const dataUrl = e.target.result;
          await dbPut(key, dataUrl);
          setImageBackground(dataUrl);
        }
      };
      if (isVideo) {
        reader.readAsArrayBuffer(file);
      } else {
        reader.readAsDataURL(file);
      }
    });
    $('#bg-remove-btn').addEventListener('click', async function () {
      const key = state.bgType === 'video' ? 'bg-video' : 'bg-image';
      await dbDelete(key);
      state.bgFileName = '';
      state.bgType = 'wallpaper';
      saveState();
      updateBgUI();
      loadBackground();
    });

    /* Edit modal */
    $('#edit-cancel').addEventListener('click', closeEditModal);
    $('#edit-modal').addEventListener('click', function (e) {
      if (e.target === this) closeEditModal();
    });
    $('#edit-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const name = $('#edit-name').value.trim();
      const url = $('#edit-url').value.trim();
      const icon = $('#edit-icon').value.trim();
      if (!name || !url) return;
      const link = state.links.find(function (l) { return l.id === modalTargetId; });
      if (link) {
        link.name = name;
        link.url = url;
        link.icon = icon;
        renderLinks();
        saveState();
      }
      closeEditModal();
    });
    $('#edit-delete').addEventListener('click', function () {
      if (!modalTargetId) return;
      if (!confirm('Delete this shortcut?')) return;
      state.links = state.links.filter(function (l) { return l.id !== modalTargetId; });
      renderLinks();
      saveState();
      closeEditModal();
    });

    /* Music player */
    $('#music-play').addEventListener('click', togglePlay);
    $('#music-next').addEventListener('click', nextTrack);
    $('#music-prev').addEventListener('click', prevTrack);
    $('#music-playlist-toggle').addEventListener('click', togglePlaylist);
    $('#playlist-close').addEventListener('click', togglePlaylist);
    $('#playlist-add-webdav').addEventListener('click', function () {
      $('#webdav-dialog').classList.remove('hidden');
      if (state.webdavUrl) {
        $('#webdav-url').value = state.webdavUrl;
        $('#webdav-user').value = state.webdavUser;
        $('#webdav-pass').value = state.webdavPass;
      }
    });
    $('#playlist-add-local').addEventListener('click', openLocalFilePicker);
    $('#music-add-webdav').addEventListener('click', function () {
      $('#webdav-dialog').classList.remove('hidden');
      if (state.webdavUrl) {
        $('#webdav-url').value = state.webdavUrl;
        $('#webdav-user').value = state.webdavUser;
        $('#webdav-pass').value = state.webdavPass;
      }
    });
    $('#music-add-local').addEventListener('click', openLocalFilePicker);

    $('#webdav-cancel').addEventListener('click', function () {
      $('#webdav-dialog').classList.add('hidden');
      $('#webdav-browser').classList.add('hidden');
      $('#webdav-files').innerHTML = '';
      $('#webdav-progress-wrap').classList.add('hidden');
      $('#webdav-progress-fill').style.width = '0';
    });
    $('#webdav-form').addEventListener('submit', function (e) {
      e.preventDefault();
      state.webdavUrl = $('#webdav-url').value.trim();
      state.webdavUser = $('#webdav-user').value.trim();
      state.webdavPass = $('#webdav-pass').value;
      saveState();
      $('#webdav-connect').disabled = true;
      $('#webdav-connect').textContent = 'Connecting...';
      openWebdavBrowser(state.webdavUrl, state.webdavUser, state.webdavPass).then(function () {
        $('#webdav-connect').disabled = false;
        $('#webdav-connect').textContent = 'Refresh';
      }).catch(function () {
        $('#webdav-connect').disabled = false;
        $('#webdav-connect').textContent = 'Connect & Browse';
      });
    });

    /* Audio events */
    audio.addEventListener('timeupdate', function () {
      const current = audio.currentTime;
      const dur = audio.duration || 0;
      $('#music-time-current').textContent = formatTime(current);
      $('#music-time-total').textContent = formatTime(dur);
      if (dur > 0) {
        $('#music-progress-fill').style.width = (current / dur * 100) + '%';
      }
    });
    audio.addEventListener('loadedmetadata', function () {
      $('#music-time-total').textContent = formatTime(audio.duration);
      if (state.currentTrackIdx >= 0 && state.currentTrackIdx < state.tracks.length) {
        state.tracks[state.currentTrackIdx].duration = audio.duration;
      }
    });
    audio.addEventListener('ended', nextTrack);
    audio.addEventListener('play', function () {
      initVisualizer();
      startVisualizer();
      updateMusicUI();
    });
    audio.addEventListener('pause', function () {
      stopVisualizer();
      updateMusicUI();
    });

    /* Volume */
    $('#music-volume').addEventListener('input', function () {
      audio.volume = parseFloat(this.value);
      state.volume = audio.volume;
      saveState();
    });

    /* Progress seek */
    $('#music-progress').addEventListener('click', function (e) {
      const rect = this.getBoundingClientRect();
      const pct = (e.clientX - rect.left) / rect.width;
      if (audio.duration) {
        audio.currentTime = pct * audio.duration;
      }
    });

    /* Keyboard */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('#edit-modal').classList.contains('hidden')) {
          closeEditModal();
          return;
        }
        if (!$('#webdav-dialog').classList.contains('hidden')) {
          $('#webdav-dialog').classList.add('hidden');
          $('#webdav-browser').classList.add('hidden');
          $('#webdav-files').innerHTML = '';
          $('#webdav-progress-wrap').classList.add('hidden');
          $('#webdav-progress-fill').style.width = '0';
          return;
        }
        if (!$('#settings-overlay').classList.contains('hidden')) {
          closeSettings();
          return;
        }
        if (playlistVisible) {
          togglePlaylist();
          return;
        }
        if (document.activeElement === $('#search-input')) {
          $('#search-input').blur();
          return;
        }
      }
      if (e.key === '/' && document.activeElement !== $('#search-input')) {
        if ($('#settings-overlay').classList.contains('hidden')) {
          e.preventDefault();
          $('#search-input').focus();
        }
      }
      if (e.key === ' ' && e.target === document.body) {
        e.preventDefault();
        togglePlay();
      }
    });

    /* Initial state */
    updateMusicUI();
  }

  function restoreTrackBlobs() {
    return Promise.all(state.tracks.map(function (track) {
      if (!track.id) return Promise.resolve();
      return dbGet('track-' + track.id).then(function (data) {
        if (data && data.byteLength > 0) {
          var blob = new Blob([data]);
          track.blobUrl = URL.createObjectURL(blob);
          track.blob = blob;
          if (state.currentTrackIdx >= 0 && state.tracks[state.currentTrackIdx] === track) {
            preloadTrack(state.currentTrackIdx);
          }
          updateMusicUI();
        }
      }).catch(function () {});
    }));
  }

  /* Visualizer */
  let audioCtx = null;
  let vizAnalyser = null;
  let vizAnimId = null;

  function initVisualizer() {
    if (audioCtx) return;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      vizAnalyser = audioCtx.createAnalyser();
      vizAnalyser.fftSize = 128;
      var src = audioCtx.createMediaElementSource(audio);
      src.connect(vizAnalyser);
      vizAnalyser.connect(audioCtx.destination);
    } catch (e) {}
  }

  function startVisualizer() {
    if (!vizAnalyser || !audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    var canvas = $('#music-viz');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var bufferLength = vizAnalyser.frequencyBinCount;
    var dataArray = new Uint8Array(bufferLength);
    var barCount = 48;

    function draw() {
      vizAnimId = requestAnimationFrame(draw);
      vizAnalyser.getByteFrequencyData(dataArray);
      var w = canvas.width = canvas.offsetWidth;
      var h = canvas.height = canvas.offsetHeight;
      ctx.clearRect(0, 0, w, h);
      if (audio.paused) return;
      var barW = w / barCount;
      var step = Math.floor(bufferLength / barCount);
      for (var i = 0; i < barCount; i++) {
        var sum = 0;
        for (var j = 0; j < step; j++) sum += dataArray[i * step + j] || 0;
        var avg = sum / step / 255;
        var barH = avg * h * 0.9;
        var hue = 140 + avg * 40;
        ctx.fillStyle = 'hsla(' + hue + ', 70%, 60%, 0.25)';
        ctx.fillRect(i * barW, h - barH, barW - 1, barH);
      }
    }
    draw();
  }

  function stopVisualizer() {
    if (vizAnimId) { cancelAnimationFrame(vizAnimId); vizAnimId = null; }
    var canvas = $('#music-viz');
    if (canvas) {
      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function preloadTrack(idx) {
    const track = state.tracks[idx];
    if (!track || !track.blobUrl) {
      audio.src = '';
      return;
    }
    audio.src = track.blobUrl;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
