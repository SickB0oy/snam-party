/* Snam Party — manette téléphone. Affiche les écrans envoyés par la TV et lui renvoie les actions. */
(function () {
  var app = document.getElementById('app');
  var statusEl = document.getElementById('status');
  var meEl = document.getElementById('me');
  var ws = null, current = null, cleanup = null, gridUpdate = null;

  // Identifiant persistant (pour se reconnecter sans perdre ses points)
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  var myId = store('sp_id');
  if (!myId || !/^[A-Za-z0-9_-]{1,40}$/.test(myId)) {
    myId = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    store('sp_id', myId);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel) { return app.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(app.querySelectorAll(sel)); }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { } }
  function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
  /** Réaction immédiate au toucher (sans attendre le "click"). */
  function press(el, fn) {
    if (!el) return;
    var supportsPointer = !!window.PointerEvent;
    el.addEventListener(supportsPointer ? 'pointerdown' : 'touchstart', function (e) {
      e.preventDefault(); fn(e);
    }, { passive: false });
    if (!supportsPointer) el.addEventListener('mousedown', function (e) { e.preventDefault(); fn(e); });
  }

  function toast(text) {
    var t = document.createElement('div');
    t.className = 'ptoast'; t.textContent = text;
    document.getElementById('toasts').appendChild(t);
    setTimeout(function () { t.remove(); }, 2200);
  }

  function status(html) {
    if (!html) { statusEl.classList.add('hidden'); return; }
    statusEl.innerHTML = html;
    statusEl.classList.remove('hidden');
  }

  // ----------------------------------------------------------------- Connexion
  function connect() {
    ws = new WebSocket('ws://' + location.host + '/ws?role=player&id=' + encodeURIComponent(myId));
    ws.onopen = function () { status(null); };
    ws.onclose = function () {
      status('<div class="spinner"></div><div>Connexion à la TV perdue…<br><small>Reconnexion en cours</small></div>');
      setTimeout(connect, 1200);
    };
    ws.onerror = function () { try { ws.close(); } catch (e) { } };
    ws.onmessage = function (ev) {
      var m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'notv') { status('<div class="spinner"></div><div>En attente de l\'écran TV…<br><small>Lance Snam Party sur la TV</small></div>'); return; }
      if (m.t === 'toast') { toast(m.text); vibrate(40); return; }
      if (m.t === 'grid') { if (gridUpdate) gridUpdate(m.cells); return; }
      if (m.s) { status(null); render(m); }
    };
  }

  // ----------------------------------------------------------------- Rendu
  var INGAME = { bomb: 1, buttons: 1, paint: 1, tap: 1, msg: 1, intro: 1, result: 1, final: 1 };

  function render(scr) {
    if (cleanup) { try { cleanup(); } catch (e) { } cleanup = null; }
    gridUpdate = null;
    current = scr;
    document.body.classList.toggle('ingame', !!INGAME[scr.s]);
    app.scrollTop = 0;
    var fn = SCREENS[scr.s] || SCREENS.msg;
    fn(scr);
    if (scr.vibrate) vibrate(scr.vibrate);
  }

  function setMe(me) {
    if (!me) return;
    meEl.innerHTML = '<span class="avatar" style="--c:' + me.color + '">' + me.avatar + '</span><span style="color:' + me.color + '">' + esc(me.name) + '</span>';
  }


  var SCREENS = {
    // ---------------------------------------------------- Inscription
    join: function (s) {
      if (s.full) {
        app.innerHTML = '<div class="center" style="--c:var(--orange)"><div class="big-icon">😢</div><div class="h1 neon">Complet</div><div class="sub">La partie a déjà le nombre maximum de joueurs.</div></div>';
        return;
      }
      var saved = {};
      try { saved = JSON.parse(store('sp_me') || '{}') || {}; } catch (e) { }
      var me = s.me || saved;
      var sel = {
        name: me.name || '',
        avatar: s.avatars.indexOf(me.avatar) >= 0 ? me.avatar : s.avatars[Math.floor(Math.random() * s.avatars.length)],
        color: me.color && (s.colors.indexOf(me.color) >= 0) ? me.color : (s.colors.filter(function (c) { return s.taken.indexOf(c) < 0; })[0] || s.colors[0])
      };
      app.innerHTML =
        '<div class="center" style="justify-content:flex-start;gap:6px">' +
        '<div class="preview" id="pv"></div>' +
        '<div class="label">Ton pseudo</div>' +
        '<input class="text" id="name" maxlength="12" placeholder="Ex : Léa" autocomplete="off" value="' + esc(sel.name) + '">' +
        '<div class="label">Ton avatar</div>' +
        '<div class="grid-pick" id="avs">' + s.avatars.map(function (a) { return '<div class="pick" data-a="' + a + '">' + a + '</div>'; }).join('') + '</div>' +
        '<div class="label">Ta couleur</div>' +
        '<div class="grid-pick" id="cols">' + s.colors.map(function (c) {
          var taken = s.taken.indexOf(c) >= 0 && c !== me.color;
          return '<div class="pick color' + (taken ? ' taken' : '') + '" data-c="' + c + '" style="--c:' + c + '"></div>';
        }).join('') + '</div>' +
        '<div style="height:18px"></div>' +
        '<button class="btn" id="go" style="--c:var(--pink)">C\'est parti !</button>' +
        '</div>';
      function refresh() {
        $$('#avs .pick').forEach(function (el) { el.classList.toggle('sel', el.getAttribute('data-a') === sel.avatar); });
        $$('#cols .pick').forEach(function (el) { el.classList.toggle('sel', el.getAttribute('data-c') === sel.color); });
        $('#pv').innerHTML = '<span class="avatar" style="--c:' + sel.color + '">' + sel.avatar + '</span>';
        $('#go').style.setProperty('--c', sel.color);
      }
      $$('#avs .pick').forEach(function (el) { on(el, 'click', function () { sel.avatar = el.getAttribute('data-a'); refresh(); }); });
      $$('#cols .pick').forEach(function (el) { on(el, 'click', function () { sel.color = el.getAttribute('data-c'); refresh(); }); });
      on($('#go'), 'click', function () {
        var name = $('#name').value.replace(/\s+/g, ' ').trim();
        if (!name) { $('#name').focus(); toast('Choisis un pseudo 🙂'); return; }
        sel.name = name;
        store('sp_me', JSON.stringify(sel));
        setMe(sel);
        send({ t: 'join', name: sel.name, avatar: sel.avatar, color: sel.color });
        app.innerHTML = '<div class="center"><div class="spinner"></div></div>';
      });
      on($('#name'), 'keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('#name').blur(); } });
      refresh();
    },

    // ---------------------------------------------------- Salon
    lobby: function (s) {
      setMe(s.me);
      var html = '<div class="center" style="--c:' + s.me.color + '">' +
        '<div class="preview"><span class="avatar" style="--c:' + s.me.color + ';width:110px;height:110px;font-size:64px">' + s.me.avatar + '</span></div>' +
        '<div class="h1 neon" style="--c:' + s.me.color + '">' + esc(s.me.name) + '</div>';
      if (s.vip) {
        html += '<div class="sub">👑 Tu es le chef ! ' + s.count + ' joueur' + (s.count > 1 ? 's' : '') + ' connecté' + (s.count > 1 ? 's' : '') + '.</div>' +
          '<button class="btn" id="all" style="--c:var(--red)">▶ Partie rapide (5 jeux)</button>' +
          '<button class="btn small" id="long" style="--c:var(--blue);margin-top:12px">⭐ Grande partie (tous les jeux)</button>' +
          '<div class="label" style="align-self:center">ou un seul mini-jeu</div>' +
          '<div class="games">' + s.games.map(function (g) {
            var dis = s.count < g.min;
            return '<button class="btn small" data-g="' + g.id + '" style="--c:' + (g.team ? 'var(--orange)' : 'var(--cyan)') + '"' + (dis ? ' disabled' : '') + '>' + g.icon + ' ' + esc(g.name) + (g.team ? ' 👥' : '') +
              (dis ? '<br><small>' + g.min + ' joueurs min.</small>' : '') + '</button>';
          }).join('') + '</div>';
      } else {
        html += '<div class="sub">Tu es dans la partie ! 🎉<br>On attend que le chef 👑 lance le jeu…</div>';
      }
      html += '<div style="height:10px"></div><button class="btn small" id="edit" style="--c:var(--purple);max-width:240px">✏️ Modifier mon perso</button></div>';
      app.innerHTML = html;
      on($('#all'), 'click', function () { send({ t: 'start' }); });
      on($('#long'), 'click', function () { send({ t: 'start', game: 'all' }); });
      $$('.games [data-g]').forEach(function (b) { on(b, 'click', function () { send({ t: 'start', game: b.getAttribute('data-g') }); }); });
      on($('#edit'), 'click', function () { send({ t: 'edit' }); });
    },

    // ---------------------------------------------------- Écran générique
    msg: function (s) {
      app.innerHTML = '<div class="center" style="--c:' + (s.color || 'var(--pink)') + '">' +
        '<div class="big-icon">' + (s.icon || '📺') + '</div>' +
        '<div class="h1 neon">' + esc(s.title || '') + '</div>' +
        '<div class="sub">' + esc(s.text || '') + '</div></div>';
    },

    intro: function (s) {
      app.innerHTML = '<div class="center" style="--c:' + s.color + '">' +
        '<div class="big-icon">' + s.icon + '</div>' +
        '<div class="h1 neon">' + esc(s.name) + '</div>' +
        '<div class="sub">' + esc(s.text) + '</div>' +
        (s.team ? '<div class="teamtag" style="--c:' + s.team.color + '">Tu es dans l\'<b>' + esc(s.team.name) + '</b>' +
          (s.team.mates.length ? '<br><small>avec ' + s.team.mates.map(esc).join(', ') + '</small>' : '<br><small>tout seul contre tous 💪</small>') + '</div>' : '') +
        (s.vip ? '<div style="height:20px"></div><button class="btn small" id="skip" style="--c:var(--cyan);max-width:220px">⏭ C\'est compris !</button>' : '') +
        '</div>';
      on($('#skip'), 'click', function () { send({ t: 'skip' }); });
    },

    // ---------------------------------------------------- Turbo Tap
    tap: function (s) {
      var endless = s.goal > 1000;
      var col = s.team || null;
      app.innerHTML = (endless ? '<div class="qhead" style="margin-bottom:10px;color:' + (col || '#fff') + '">TIRE ! TIRE ! TIRE !</div>' : '<div class="progress"><i></i></div>') +
        '<div class="tapzone"><div class="tapbtn next" data-side="L" style="--c:' + (col || 'var(--pink)') + '">GAUCHE</div>' +
        '<div class="tapbtn" data-side="R" style="--c:' + (col || 'var(--cyan)') + '">DROITE</div></div>';
      var count = 0, lastSide = null, sentCount = 0;
      var bar = $('.progress i');
      $$('.tapbtn').forEach(function (b) {
        press(b, function () {
          var side = b.getAttribute('data-side');
          b.classList.add('hit');
          setTimeout(function () { b.classList.remove('hit'); }, 60);
          if (side === lastSide) { vibrate(15); return; }
          lastSide = side;
          count = Math.min(s.goal, count + 1);
          if (bar) bar.style.width = (100 * count / s.goal) + '%';
          $$('.tapbtn').forEach(function (x) { x.classList.toggle('next', x !== b); });
        });
      });
      var timer = setInterval(function () {
        if (count !== sentCount) { sentCount = count; send({ t: 'tap', n: count }); }
      }, 70);
      cleanup = function () { clearInterval(timer); };
    },

    // ---------------------------------------------------- Boutons génériques
    // { title, sub, buttons:[{id,label,icon,color}], layout:'grid'|'row'|'one'|'cross', once, k, sel }
    buttons: function (s) {
      var pos = { up: 'b', left: 'd', right: 'f', down: 'h' };
      app.innerHTML = '<div class="center">' +
        (s.title ? '<div class="h1 neon" style="--c:var(--yellow)">' + esc(s.title) + '</div>' : '') +
        (s.sub ? '<div class="sub">' + esc(s.sub) + '</div>' : '') +
        '<div class="cbtns ' + (s.layout || 'grid') + '">' + s.buttons.map(function (b) {
          var area = s.layout === 'cross' && pos[b.id] ? ' style="grid-area:' + pos[b.id] + ';--c:' + (b.color || 'var(--yellow)') + '"' : ' style="--c:' + (b.color || 'var(--yellow)') + '"';
          return '<button class="cbtn' + (s.sel === b.id ? ' sel' : '') + '" data-id="' + esc(b.id) + '"' + area + '>' +
            (b.icon ? '<span class="ic">' + b.icon + '</span>' : '') + '<span>' + esc(b.label) + '</span></button>';
        }).join('') + '</div></div>';
      var locked = false;
      $$('.cbtn').forEach(function (b) {
        press(b, function () {
          if (locked) return;
          vibrate(25);
          send({ t: 'btn', id: b.getAttribute('data-id'), k: s.k });
          $$('.cbtn').forEach(function (x) { x.classList.toggle('sel', x === b); });
          if (s.once) { locked = true; $$('.cbtn').forEach(function (x) { if (x !== b) x.classList.add('dim'); }); }
          else { b.classList.add('pop'); setTimeout(function () { b.classList.remove('pop'); }, 120); }
        });
      });
    },

    // ---------------------------------------------------- Guerre des couleurs
    paint: function (s) {
      var cells = s.cells.split('');
      var html = '<div class="qhead" style="color:' + s.colors[s.mine] + '">' + esc(s.teamName || '') + ' : prends des quartiers !</div>' +
        '<div class="pgrid" style="grid-template-columns:repeat(' + s.cols + ',1fr)">';
      for (var i = 0; i < cells.length; i++) html += '<div class="pcell" data-i="' + i + '"></div>';
      app.innerHTML = html + '</div><div class="pscore"></div>';
      var els = $$('.pcell');
      function paintAll() {
        var a = 0, b = 0;
        els.forEach(function (el, i) {
          var c = cells[i];
          el.style.background = c === '0' ? '' : s.colors[c];
          el.classList.toggle('mine', c === s.mine);
          if (c === 'A') a++; else if (c === 'B') b++;
        });
        $('.pscore').innerHTML = '<span style="color:' + s.colors.A + '">' + a + '</span> — <span style="color:' + s.colors.B + '">' + b + '</span>';
      }
      function hit(el) {
        var i = parseInt(el.getAttribute('data-i'), 10);
        if (cells[i] === s.mine) return;
        cells[i] = s.mine;
        vibrate(10);
        send({ t: 'paint', i: i });
        paintAll();
      }
      els.forEach(function (el) { press(el, function () { hit(el); }); });
      // Glisser le doigt peint plusieurs cases d'affilée
      $('.pgrid').addEventListener('pointermove', function (e) {
        if (e.pointerType === 'mouse' && !e.buttons) return;
        var el = document.elementFromPoint(e.clientX, e.clientY);
        if (el && el.classList.contains('pcell')) hit(el);
      });
      gridUpdate = function (str) { cells = str.split(''); paintAll(); };
      paintAll();
    },

    // ---------------------------------------------------- Bombe
    bomb: function (s) {
      var left = s.need;
      vibrate([200, 80, 200]);
      app.innerHTML = '<div class="center"><div class="h1 neon" style="--c:var(--red)">Tu as la bombe !</div>' +
        '<div class="sub">Tape dessus pour la refiler !</div>' +
        '<button class="bombbtn" id="b"><span class="e">💣</span><span class="n">' + left + '</span></button></div>';
      var btn = $('#b');
      press(btn, function () {
        if (left <= 0) return;
        left--;
        vibrate(20);
        btn.querySelector('.n').textContent = left;
        if (left === 0) {
          send({ t: 'pass', k: s.k });
          btn.querySelector('.e').textContent = '💨';
        }
      });
    },

    // ---------------------------------------------------- Résultats
    result: function (s) {
      var medal = ['🥇', '🥈', '🥉'][s.rank - 1] || '🎮';
      app.innerHTML = '<div class="center" style="--c:var(--yellow)">' +
        '<div class="big-icon">' + medal + '</div>' +
        '<div class="h1 neon">' + (s.rank ? s.rank + (s.rank === 1 ? 'er' : 'e') + ' place' : 'Pas joué') + '</div>' +
        '<div class="sub">' + s.icon + ' ' + esc(s.game) + ' · ' + esc(s.label) + '</div>' +
        '<div class="stat">+<b>' + s.coins + '</b> 💰</div>' +
        '<div class="sub">Total : <b>' + s.total + ' 💰</b>' + (s.totalRank ? ' · ' + s.totalRank + (s.totalRank === 1 ? 'er' : 'e') + ' au classement' : '') + '</div>' +
        (s.last ? '<div class="sub">Dernier jeu terminé : place au podium !</div>' : '<div class="sub">Prochain mini-jeu dans quelques secondes…</div>') +
        (s.vip ? '<div style="height:16px"></div><button class="btn small" id="stop" style="--c:var(--red);max-width:240px">⏹ Arrêter la partie</button>' : '') +
        '</div>';
      on($('#stop'), 'click', function () { if (confirm('Arrêter la partie et revenir au menu ?')) send({ t: 'stop' }); });
    },

    final: function (s) {
      var medal = ['🏆', '🥈', '🥉'][s.rank - 1] || '🎮';
      app.innerHTML = '<div class="center" style="--c:var(--yellow)">' +
        '<div class="big-icon">' + medal + '</div>' +
        '<div class="h1 neon">' + (s.rank === 1 ? 'Victoire !' : s.rank + 'e place') + '</div>' +
        '<div class="stat">Total : <b>' + s.total + ' 💰</b></div>' +
        (s.rank !== 1 && s.winner ? '<div class="sub">Bravo à ' + esc(s.winner) + ' !</div>' : '<div class="sub">Tu es le roi de la soirée 👑</div>') +
        (s.vip ? '<div style="height:16px"></div><button class="btn" id="again" style="--c:var(--pink)">🔁 Rejouer</button>' : '<div class="sub">Le chef 👑 peut relancer une partie.</div>') +
        '</div>';
      on($('#again'), 'click', function () { send({ t: 'again' }); });
    }
  };

  status('<div class="spinner"></div><div>Connexion à la TV…</div>');
  connect();
})();
