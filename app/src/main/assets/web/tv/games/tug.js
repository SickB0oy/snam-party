/* Mini-jeu D'ÉQUIPE : TIR À LA CORDE — tapez GAUCHE/DROITE en alternance pour tirer la corde vers votre camp. */
(function () {
  var SP = window.SP;
  var WIN = 45;     // écart (en taps moyens par joueur) pour gagner
  var DURATION = 25;

  SP.style(
    '.tug{position:absolute;inset:0}' +
    '.tug .field{position:absolute;left:60px;right:60px;top:300px;height:400px}' +
    '.tug .zone{position:absolute;top:0;bottom:0;width:6px;background:var(--c);box-shadow:0 0 0 4px var(--c), 0 8px 0 4px rgba(20,25,70,.3)}' +
    '.tug .mid{position:absolute;left:50%;top:-20px;bottom:-20px;width:4px;margin-left:-2px;background:repeating-linear-gradient(180deg,#fff 0 14px,transparent 14px 28px);opacity:.6}' +
    '.tug .rope{position:absolute;left:0;right:0;top:190px;height:16px;transition:transform .15s linear}' +
    '.tug .rope .line{position:absolute;left:180px;right:180px;top:0;height:16px;border-radius:8px;background:repeating-linear-gradient(90deg,#ffe45e 0 22px,#ff9e3d 22px 44px);box-shadow:0 0 18px #ffe45e}' +
    '.tug .rope .knot{position:absolute;left:50%;top:-24px;width:64px;height:64px;margin-left:-32px;border-radius:50%;background:#fff;box-shadow:0 0 30px #fff}' +
    '.tug .side{position:absolute;top:100px;display:flex;flex-direction:column;gap:12px;align-items:center}' +
    '.tug .side.A{left:30px}.tug .side.B{right:30px}' +
    '.tug .tname{position:absolute;top:30px;font-size:46px}' +
    '.tug .tname.A{left:60px}.tug .tname.B{right:220px}'
  );

  var game = SP.games.tug = {
    id: 'tug', name: 'Tir à la corde', icon: '🪢', color: '#ff9e3d', minPlayers: 2, teams: true,
    rules: ['<b>Jeu en équipes !</b> Tapez alternativement GAUCHE et DROITE', 'Chaque équipe tire la corde vers son camp', 'Le nœud passe la ligne de votre camp = victoire !'],
    phoneRules: 'Tape GAUCHE puis DROITE en alternant, le plus vite possible, pour aider ton équipe !',

    start: function (ctx) {
      var st = ctx.state;
      st.n = {};
      ctx.ids.forEach(function (id) { st.n[id] = 0; });
      var A = ctx.teams[0], B = ctx.teams[1];
      function side(t) {
        return t.ids.map(function (id) { return SP.avatarHtml(SP.players[id], 80); }).join('');
      }
      SP.view().innerHTML = '<div class="tug"><div class="g-head" style="--c:' + game.color + '"><div class="tag"></div>' + SP.timerHtml() + '</div>' +
        '<div class="tname A title-font neon" style="--c:' + A.color + '">' + A.name + '</div>' +
        '<div class="tname B title-font neon" style="--c:' + B.color + '">' + B.name + '</div>' +
        '<div class="field"><div class="zone" style="left:28%;--c:' + A.color + '"></div><div class="zone" style="left:72%;--c:' + B.color + '"></div><div class="mid"></div>' +
        '<div class="rope"><div class="line"></div><div class="knot"></div></div>' +
        '<div class="side A">' + side(A) + '</div><div class="side B">' + side(B) + '</div></div></div>';
      SP.$('.timer span').textContent = DURATION;
      ctx.screenAll(function (p) {
        var t = ctx.teamOf(p.id);
        return { s: 'msg', icon: '🪢', title: t.name, text: 'Prépare-toi à taper !', color: t.color };
      });
      ctx.after(SP.T(1200), function () { SP.countdown(ctx, function () { go(ctx); }); });
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (st.phase !== 'pull' || d.t !== 'tap') return;
      var n = parseInt(d.n, 10) || 0;
      st.n[id] = Math.min(Math.max(st.n[id], n), st.n[id] + 12);
      update(ctx);
    }
  };

  function avg(ctx, t) {
    var st = ctx.state;
    if (!t.ids.length) return 0;
    return t.ids.reduce(function (s, id) { return s + st.n[id]; }, 0) / t.ids.length;
  }

  function update(ctx) {
    var st = ctx.state;
    var diff = avg(ctx, ctx.teams[0]) - avg(ctx, ctx.teams[1]); // >0 : l'équipe A gagne du terrain
    st.diff = diff;
    var px = Math.max(-1, Math.min(1, diff / WIN)) * -400; // A est à gauche (ligne de camp à ±400 px)
    var r = SP.$('.tug .rope'); if (r) r.style.transform = 'translateX(' + px + 'px)';
    if (Math.abs(diff) >= WIN) end(ctx);
  }

  function go(ctx) {
    var st = ctx.state;
    st.phase = 'pull';
    ctx.screenAll(function (p) { return { s: 'tap', goal: 9999, team: ctx.teamOf(p.id).color }; });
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
    if (st.phase !== 'pull') return;
    st.phase = 'end';
    ctx.cancel(st.ticker);
    var diff = st.diff || 0;
    var winner = diff > 0 ? ctx.teams[0] : diff < 0 ? ctx.teams[1] : null;
    SP.sfx.fanfare();
    SP.flash(winner ? winner.name.replace('Équipe ', '') + ' !' : 'ÉGALITÉ', winner ? winner.color : 'var(--yellow)', 1500);
    var scores = {}, labels = {};
    ctx.teams.forEach(function (t) {
      t.ids.forEach(function (id) {
        var won = winner === t;
        scores[id] = (won ? 1000 : 0) + st.n[id];
        labels[id] = (won ? '🏆 ' : '') + t.name + ' · ' + st.n[id] + ' taps';
        ctx.screen(id, { s: 'msg', icon: won ? '🏆' : (winner ? '😩' : '🤝'), title: won ? 'Victoire !' : (winner ? 'Perdu…' : 'Égalité'), text: st.n[id] + ' taps pour ton équipe', color: t.color });
      });
    });
    ctx.after(SP.T(2500), function () { ctx.finish(scores, labels); });
  }
})();
