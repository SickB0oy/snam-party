/* Mini-jeu D'ÉQUIPE : GUERRE DES COULEURS — peins un maximum de cases aux couleurs de ton équipe. */
(function () {
  var SP = window.SP;
  var COLS = 8, ROWS = 5, DURATION = 25;

  SP.style(
    '.paint{position:absolute;inset:0}' +
    '.paint .grid{position:absolute;left:50%;top:150px;width:1360px;margin-left:-680px;display:grid;grid-template-columns:repeat(' + COLS + ',1fr);gap:12px}' +
    '.paint .cell{height:140px;border-radius:16px;background:rgba(12,10,22,.8);border:3px solid rgba(255,255,255,.12);transition:background .15s,box-shadow .15s}' +
    '.paint .cell.A{background:var(--a);box-shadow:0 0 18px var(--a)}' +
    '.paint .cell.B{background:var(--b);box-shadow:0 0 18px var(--b)}' +
    '.paint .score{position:absolute;top:30px;font-size:64px;font-weight:900}' +
    '.paint .score.A{left:60px}.paint .score.B{right:220px}'
  );

  var game = SP.games.paint = {
    id: 'paint', name: 'Guerre des couleurs', icon: '🎨', color: '#01ffc3', minPlayers: 2, teams: true,
    rules: ['<b>Jeu en équipes !</b> La grille de la TV est aussi sur ton téléphone', 'Touche les cases pour les peindre à la couleur de ton équipe',
      'Tu peux repeindre les cases adverses ! Au bout de ' + DURATION + ' s, l\'équipe qui a le plus de cases gagne'],
    phoneRules: 'Touche un maximum de cases pour les peindre à ta couleur. Repeins celles de l\'autre équipe !',

    start: function (ctx) {
      var st = ctx.state;
      st.cells = [];
      for (var i = 0; i < COLS * ROWS; i++) st.cells.push('0');
      st.painted = {}; st.last = {};
      ctx.ids.forEach(function (id) { st.painted[id] = 0; st.last[id] = 0; });
      var A = ctx.teams[0], B = ctx.teams[1];
      var cells = '';
      for (i = 0; i < COLS * ROWS; i++) cells += '<div class="cell" data-i="' + i + '"></div>';
      SP.view().innerHTML = '<div class="paint" style="--a:' + A.color + ';--b:' + B.color + '">' +
        '<div class="g-head" style="--c:' + game.color + '"><div class="tag"></div>' + SP.timerHtml() + '</div>' +
        '<div class="score A neon" style="--c:' + A.color + '">0</div><div class="score B neon" style="--c:' + B.color + '">0</div>' +
        '<div class="grid">' + cells + '</div></div>';
      SP.$('.timer span').textContent = DURATION;
      ctx.screenAll(function (p) {
        var t = ctx.teamOf(p.id);
        return { s: 'msg', icon: '🎨', title: t.name, text: 'Peins le maximum de cases en ' + t.name.replace('Équipe ', '').toLowerCase() + ' !', color: t.color };
      });
      ctx.after(SP.T(1200), function () { SP.countdown(ctx, function () { go(ctx); }); });
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (st.phase !== 'paint' || d.t !== 'paint') return;
      var i = parseInt(d.i, 10);
      if (!(i >= 0 && i < st.cells.length)) return;
      var now = Date.now();
      if (now - st.last[id] < 120) return; // anti-spam
      st.last[id] = now;
      var key = ctx.teamOf(id) === ctx.teams[0] ? 'A' : 'B';
      if (st.cells[i] === key) return;
      st.cells[i] = key;
      st.painted[id]++;
      st.dirty = true;
      var el = SP.$('.paint .cell[data-i="' + i + '"]');
      if (el) { el.classList.remove('A', 'B'); el.classList.add(key); }
      updateScore(ctx);
    }
  };

  function counts(st) {
    var a = 0, b = 0;
    st.cells.forEach(function (c) { if (c === 'A') a++; else if (c === 'B') b++; });
    return [a, b];
  }
  function updateScore(ctx) {
    var c = counts(ctx.state);
    SP.$('.paint .score.A').textContent = c[0];
    SP.$('.paint .score.B').textContent = c[1];
  }

  function go(ctx) {
    var st = ctx.state;
    st.phase = 'paint';
    var A = ctx.teams[0], B = ctx.teams[1];
    ctx.screenAll(function (p) {
      var mine = ctx.teamOf(p.id) === A ? 'A' : 'B';
      return { s: 'paint', cols: COLS, rows: ROWS, mine: mine, teamName: ctx.teamOf(p.id).name, colors: { A: A.color, B: B.color }, cells: st.cells.join('') };
    });
    // Diffusion régulière de la grille aux téléphones
    ctx.every(250, function () {
      if (!st.dirty) return;
      st.dirty = false;
      ctx.ids.forEach(function (id) { ctx.send(id, { t: 'grid', cells: st.cells.join('') }); });
    });
    var left = DURATION;
    var tEl = SP.$('.timer span');
    st.ticker = ctx.every(SP.T(1000), function () {
      left--; tEl.textContent = Math.max(0, left);
      if (left <= 5) SP.sfx.tick(left <= 2);
      if (left <= 0) end(ctx);
    });
  }

  function end(ctx) {
    var st = ctx.state;
    if (st.phase !== 'paint') return;
    st.phase = 'end';
    ctx.cancel(st.ticker);
    var c = counts(st);
    var winner = c[0] > c[1] ? ctx.teams[0] : c[1] > c[0] ? ctx.teams[1] : null;
    SP.sfx.fanfare();
    SP.flash(winner ? winner.name.replace('Équipe ', '') + ' !' : 'ÉGALITÉ', winner ? winner.color : 'var(--yellow)', 1500);
    var scores = {}, labels = {};
    ctx.teams.forEach(function (t, k) {
      t.ids.forEach(function (id) {
        var won = winner === t;
        scores[id] = (won ? 1000 : 0) + st.painted[id];
        labels[id] = (won ? '🏆 ' : '') + c[k] + ' cases · ' + st.painted[id] + ' peintes par toi';
        ctx.screen(id, { s: 'msg', icon: won ? '🏆' : (winner ? '😩' : '🤝'), title: won ? 'Victoire !' : (winner ? 'Perdu…' : 'Égalité'), text: c[k] + ' cases pour ton équipe', color: t.color });
      });
    });
    ctx.after(SP.T(2500), function () { ctx.finish(scores, labels); });
  }
})();
