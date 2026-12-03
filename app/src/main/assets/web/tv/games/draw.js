/* Mini-jeu : DESSINE-MOI (Pictionary) — un joueur dessine sur son téléphone, les autres devinent. */
(function () {
  var SP = window.SP;
  var MAX_TURNS = 6;
  var CW = 1120, CH = 840; // canvas TV (4:3)

  SP.style(
    '.draw{position:absolute;inset:0}' +
    '.draw .board{position:absolute;left:60px;top:150px;width:' + CW + 'px;height:' + CH + 'px;border-radius:20px;overflow:hidden;' +
    'background:#0a0220;border:4px solid var(--c);box-shadow:0 0 20px var(--c),inset 0 0 30px rgba(5,217,232,.15)}' +
    '.draw canvas{display:block}' +
    '.draw .side{position:absolute;left:1220px;right:60px;top:150px;bottom:10px;display:flex;flex-direction:column;gap:20px}' +
    '.draw .drawer{display:flex;align-items:center;gap:18px;font-size:36px;font-weight:800;padding:16px 20px}' +
    '.draw .hint{font-size:56px;font-weight:900;letter-spacing:.18em;text-align:center;padding:18px 10px;word-break:break-all}' +
    '.draw .feed{flex:1;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;gap:8px;padding:16px 20px;font-size:28px}' +
    '.draw .feed .line{animation:toastin .25s ease-out}' +
    '.draw .feed .ok{color:var(--green);font-weight:800}' +
    '.draw .reveal{position:absolute;left:60px;top:150px;width:' + CW + 'px;height:' + CH + 'px;display:flex;flex-direction:column;align-items:center;justify-content:center;' +
    'background:rgba(7,1,26,.82);border-radius:20px;font-size:40px;gap:10px}' +
    '.draw .reveal b{font-size:110px}'
  );

  var game = SP.games.draw = {
    id: 'draw', name: 'Dessine-moi', icon: '🎨', color: '#05d9e8', minPlayers: 2,
    rules: ['Chacun son tour, un joueur dessine un mot secret sur son téléphone', 'Les autres tapent leurs propositions sur leur téléphone',
      'Trouver vite rapporte plus — le dessinateur marque aussi à chaque bonne réponse'],
    phoneRules: 'Quand c\'est ton tour, dessine le mot secret. Sinon, regarde la TV et devine !',

    start: function (ctx) {
      var st = ctx.state;
      st.scores = {};
      ctx.ids.forEach(function (id) { st.scores[id] = 0; });
      st.drawers = SP.shuffle(ctx.ids).slice(0, MAX_TURNS);
      st.turn = -1;
      st.used = {};
      nextTurn(ctx);
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (st.phase !== 'draw') return;
      if (id === st.drawer) {
        if (d.t === 'd') drawMsg(st, d);
        else if (d.t === 'skip' && st.canSkip) {
          st.canSkip = false;
          newWord(ctx);
          clearBoard(st);
          ctx.screen(st.drawer, { s: 'draw', word: st.word, canSkip: false, turn: st.turn });
          addFeed(st, '🔄 Nouveau mot !', 'ok');
        }
        return;
      }
      if (d.t === 'g') guess(ctx, id, String(d.text || '').slice(0, 40));
    },

    onLeave: function (ctx, id) {
      var st = ctx.state;
      if (st.phase !== 'draw') return;
      if (id === st.drawer) {
        addFeed(st, '📴 Le dessinateur est parti…', 'ok');
        endTurn(ctx);
      } else checkAllFound(ctx);
    }
  };

  function pickWord(st) {
    var words = SP.data.words.length ? SP.data.words : ['chat', 'maison', 'soleil', 'voiture', 'pizza'];
    var free = words.filter(function (w) { return !st.used[w]; });
    if (!free.length) { st.used = {}; free = words; }
    var w = SP.pick(free);
    st.used[w] = true;
    return w;
  }

  function newWord(ctx) {
    var st = ctx.state;
    st.word = pickWord(st);
    st.norm = SP.normalize(st.word);
    st.revealed = {};
    updateHint(st);
  }

  function nextTurn(ctx) {
    var st = ctx.state;
    st.turn++;
    if (st.turn >= st.drawers.length) {
      var labels = {};
      ctx.ids.forEach(function (id) { labels[id] = st.scores[id] + ' pts'; });
      return ctx.finish(st.scores, labels);
    }
    var drawer = st.drawers[st.turn];
    var dp = SP.players[drawer];
    if (!dp || !dp.connected) return nextTurn(ctx);
    st.drawer = drawer;
    st.found = {};
    st.phase = 'draw';
    st.canSkip = true;
    st.dur = SP.T(80000);
    st.t0 = Date.now();
    st.pen = null;

    SP.view().innerHTML =
      '<div class="draw" style="--c:' + game.color + '">' +
      '<div class="g-head"><div class="tag">Dessin ' + (st.turn + 1) + ' / ' + st.drawers.length + '</div>' + SP.timerHtml() + '</div>' +
      '<div class="board"><canvas width="' + CW + '" height="' + CH + '"></canvas></div>' +
      '<div class="side">' +
      '  <div class="drawer panel" style="--c:' + dp.color + '">' + SP.avatarHtml(dp, 70) + '<div>✏️ ' + SP.nameHtml(dp) + '<br><small style="font-size:26px;opacity:.8">dessine…</small></div></div>' +
      '  <div class="hint panel neon" style="--c:var(--yellow)"></div>' +
      '  <div class="feed panel" style="--c:var(--purple)"></div>' +
      '</div></div>';
    st.cv = SP.$('.draw canvas').getContext('2d');
    st.cv.lineCap = 'round'; st.cv.lineJoin = 'round';
    st.hintEl = SP.$('.draw .hint');
    st.feedEl = SP.$('.draw .feed');
    newWord(ctx);

    var left = Math.round(st.dur / 1000);
    var tEl = SP.$('.timer span');
    tEl.textContent = left;
    st.ticker = ctx.every(SP.T(1000), function () {
      left--;
      tEl.textContent = Math.max(0, left);
      var frac = 1 - left / (st.dur / 1000);
      if (frac > 0.12) st.canSkip = false;
      // Indices : une lettre révélée à 45 % et à 70 % du temps
      if ((frac >= 0.45 && countRevealed(st) < 1) || (frac >= 0.7 && countRevealed(st) < 2)) revealLetter(st);
      if (left <= 10) { SP.$('.timer').classList.add('hurry'); SP.sfx.tick(left <= 3); }
      if (left <= 0) endTurn(ctx);
    });

    SP.sfx.whoosh();
    ctx.screenAll(function (p) {
      if (p.id === drawer) return { s: 'draw', word: st.word, canSkip: true, turn: st.turn };
      return { s: 'guess', drawer: dp.name, avatar: dp.avatar, color: dp.color, turn: st.turn };
    });
  }

  function countRevealed(st) { return Object.keys(st.revealed).length; }
  function revealLetter(st) {
    var idx = [];
    for (var i = 0; i < st.word.length; i++) if (/[a-zA-ZÀ-ÿœ]/.test(st.word[i]) && !st.revealed[i]) idx.push(i);
    if (idx.length <= 1) return;
    st.revealed[SP.pick(idx)] = true;
    updateHint(st);
    SP.sfx.select();
  }
  function updateHint(st) {
    var out = '';
    for (var i = 0; i < st.word.length; i++) {
      var ch = st.word[i];
      if (ch === ' ') out += '&nbsp;&nbsp;';
      else if (ch === '-' || ch === "'") out += ch;
      else out += st.revealed[i] ? SP.esc(ch.toUpperCase()) : '_';
      out += ' ';
    }
    if (st.hintEl) st.hintEl.innerHTML = out;
  }

  function clearBoard(st) {
    if (st.cv) st.cv.clearRect(0, 0, CW, CH);
    st.pen = null;
  }

  // Traits : coordonnées 0..1000 dans l'espace 4:3
  function drawMsg(st, d) {
    var cv = st.cv;
    if (!cv) return;
    if (d.k === 'c') { clearBoard(st); return; }
    var pts = Array.isArray(d.p) ? d.p : [];
    if (d.k === 's') {
      var color = /^#[0-9a-fA-F]{6}$/.test(d.c) ? d.c : '#ffffff';
      var w = Math.max(2, Math.min(80, Number(d.w) || 8));
      st.pen = { color: color, w: w * CW / 1000, last: null };
    }
    var pen = st.pen;
    if (!pen) return;
    cv.strokeStyle = pen.color;
    cv.fillStyle = pen.color;
    cv.lineWidth = pen.w;
    cv.shadowColor = pen.color;
    cv.shadowBlur = pen.color === '#0a0220' ? 0 : 8;
    for (var i = 0; i + 1 < pts.length; i += 2) {
      var x = pts[i] * CW / 1000, y = pts[i + 1] * CH / 1000;
      if (!pen.last) {
        cv.beginPath(); cv.arc(x, y, pen.w / 2, 0, Math.PI * 2); cv.fill();
      } else {
        cv.beginPath(); cv.moveTo(pen.last[0], pen.last[1]); cv.lineTo(x, y); cv.stroke();
      }
      pen.last = [x, y];
    }
    if (d.k === 'e') st.pen = null;
  }

  function addFeed(st, html, cls) {
    if (!st.feedEl) return;
    var div = document.createElement('div');
    div.className = 'line ' + (cls || '');
    div.innerHTML = html;
    st.feedEl.appendChild(div);
    while (st.feedEl.children.length > 14) st.feedEl.removeChild(st.feedEl.firstChild);
  }

  function lev(a, b) {
    var m = [];
    for (var i = 0; i <= a.length; i++) { m[i] = [i]; }
    for (var j = 0; j <= b.length; j++) m[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return m[a.length][b.length];
  }
  function stripArticle(s) { return s.replace(/^(le|la|les|l|un|une|des|du|de)\s+/, ''); }
  function singular(s) { return s.replace(/(s|x)$/, ''); }

  function guess(ctx, id, text) {
    var st = ctx.state;
    if (st.found[id]) return;
    var p = SP.players[id];
    var g = stripArticle(SP.normalize(text));
    if (!g) return;
    var target = st.norm;
    var ok = g === target || singular(g) === singular(target) || g.replace(/ /g, '') === target.replace(/ /g, '');
    if (ok) {
      var elapsed = Date.now() - st.t0;
      var pts = Math.max(100, Math.round((350 * (1 - elapsed / st.dur)) / 10) * 10);
      st.found[id] = true;
      st.scores[id] += pts;
      st.scores[st.drawer] += 80;
      addFeed(st, '🎉 ' + SP.nameHtml(p) + ' a trouvé !', 'ok');
      SP.sfx.good();
      ctx.screen(id, { s: 'msg', icon: '🎉', title: 'Trouvé ! +' + pts, text: 'Le mot était « ' + st.word + ' »', color: '#01ffc3', vibrate: 80 });
      ctx.send(st.drawer, { t: 'toast', text: p.name + ' a trouvé ! +80' });
      checkAllFound(ctx);
    } else {
      addFeed(st, SP.nameHtml(p) + ' : ' + SP.esc(text));
      if (g.length >= 4 && lev(g, target) <= 1) ctx.send(id, { t: 'toast', text: 'Presque ! 🔥' });
    }
  }

  function checkAllFound(ctx) {
    var st = ctx.state;
    var guessers = ctx.connectedIds().filter(function (x) { return x !== st.drawer; });
    if (guessers.length && guessers.every(function (x) { return st.found[x]; })) {
      ctx.after(600, function () { endTurn(ctx); });
    }
  }

  function endTurn(ctx) {
    var st = ctx.state;
    if (st.phase !== 'draw') return;
    st.phase = 'reveal';
    ctx.cancel(st.ticker);
    var nb = Object.keys(st.found).length;
    var board = SP.$('.draw');
    if (board) board.insertAdjacentHTML('beforeend',
      '<div class="reveal"><div>Le mot était</div><b class="neon title-font" style="--c:var(--yellow)">' + SP.esc(st.word) + '</b>' +
      '<div>' + (nb ? nb + ' joueur' + (nb > 1 ? 's ont' : ' a') + ' trouvé !' : 'Personne n\'a trouvé 😅') + '</div></div>');
    if (nb) SP.sfx.coin(); else SP.sfx.bad();
    ctx.screenAll(function (p) {
      if (p.id === st.drawer) return { s: 'msg', icon: nb ? '🖌️' : '😅', title: nb ? 'Bien dessiné !' : 'Dommage…', text: nb + ' joueur(s) ont trouvé « ' + st.word + ' »', color: '#05d9e8' };
      if (st.found[p.id]) return { s: 'msg', icon: '🎉', title: 'Bien joué !', text: 'Le mot était « ' + st.word + ' »', color: '#01ffc3' };
      return { s: 'msg', icon: '🙈', title: 'Raté…', text: 'Le mot était « ' + st.word + ' »', color: '#ff9e3d' };
    });
    ctx.after(SP.T(4500), function () { nextTurn(ctx); });
  }
})();
