/* Snam Party — déroulement : salon d'attente, intro des mini-jeux, résultats, podium. */
(function () {
  var SP = window.SP;
  SP.state = 'lobby';     // lobby | intro | game | results | final
  SP.ctx = null;
  SP.playlist = [];
  SP.round = 0;
  SP.info = { url: location.origin + '/' };
  var GAME_ORDER = ['detonator', 'robot', 'rope', 'platforms', 'lookaway', 'tap', 'bomb', 'split', 'tug', 'paint'];
  var lobbyRemoveTimers = {};
  var flowTimer = null;

  function setFlowTimer(fn, ms) { clearTimeout(flowTimer); flowTimer = setTimeout(fn, ms); }

  // ================================================================ Salon
  function gamesList() {
    return GAME_ORDER.map(function (id) {
      var g = SP.games[id];
      return { id: id, name: g.name, icon: g.icon, min: g.minPlayers || 1, team: !!g.teams };
    });
  }

  function lobbyScreen(p) {
    return { s: 'lobby', vip: p.vip, count: SP.list(true).length, games: gamesList(),
      me: { name: p.name, avatar: p.avatar, color: p.color } };
  }

  function showLobby() {
    SP.state = 'lobby';
    SP.ctx = null;
    document.body.classList.remove('ingame');
    SP.sfx.music(true, 0.5, 'lobby');
    SP.scene3d.setMode('lobby'); SP.scene3d.setAccent('#ff3d5a');
    renderLobby();
    SP.screenAll(lobbyScreen);
  }
  SP.showLobby = showLobby;

  function renderLobby() {
    if (SP.state !== 'lobby') return;
    var players = SP.list();
    var slots = '';
    for (var i = 0; i < SP.MAX_PLAYERS; i++) {
      var p = players[i];
      if (p) {
        slots += '<div class="slot filled' + (p.connected ? '' : ' off') + '" style="--c:' + p.color + '">' +
          SP.avatarHtml(p, 96) + '<div class="slot-name">' + (p.vip ? '👑 ' : '') + SP.esc(p.name) + '</div></div>';
      } else {
        slots += '<div class="slot"><div class="slot-empty">P' + (i + 1) + '</div><div class="slot-name">libre</div></div>';
      }
    }
    var count = players.length;
    var hint = count === 0 ? 'Scanne le QR code avec ton téléphone pour rejoindre !'
      : 'Le joueur 👑 lance la partie depuis son téléphone · ou appuie sur OK';
    SP.view().innerHTML =
      '<div class="lobby">' +
      '  <div class="lobby-left">' +
      '    <div class="logo"><div class="logo-snam title-font neon">SNAM</div>' +
      '    <div class="logo-party title-font">PARTY</div><div class="logo-sub">LA NUIT DU BRAQUAGE</div></div>' +
      '    <div class="join panel" style="--c:var(--cyan)">' +
      '      <div class="qr" id="qr"></div>' +
      '      <div class="join-text"><div class="join-step">1. Connecte-toi au <b>même Wi-Fi</b> que la TV</div>' +
      '      <div class="join-step">2. Scanne le QR code</div><div class="join-step">ou va sur</div>' +
      '      <div class="join-url neon" style="--c:var(--yellow)">' + SP.esc(SP.info.url.replace(/\/$/, '')) + '</div></div>' +
      '    </div>' +
      '  </div>' +
      '  <div class="lobby-right">' +
      '    <div class="lobby-title title-font neon" style="--c:var(--purple)">Joueurs <span>' + count + '/' + SP.MAX_PLAYERS + '</span></div>' +
      '    <div class="slots">' + slots + '</div>' +
      '    <div class="lobby-hint">' + hint + '</div>' +
      '  </div>' +
      (window.SnamApp ? '<div class="version">v' + SP.esc(SnamApp.version()) + ' · ▲ Haut : vérifier les mises à jour</div>' : '') +
      '</div>';
    drawQR(document.getElementById('qr'), SP.info.url);
  }
  SP.renderLobby = renderLobby;

  function drawQR(el, text) {
    if (!el || !window.makeQR) return;
    var q = window.makeQR(text, 'M');
    var n = q.getModuleCount(), quiet = 2, size = 300;
    var cell = Math.floor(size / (n + quiet * 2));
    var px = cell * (n + quiet * 2);
    var c = document.createElement('canvas');
    c.width = px; c.height = px;
    var g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, px, px);
    g.fillStyle = '#1e2a5a';
    for (var r = 0; r < n; r++) for (var col = 0; col < n; col++) {
      if (q.isDark(r, col)) g.fillRect((col + quiet) * cell, (r + quiet) * cell, cell, cell);
    }
    el.innerHTML = '';
    el.appendChild(c);
  }

  // ================================================================ Partie
  function startParty(choice) {
    if (SP.state !== 'lobby') return;
    var connected = SP.list(true).length;
    if (connected < 1) return;
    var list;
    if (choice && SP.games[choice]) list = [choice];
    else if (choice === 'all') list = SP.shuffle(GAME_ORDER);
    else {
      // Partie rapide : 5 jeux au hasard, dont au moins un jeu d'équipe s'il y a assez de joueurs
      var solo = GAME_ORDER.filter(function (id) { return !SP.games[id].teams; });
      var team = GAME_ORDER.filter(function (id) { return SP.games[id].teams; });
      list = connected >= 2 ? SP.shuffle(solo).slice(0, 4).concat([SP.pick(team)]) : SP.shuffle(solo).slice(0, 5);
      list = SP.shuffle(list);
    }
    SP.playlist = list;
    SP.round = 0;
    SP.list().forEach(function (p) { p.coins = 0; });
    SP.renderBar();
    SP.sfx.fanfare();
    nextGame();
  }

  function nextGame() {
    if (SP.round >= SP.playlist.length) return showFinal();
    var id = SP.playlist[SP.round];
    var g = SP.games[id];
    var ids = SP.list(true).map(function (p) { return p.id; });
    if (ids.length < (g.minPlayers || 1)) {
      SP.toast(g.icon + ' <b>' + SP.esc(g.name) + '</b> demande au moins ' + g.minPlayers + ' joueurs : jeu passé !', 'var(--orange)');
      SP.round++;
      return nextGame();
    }
    showIntro(g, ids);
  }

  /** Équipes aléatoires : moitié / moitié, parfois 1 contre 3 à 4 joueurs. */
  function makeTeams(ids) {
    var sh = SP.shuffle(ids), n = sh.length;
    var sizeA = (n === 4 && Math.random() < 0.3) ? 1 : Math.floor(n / 2);
    return [
      { key: 'A', name: 'Gang ROUGE', color: '#ff3d5a', ids: sh.slice(0, sizeA) },
      { key: 'B', name: 'Gang BLEU', color: '#4c8dff', ids: sh.slice(sizeA) }
    ];
  }
  function teamOf(teams, id) {
    if (!teams) return null;
    return teams[0].ids.indexOf(id) >= 0 ? teams[0] : teams[1];
  }

  function showIntro(g, ids) {
    SP.state = 'intro';
    var teams = g.teams ? makeTeams(ids) : null;
    SP.introTeams = teams;
    document.body.classList.add('ingame');
    SP.sfx.music(true, 0.42, 'game');
    SP.scene3d.setMode('intro'); SP.scene3d.setAccent(g.color);
    SP.sfx.whoosh();
    var dur = SP.T(9000);
    SP.view().innerHTML =
      '<div class="intro" style="--c:' + g.color + '">' +
      '  <div class="intro-step">MINI-JEU ' + (SP.round + 1) + ' / ' + SP.playlist.length + '</div>' +
      '  <div class="intro-icon">' + g.icon + '</div>' +
      '  <div class="intro-name title-font neon">' + SP.esc(g.name) + '</div>' +
      '  <div class="intro-rules panel">' + g.rules.map(function (r) { return '<div class="rule">▸ ' + r + '</div>'; }).join('') + '</div>' +
      (teams ? '<div class="teams">' + teams.map(function (t) {
        return '<div class="team panel" style="--c:' + t.color + '"><div class="team-name title-font neon" style="--c:' + t.color + '">' + t.name + '</div>' +
          '<div class="team-players">' + t.ids.map(function (id) { return SP.avatarHtml(SP.players[id], 70); }).join('') + '</div></div>';
      }).join('<div class="vs title-font neon" style="--c:var(--yellow)">VS</div>') + '</div>' : '') +
      '  <div class="intro-bar"><i style="transition-duration:' + dur + 'ms"></i></div>' +
      '</div>';
    var bar = SP.$('.intro-bar i');
    requestAnimationFrame(function () { requestAnimationFrame(function () { bar.style.width = '0%'; }); });
    SP.screenAll(function (p) {
      var t = teamOf(teams, p.id);
      return { s: 'intro', name: g.name, icon: g.icon, color: g.color, text: g.phoneRules, vip: p.vip,
        team: t ? { name: t.name, color: t.color, mates: t.ids.filter(function (x) { return x !== p.id; }).map(function (x) { return SP.players[x].name; }) } : null };
    });
    setFlowTimer(function () { launchGame(g, ids); }, dur);
  }

  function launchGame(g, ids) {
    if (SP.state !== 'intro') return;
    clearTimeout(flowTimer);
    // Garde uniquement les joueurs encore là
    ids = ids.filter(function (id) { return SP.players[id]; });
    SP.state = 'game';
    SP.sfx.music(true, 0.32, 'game');
    SP.scene3d.setMode('game');
    var timers = [];
    var ctx = {
      game: g, ids: ids, alive: true, state: {},
      teams: null,
      teamOf: function (id) { return teamOf(ctx.teams, id); },
      p: function (id) { return SP.players[id]; },
      players: function () { return ids.map(function (id) { return SP.players[id]; }).filter(Boolean); },
      connectedIds: function () { return ids.filter(function (id) { return SP.players[id] && SP.players[id].connected; }); },
      after: function (ms, fn) {
        var h = setTimeout(function () { if (ctx.alive) fn(); }, ms);
        timers.push(h); return h;
      },
      every: function (ms, fn) {
        var h = setInterval(function () { if (ctx.alive) fn(); }, ms);
        timers.push(h); return h;
      },
      cancel: function (h) { clearTimeout(h); clearInterval(h); },
      screen: function (id, d) { if (SP.players[id]) SP.screen(id, d); },
      screenAll: function (d) {
        ids.forEach(function (id) {
          var p = SP.players[id];
          if (p) SP.screen(id, typeof d === 'function' ? d(p) : d);
        });
      },
      send: function (id, d) { SP.send(id, d); },
      stop: function () {
        ctx.alive = false;
        timers.forEach(function (h) { clearTimeout(h); clearInterval(h); });
        if (g.cleanup) try { g.cleanup(ctx); } catch (e) { }
      },
      finish: function (scores, labels) {
        if (!ctx.alive) return;
        ctx.stop();
        showResults(g, scores, labels || {});
      }
    };
    if (g.teams) {
      var teams = SP.introTeams || makeTeams(ids);
      // Retire les absents ; si une équipe est vide, on refait les équipes
      teams.forEach(function (t) { t.ids = t.ids.filter(function (id) { return ids.indexOf(id) >= 0; }); });
      if (!teams[0].ids.length || !teams[1].ids.length) teams = makeTeams(ids);
      ctx.teams = teams;
    }
    SP.ctx = ctx;
    SP.view().innerHTML = '';
    try {
      g.start(ctx);
    } catch (e) {
      console.error(e);
      ctx.finish({}, {});
    }
  }

  function showResults(g, scores, labels) {
    SP.state = 'results';
    SP.ctx = null;
    SP.sfx.music(true, 0.5, 'lobby');
    SP.scene3d.setMode('results');
    // Les joueurs sans score (partis) sont classés derniers.
    var ranked = SP.rank(scores).filter(function (e) { return SP.players[e.id]; });
    ranked.forEach(function (e) {
      e.coins = SP.COINS[e.rank] || 2;
      SP.players[e.id].coins += e.coins;
    });
    var medals = ['🥇', '🥈', '🥉'];
    var rows = ranked.map(function (e, i) {
      var p = SP.players[e.id];
      return '<div class="res-row" style="--c:' + p.color + ';animation-delay:' + (i * 120) + 'ms">' +
        '<div class="res-rank">' + (medals[e.rank] || (e.rank + 1)) + '</div>' +
        SP.avatarHtml(p, 72) + '<div class="res-name">' + SP.esc(p.name) + '</div>' +
        '<div class="res-label">' + SP.esc(labels[e.id] != null ? labels[e.id] : e.score) + '</div>' +
        '<div class="res-coins">+' + e.coins + ' 💰</div></div>';
    }).join('');
    SP.view().innerHTML =
      '<div class="results">' +
      '  <div class="res-title title-font neon" style="--c:' + g.color + '">' + g.icon + ' ' + SP.esc(g.name) + ' — résultats</div>' +
      '  <div class="res-list panel" style="--c:' + g.color + '">' + rows + '</div>' +
      '</div>';
    SP.sfx.fanfare();
    setTimeout(function () { SP.sfx.coin(); SP.renderBar(); }, 900);
    var total = SP.rank(SP.list().reduce(function (o, p) { o[p.id] = p.coins; return o; }, {}));
    SP.list().forEach(function (p) {
      var e = ranked.filter(function (x) { return x.id === p.id; })[0];
      var t = total.filter(function (x) { return x.id === p.id; })[0];
      SP.screen(p.id, {
        s: 'result', game: g.name, icon: g.icon,
        rank: e ? e.rank + 1 : null, coins: e ? e.coins : 0,
        label: e ? String(labels[p.id] != null ? labels[p.id] : e.score) : 'Pas joué',
        total: p.coins, totalRank: t ? t.rank + 1 : null, vip: p.vip,
        last: SP.round + 1 >= SP.playlist.length
      });
    });
    SP.round++;
    setFlowTimer(nextGame, SP.T(9000));
  }

  function showFinal() {
    SP.state = 'final';
    document.body.classList.remove('ingame');
    SP.sfx.music(true, 0.55, 'lobby');
    SP.scene3d.setMode('final'); SP.scene3d.setAccent('#f2c14e');
    var total = SP.rank(SP.list().reduce(function (o, p) { o[p.id] = p.coins; return o; }, {}));
    var podium = [1, 0, 2].map(function (pos) {
      var e = total[pos];
      if (!e) return '<div class="pod pod' + (pos + 1) + ' emptypod"></div>';
      var p = SP.players[e.id];
      return '<div class="pod pod' + (pos + 1) + '" style="--c:' + p.color + '">' +
        '<div class="pod-player">' + (e.rank === 0 ? '<div class="crown">👑</div>' : '') + SP.avatarHtml(p, pos === 0 ? 150 : 110) +
        '<div class="pod-name">' + SP.esc(p.name) + '</div><div class="pod-coins">💰 ' + p.coins + '</div></div>' +
        '<div class="pod-block"><span>' + (e.rank + 1) + '</span></div></div>';
    }).join('');
    var others = total.slice(3).map(function (e) {
      var p = SP.players[e.id];
      return '<div class="other" style="--c:' + p.color + '">' + (e.rank + 1) + '. ' + SP.avatarHtml(p, 44) + ' ' +
        SP.esc(p.name) + ' · 💰 ' + p.coins + '</div>';
    }).join('');
    var winner = total[0] ? SP.players[total[0].id] : null;
    SP.view().innerHTML =
      '<div class="final">' +
      '  <div class="final-title title-font neon flicker" style="--c:var(--yellow)">' +
      (winner ? SP.esc(winner.name) + ' gagne la soirée !' : 'Fin de partie') + '</div>' +
      '  <div class="podium">' + podium + '</div>' +
      '  <div class="others">' + others + '</div>' +
      '  <div class="lobby-hint">Le joueur 👑 peut relancer une partie · ou appuie sur OK</div>' +
      '</div>';
    SP.sfx.fanfare();
    SP.list().forEach(function (p) {
      var t = total.filter(function (x) { return x.id === p.id; })[0];
      SP.screen(p.id, { s: 'final', rank: t ? t.rank + 1 : null, total: p.coins, vip: p.vip, winner: winner ? winner.name : '' });
    });
  }

  function backToLobby() {
    clearTimeout(flowTimer);
    if (SP.ctx) { SP.ctx.stop(); SP.ctx = null; }
    SP.list().forEach(function (p) { p.coins = 0; });
    SP.renderBar();
    showLobby();
  }

  // ================================================================ Événements
  SP.handlers.onMessage = function (id, d) {
    var p = SP.players[id];
    if (d.t === 'join') {
      var isNew = !p;
      p = SP.addPlayer(id, d);
      if (!p) { SP.send(id, { s: 'msg', icon: '😢', title: 'Complet !', text: 'Il y a déjà ' + SP.MAX_PLAYERS + ' joueurs.' }); return; }
      if (isNew) { SP.sfx.join(); if (SP.state !== 'lobby') SP.toast(p.avatar + ' ' + SP.nameHtml(p) + ' rejoint la partie !', p.color); }
      if (SP.state === 'lobby') { renderLobby(); SP.screenAll(lobbyScreen); }
      else SP.screen(id, { s: 'msg', icon: '⏳', title: 'Partie en cours', text: 'Tu joueras dès le prochain mini-jeu !' });
      return;
    }
    if (!p) { SP.send(id, SP.joinScreen()); return; }
    if (d.t === 'start' && p.vip && SP.state === 'lobby') { startParty(d.game); return; }
    if (d.t === 'again' && p.vip && SP.state === 'final') { backToLobby(); return; }
    if (d.t === 'stop' && p.vip && SP.state !== 'lobby') { backToLobby(); return; }
    if (d.t === 'skip' && p.vip && SP.state === 'intro') {
      var g = SP.games[SP.playlist[SP.round]];
      setFlowTimer(function () { launchGame(g, SP.list(true).map(function (x) { return x.id; })); }, 0);
      return;
    }
    if (d.t === 'edit' && SP.state === 'lobby') {
      // Retour au formulaire pour changer de nom/avatar
      SP.send(id, Object.assign(SP.joinScreen(), { me: { name: p.name, avatar: p.avatar, color: p.color } }));
      return;
    }
    if (SP.state === 'game' && SP.ctx && SP.ctx.ids.indexOf(id) >= 0 && SP.ctx.game.onMessage) {
      SP.ctx.game.onMessage(SP.ctx, id, d);
    }
  };

  SP.handlers.onDisconnect = function (p) {
    if (SP.state === 'lobby') {
      renderLobby();
      // Dans le salon, un joueur parti depuis 45 s libère sa place.
      clearTimeout(lobbyRemoveTimers[p.id]);
      lobbyRemoveTimers[p.id] = setTimeout(function () {
        var cur = SP.players[p.id];
        if (cur && !cur.connected && SP.state === 'lobby') {
          SP.removePlayer(p.id);
          renderLobby();
          SP.screenAll(lobbyScreen);
        }
      }, 45000);
    }
    SP.updateVip();
    SP.renderBar();
    if (SP.state === 'game' && SP.ctx && SP.ctx.game.onLeave) SP.ctx.game.onLeave(SP.ctx, p.id);
  };

  SP.handlers.onReconnect = function (p) {
    clearTimeout(lobbyRemoveTimers[p.id]);
    SP.updateVip();
    SP.renderBar();
    if (SP.state === 'lobby') { renderLobby(); SP.screenAll(lobbyScreen); }
    if (SP.state === 'game' && SP.ctx && SP.ctx.game.onBack) SP.ctx.game.onBack(SP.ctx, p.id);
  };

  // Télécommande TV : OK / Entrée
  window.addEventListener('keydown', function (e) {
    var k = e.key || '';
    if ((k === 'ArrowUp' || e.keyCode === 38) && SP.state === 'lobby' && window.SnamApp) { SnamApp.checkUpdate(); return; }
    var ok = k === 'Enter' || k === ' ' || e.keyCode === 13 || e.keyCode === 23 || k === 'MediaPlayPause';
    if (!ok) return;
    if (SP.state === 'lobby') startParty();
    else if (SP.state === 'final') backToLobby();
    else if (SP.state === 'intro') {
      var g = SP.games[SP.playlist[SP.round]];
      setFlowTimer(function () { launchGame(g, SP.list(true).map(function (x) { return x.id; })); }, 0);
    }
  });

  // Mise à l'échelle 1920×1080 → taille réelle de l'écran.
  // Recalculée régulièrement : sur certaines TV, la taille de la WebView n'est connue qu'après le chargement.
  var lastFit = '';
  function fit() {
    var de = document.documentElement;
    var w = de.clientWidth || window.innerWidth;
    var h = de.clientHeight || window.innerHeight;
    if (!w || !h) return;
    var key = w + 'x' + h;
    if (key === lastFit) return;
    lastFit = key;
    var s = Math.min(w / 1920, h / 1080);
    var st = document.getElementById('stage');
    st.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
    window.scrollTo(0, 0);
  }
  window.addEventListener('resize', fit);
  window.addEventListener('load', fit);
  setInterval(fit, 1000);
  fit();

  // ================================================================ Démarrage
  function loadInfo() {
    return fetch('/api/info', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (info) {
      if (info && info.url) SP.info = info;
    }).catch(function () { });
  }
  Promise.all([loadInfo()]).then(function () {
    SP.renderBar();
    showLobby();
    SP.connect();
  });
  // L'adresse IP peut changer (Wi-Fi reconnecté) : on la revérifie régulièrement dans le salon.
  setInterval(function () {
    if (SP.state !== 'lobby') return;
    var before = SP.info.url;
    loadInfo().then(function () { if (SP.info.url !== before) renderLobby(); });
  }, 15000);
})();
