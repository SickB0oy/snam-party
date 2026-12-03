/* Snam Party — cœur de l'écran TV : connexion, joueurs, écrans des téléphones, outils communs. */
(function () {
  var SP = window.SP = window.SP || {};

  SP.fast = /[?&]fast/.test(location.search);           // ?fast : timers accélérés (tests)
  SP.T = function (ms) { return SP.fast ? Math.round(ms * 0.25) : ms; };

  SP.COLORS = ['#ff2a6d', '#05d9e8', '#ffe45e', '#01ffc3', '#b967ff', '#ff9e3d', '#4d7cff', '#b6ff3b'];
  SP.AVATARS = ['👾', '🤖', '👽', '🦊', '🐱', '🐸', '🦄', '💀', '🐙', '🦖', '🐼', '👻', '🐯', '🦉', '🍕', '🌵'];
  SP.MAX_PLAYERS = 8;
  SP.COINS = [10, 6, 4, 2, 2, 2, 2, 2];

  SP.players = {};   // id -> {id, name, avatar, color, coins, connected, joinedAt, vip}
  SP.order = [];     // ordre d'arrivée
  SP.lastScreen = {};
  SP.games = SP.games || {};
  SP.data = { questions: [], words: [] };

  // ------------------------------------------------------------ Outils
  SP.$ = function (sel, root) { return (root || document).querySelector(sel); };
  SP.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  SP.shuffle = function (a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };
  SP.rand = function (min, max) { return min + Math.random() * (max - min); };
  SP.pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  SP.view = function () { return document.getElementById('view'); };
  /** Ajoute le CSS propre à un mini-jeu. */
  SP.style = function (css) {
    var s = document.createElement('style');
    s.textContent = css;
    document.head.appendChild(s);
  };
  /** Petit compte à rebours affiché (élément .timer) qui appelle onEnd à 0. */
  SP.timerHtml = function () { return '<div class="timer" style="--c:var(--cyan)"><span></span></div>'; };
  SP.normalize = function (s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9]+/g, ' ').trim();
  };
  SP.avatarHtml = function (p, size) {
    size = size || 80;
    return '<span class="avatar" style="--c:' + p.color + ';width:' + size + 'px;height:' + size + 'px;font-size:' +
      Math.round(size * 0.58) + 'px">' + p.avatar + '</span>';
  };
  SP.nameHtml = function (p) {
    return '<span class="pname" style="color:' + p.color + '">' + SP.esc(p.name) + '</span>';
  };

  /** Joueurs inscrits (et connectés si onlyConnected). */
  SP.list = function (onlyConnected) {
    return SP.order.map(function (id) { return SP.players[id]; }).filter(function (p) {
      return p && (!onlyConnected || p.connected);
    });
  };

  // ------------------------------------------------------------ Connexion
  var ws = null;
  SP.connected = false;
  SP.handlers = {}; // onJoin, onMessage, onConnect, onDisconnect

  function connect() {
    ws = new WebSocket('ws://' + location.host + '/ws?role=tv');
    ws.onopen = function () { SP.connected = true; if (SP.handlers.onOpen) SP.handlers.onOpen(); };
    ws.onclose = function () { SP.connected = false; setTimeout(connect, 1000); };
    ws.onerror = function () { try { ws.close(); } catch (e) { } };
    ws.onmessage = function (ev) {
      var m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'connect') onConnect(m.id);
      else if (m.t === 'disconnect') onDisconnect(m.id);
      else if (m.t === 'msg' && m.data && typeof m.data === 'object') {
        try { SP.handlers.onMessage(m.from, m.data); } catch (e) { console.error(e); }
      }
    };
  }
  SP.connect = connect;

  SP.send = function (id, data) {
    if (ws && ws.readyState === 1) ws.send(id + '|' + JSON.stringify(data));
  };
  /** Affiche un écran sur le téléphone d'un joueur (mémorisé pour les reconnexions). */
  SP.screen = function (id, data) {
    SP.lastScreen[id] = data;
    SP.send(id, data);
  };
  /** Écran pour tous les joueurs inscrits. data peut être une fonction (p) => écran. */
  SP.screenAll = function (data) {
    SP.list().forEach(function (p) {
      SP.screen(p.id, typeof data === 'function' ? data(p) : data);
    });
  };

  function onConnect(id) {
    var p = SP.players[id];
    if (p) {
      p.connected = true;
      SP.renderBar();
      if (SP.lastScreen[id]) SP.send(id, SP.lastScreen[id]);
      if (SP.handlers.onReconnect) SP.handlers.onReconnect(p);
    } else {
      SP.send(id, joinScreen());
    }
  }
  function onDisconnect(id) {
    var p = SP.players[id];
    if (!p) return;
    p.connected = false;
    SP.renderBar();
    if (SP.handlers.onDisconnect) SP.handlers.onDisconnect(p);
  }

  function joinScreen() {
    var taken = SP.list().map(function (p) { return p.color; });
    var full = SP.list().length >= SP.MAX_PLAYERS;
    return { s: 'join', avatars: SP.AVATARS, colors: SP.COLORS, taken: taken, full: full };
  }
  SP.joinScreen = joinScreen;

  /** Ajoute (ou met à jour) un joueur. Retourne le joueur ou null si complet. */
  SP.addPlayer = function (id, d) {
    var name = String(d.name || '').replace(/\s+/g, ' ').trim().slice(0, 12) || 'Joueur';
    var avatar = SP.AVATARS.indexOf(d.avatar) >= 0 ? d.avatar : SP.pick(SP.AVATARS);
    var color = SP.COLORS.indexOf(d.color) >= 0 ? d.color : SP.COLORS[SP.order.length % SP.COLORS.length];
    var p = SP.players[id];
    if (!p) {
      if (SP.list().length >= SP.MAX_PLAYERS) return null;
      p = SP.players[id] = { id: id, coins: 0, joinedAt: Date.now() };
      SP.order.push(id);
    }
    p.name = name; p.avatar = avatar; p.color = color; p.connected = true;
    SP.updateVip();
    SP.renderBar();
    return p;
  };
  SP.removePlayer = function (id) {
    delete SP.players[id];
    delete SP.lastScreen[id];
    SP.order = SP.order.filter(function (x) { return x !== id; });
    SP.updateVip();
    SP.renderBar();
  };
  /** Le chef 👑 est le premier joueur connecté arrivé. */
  SP.updateVip = function () {
    var vip = null;
    SP.list().forEach(function (p) { if (!vip && p.connected) vip = p; });
    if (!vip) vip = SP.list()[0] || null;
    SP.list().forEach(function (p) { p.vip = (p === vip); });
    SP.vipId = vip ? vip.id : null;
  };

  // ------------------------------------------------------------ Barre des joueurs
  SP.renderBar = function (highlight) {
    var bar = document.getElementById('bar');
    if (!bar) return;
    var html = SP.list().map(function (p) {
      return '<div class="chip' + (p.connected ? '' : ' off') + '" style="--c:' + p.color + '">' +
        SP.avatarHtml(p, 64) +
        '<div class="chip-info"><div class="chip-name">' + (p.vip ? '👑 ' : '') + SP.esc(p.name) + '</div>' +
        '<div class="chip-coins">🪙 ' + p.coins + '</div></div></div>';
    }).join('');
    bar.innerHTML = html;
    bar.classList.toggle('empty', SP.list().length === 0);
  };

  // ------------------------------------------------------------ Overlays
  /** Grand texte au centre (3, 2, 1, GO…). */
  SP.flash = function (text, color, ms) {
    var o = document.getElementById('overlay');
    var el = document.createElement('div');
    el.className = 'flash title-font neon';
    el.style.setProperty('--c', color || 'var(--pink)');
    el.textContent = text;
    o.appendChild(el);
    setTimeout(function () { el.remove(); }, ms || 900);
  };
  /** Petit message flottant en haut. */
  SP.toast = function (html, color) {
    var f = document.getElementById('feedback');
    var el = document.createElement('div');
    el.className = 'toast';
    el.style.setProperty('--c', color || 'var(--cyan)');
    el.innerHTML = html;
    f.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, 2600);
    setTimeout(function () { el.remove(); }, 3200);
  };

  /** Compte à rebours 3-2-1-GO! sur la TV (et les téléphones si phoneScreen). */
  SP.countdown = function (ctx, done) {
    var n = 3;
    function stepFn() {
      if (n > 0) {
        SP.flash(String(n), ['', 'var(--green)', 'var(--yellow)', 'var(--pink)'][n], SP.T(900));
        SP.sfx.count();
        n--;
        ctx.after(SP.T(900), stepFn);
      } else {
        SP.flash('GO !', 'var(--cyan)', SP.T(900));
        SP.sfx.go();
        done();
      }
    }
    stepFn();
  };

  // ------------------------------------------------------------ Données
  SP.loadData = function () {
    function get(url) {
      return fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); }).catch(function () { return []; });
    }
    return Promise.all([get('../shared/questions.json'), get('../shared/words.json')]).then(function (res) {
      SP.data.questions = res[0] || [];
      SP.data.words = res[1] || [];
    });
  };

  /** Rangs avec égalités : scores {id: n} (plus grand = mieux) → [{id, score, rank}] */
  SP.rank = function (scores) {
    var arr = Object.keys(scores).map(function (id) { return { id: id, score: scores[id] }; });
    arr.sort(function (a, b) { return b.score - a.score; });
    arr.forEach(function (e) {
      e.rank = arr.filter(function (o) { return o.score > e.score; }).length;
    });
    return arr;
  };
})();
