/* Snam Party — manette téléphone. Affiche les écrans envoyés par la TV et lui renvoie les actions. */
(function () {
  var app = document.getElementById('app');
  var statusEl = document.getElementById('status');
  var meEl = document.getElementById('me');
  var ws = null, current = null, cleanup = null;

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
      if (m.s) { status(null); render(m); }
    };
  }

  // ----------------------------------------------------------------- Rendu
  var INGAME = { quiz: 1, draw: 1, guess: 1, tap: 1, reflex: 1, bomb: 1, msg: 1, intro: 1, result: 1, final: 1 };

  function render(scr) {
    if (cleanup) { try { cleanup(); } catch (e) { } cleanup = null; }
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

  var SHAPES = ['▲', '◆', '●', '■'];
  var QCOLORS = ['#ff2a6d', '#05d9e8', '#ffe45e', '#01ffc3'];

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
        '<div class="label">Ta couleur néon</div>' +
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
          '<button class="btn" id="all" style="--c:var(--pink)">▶ Lancer la partie</button>' +
          '<div class="label" style="align-self:center">ou un seul mini-jeu</div>' +
          '<div class="games">' + s.games.map(function (g) {
            var dis = s.count < g.min;
            return '<button class="btn small" data-g="' + g.id + '" style="--c:var(--cyan)"' + (dis ? ' disabled' : '') + '>' + g.icon + ' ' + esc(g.name) +
              (dis ? '<br><small>' + g.min + ' joueurs min.</small>' : '') + '</button>';
          }).join('') + '</div>';
      } else {
        html += '<div class="sub">Tu es dans la partie ! 🎉<br>On attend que le chef 👑 lance le jeu…</div>';
      }
      html += '<div style="height:10px"></div><button class="btn small" id="edit" style="--c:var(--purple);max-width:240px">✏️ Modifier mon perso</button></div>';
      app.innerHTML = html;
      on($('#all'), 'click', function () { send({ t: 'start' }); });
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
        (s.vip ? '<div style="height:20px"></div><button class="btn small" id="skip" style="--c:var(--cyan);max-width:220px">⏭ C\'est compris !</button>' : '') +
        '</div>';
      on($('#skip'), 'click', function () { send({ t: 'skip' }); });
    },

    // ---------------------------------------------------- Quiz
    quiz: function (s) {
      app.innerHTML = '<div class="qhead">Question ' + s.n + ' / ' + s.total + '</div>' +
        '<div class="qtext">' + esc(s.text) + '</div>' +
        '<div class="answers">' + s.a.map(function (a, k) {
          return '<button class="ans" data-k="' + k + '" style="--c:' + QCOLORS[k] + '"><span class="shape">' + SHAPES[k] + '</span><span>' + esc(a) + '</span></button>';
        }).join('') + '</div>';
      var sent = false;
      $$('.ans').forEach(function (b) {
        press(b, function () {
          if (sent) return;
          sent = true;
          vibrate(30);
          send({ t: 'ans', q: s.q, c: parseInt(b.getAttribute('data-k'), 10) });
          $$('.ans').forEach(function (x) { if (x !== b) x.style.opacity = '.25'; });
        });
      });
    },

    // ---------------------------------------------------- Dessin (dessinateur)
    draw: function (s) {
      var COLORS = ['#ffffff', '#ff2a6d', '#05d9e8', '#ffe45e', '#01ffc3', '#b967ff', '#ff9e3d'];
      var ERASER = '#0a0220';
      app.innerHTML =
        '<div class="word">Dessine :<b>' + esc(s.word) + '</b></div>' +
        '<div class="pad"><canvas></canvas></div>' +
        '<div class="tools">' + COLORS.map(function (c, i) {
          return '<div class="color pick' + (i === 0 ? ' sel' : '') + '" data-c="' + c + '" style="--c:' + c + '"></div>';
        }).join('') +
        '<button class="tool sel" data-w="8">Fin</button><button class="tool" data-w="22">Épais</button>' +
        '<button class="tool" data-e="1">🧽</button><button class="tool" id="clear">🗑️ Tout effacer</button>' +
        (s.canSkip ? '<button class="tool" id="skipw">🔄 Autre mot</button>' : '') + '</div>';
      var canvas = $('.pad canvas');
      var rect = canvas.getBoundingClientRect();
      var dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      var g = canvas.getContext('2d');
      g.lineCap = 'round'; g.lineJoin = 'round';
      var color = COLORS[0], width = 8, eraser = false;
      var drawing = false, last = null, buf = [];

      $$('.tools .color').forEach(function (el) {
        on(el, 'click', function () {
          color = el.getAttribute('data-c'); eraser = false;
          $$('.tools .color').forEach(function (x) { x.classList.toggle('sel', x === el); });
          $$('.tools [data-e]').forEach(function (x) { x.classList.remove('sel'); });
        });
      });
      $$('.tools [data-w]').forEach(function (el) {
        on(el, 'click', function () {
          width = parseInt(el.getAttribute('data-w'), 10);
          $$('.tools [data-w]').forEach(function (x) { x.classList.toggle('sel', x === el); });
        });
      });
      $$('.tools [data-e]').forEach(function (el) {
        on(el, 'click', function () { eraser = !eraser; el.classList.toggle('sel', eraser); });
      });
      on($('#clear'), 'click', function () { g.clearRect(0, 0, canvas.width, canvas.height); send({ t: 'd', k: 'c' }); });
      on($('#skipw'), 'click', function () { send({ t: 'skip' }); });

      function pt(e) {
        var r = canvas.getBoundingClientRect();
        var x = Math.max(0, Math.min(1000, Math.round((e.clientX - r.left) / r.width * 1000)));
        var y = Math.max(0, Math.min(1000, Math.round((e.clientY - r.top) / r.height * 1000)));
        return [x, y];
      }
      function localDraw(p) {
        var x = p[0] / 1000 * canvas.width, y = p[1] / 1000 * canvas.height;
        var c = eraser ? ERASER : color;
        var w = (eraser ? Math.max(width, 30) : width) / 1000 * canvas.width;
        g.strokeStyle = c; g.fillStyle = c; g.lineWidth = w;
        if (eraser) { g.globalCompositeOperation = 'destination-out'; } else { g.globalCompositeOperation = 'source-over'; }
        if (!last) { g.beginPath(); g.arc(x, y, w / 2, 0, Math.PI * 2); g.fill(); }
        else { g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(x, y); g.stroke(); }
        last = [x, y];
      }
      function flush(kind) {
        if (!buf.length && kind !== 'e') return;
        send({ t: 'd', k: kind || 'm', p: buf });
        buf = [];
      }
      var timer = setInterval(function () { if (drawing) flush('m'); }, 45);

      canvas.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        try { canvas.setPointerCapture(e.pointerId); } catch (x) { }
        drawing = true; last = null;
        var p = pt(e);
        localDraw(p);
        send({ t: 'd', k: 's', c: eraser ? ERASER : color, w: eraser ? Math.max(width, 30) : width, p: p });
      });
      canvas.addEventListener('pointermove', function (e) {
        if (!drawing) return;
        e.preventDefault();
        var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        if (!evs.length) evs = [e];
        evs.forEach(function (ce) { var p = pt(ce); localDraw(p); buf.push(p[0], p[1]); });
      });
      function up() { if (!drawing) return; drawing = false; last = null; flush('e'); }
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
      cleanup = function () { clearInterval(timer); };
    },

    // ---------------------------------------------------- Dessin (devineurs)
    guess: function (s) {
      app.innerHTML = '<div class="center" style="--c:' + s.color + ';justify-content:flex-start;padding-top:20px">' +
        '<div class="big-icon" style="font-size:64px">' + s.avatar + '</div>' +
        '<div class="sub"><b style="color:' + s.color + '">' + esc(s.drawer) + '</b> dessine sur la TV…<br>Qu\'est-ce que c\'est ?</div>' +
        '<form class="guessbox" id="gf"><input class="text" id="gi" maxlength="40" placeholder="Ta proposition" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">' +
        '<button class="btn" style="--c:var(--cyan)">OK</button></form>' +
        '<div class="myguesses" id="mg"></div></div>';
      var input = $('#gi');
      on($('#gf'), 'submit', function (e) {
        e.preventDefault();
        var v = input.value.trim();
        if (!v) return;
        send({ t: 'g', text: v });
        var mg = $('#mg');
        mg.insertAdjacentHTML('afterbegin', '<div>' + esc(v) + '</div>');
        while (mg.children.length > 6) mg.removeChild(mg.lastChild);
        input.value = '';
        input.focus();
      });
      setTimeout(function () { try { input.focus(); } catch (e) { } }, 150);
    },

    // ---------------------------------------------------- Turbo Tap
    tap: function (s) {
      app.innerHTML = '<div class="progress"><i></i></div>' +
        '<div class="tapzone"><div class="tapbtn next" data-side="L" style="--c:var(--pink)">GAUCHE</div>' +
        '<div class="tapbtn" data-side="R" style="--c:var(--cyan)">DROITE</div></div>';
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
          bar.style.width = (100 * count / s.goal) + '%';
          $$('.tapbtn').forEach(function (x) { x.classList.toggle('next', x !== b); });
        });
      });
      var timer = setInterval(function () {
        if (count !== sentCount) { sentCount = count; send({ t: 'tap', n: count }); }
      }, 70);
      cleanup = function () { clearInterval(timer); };
    },

    // ---------------------------------------------------- Réflexes
    reflex: function (s) {
      app.innerHTML = '<div class="center"><div class="qhead">Manche ' + s.r + ' / ' + s.total + '</div>' +
        '<div class="sub">Regarde la TV 👀<br>Touche quand le cercle devient <b style="color:var(--green)">VERT</b> !</div>' +
        '<button class="reflexbtn" id="hit">TAPE !</button></div>';
      var done = false;
      press($('#hit'), function () {
        if (done) return;
        done = true;
        send({ t: 'hit', r: s.r });
        vibrate(25);
      });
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
        '<div class="stat">+<b>' + s.coins + '</b> 🪙</div>' +
        '<div class="sub">Total : <b>' + s.total + ' 🪙</b>' + (s.totalRank ? ' · ' + s.totalRank + (s.totalRank === 1 ? 'er' : 'e') + ' au classement' : '') + '</div>' +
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
        '<div class="stat">Total : <b>' + s.total + ' 🪙</b></div>' +
        (s.rank !== 1 && s.winner ? '<div class="sub">Bravo à ' + esc(s.winner) + ' !</div>' : '<div class="sub">Tu es le roi de la soirée 👑</div>') +
        (s.vip ? '<div style="height:16px"></div><button class="btn" id="again" style="--c:var(--pink)">🔁 Rejouer</button>' : '<div class="sub">Le chef 👑 peut relancer une partie.</div>') +
        '</div>';
      on($('#again'), 'click', function () { send({ t: 'again' }); });
    }
  };

  status('<div class="spinner"></div><div>Connexion à la TV…</div>');
  connect();
})();
