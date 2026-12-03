/* Mini-jeu : RÉFLEXES — touche ton écran dès que la TV passe au vert. Attention aux faux départs ! */
(function () {
  var SP = window.SP;
  var ROUNDS = 5;

  SP.style(
    '.reflex{position:absolute;inset:0}' +
    '.reflex .signal{position:absolute;left:50%;top:140px;width:560px;height:560px;margin-left:-280px;border-radius:50%;' +
    'display:flex;align-items:center;justify-content:center;text-align:center;font-size:86px;font-weight:900;font-style:italic;' +
    'border:10px solid var(--s);box-shadow:0 0 50px var(--s),inset 0 0 60px var(--s);background:rgba(14,3,38,.85);transition:all .08s}' +
    '.reflex .signal.go{background:var(--s);color:#0b0221;box-shadow:0 0 140px var(--s),0 0 40px #fff}' +
    '.reflex .times{position:absolute;left:0;right:0;top:740px;display:flex;justify-content:center;gap:24px;flex-wrap:wrap;padding:0 60px}' +
    '.reflex .t{display:flex;align-items:center;gap:12px;padding:8px 22px 8px 8px;border-radius:50px;background:rgba(14,3,38,.85);' +
    'border:2px solid var(--c);font-size:32px;font-weight:800;min-width:250px}' +
    '.reflex .t.first{box-shadow:0 0 24px var(--yellow);border-color:var(--yellow)}' +
    '.reflex .t.bad{opacity:.75;border-color:var(--red)}'
  );

  var game = SP.games.reflex = {
    id: 'reflex', name: 'Réflexes', icon: '⚡', color: '#01ffc3', minPlayers: 1,
    rules: ['Regarde la TV : le cercle est <b style="color:#ff3b5c">ROUGE</b>… attends…', 'Dès qu\'il devient <b style="color:#01ffc3">VERT</b>, touche ton téléphone !',
      'Toucher avant le vert = faux départ (−1). ' + ROUNDS + ' manches.'],
    phoneRules: 'Regarde la TV et touche le gros bouton dès que le cercle devient VERT. Pas avant !',

    start: function (ctx) {
      var st = ctx.state;
      st.scores = {}; st.best = {};
      ctx.ids.forEach(function (id) { st.scores[id] = 0; });
      st.round = 0;
      SP.view().innerHTML =
        '<div class="reflex"><div class="g-head" style="--c:' + game.color + '"><div class="tag">Manche <span class="rnum">1</span> / ' + ROUNDS + '</div><div></div></div>' +
        '<div class="signal" style="--s:var(--red)">PRÊTS ?</div><div class="times"></div></div>';
      ctx.after(SP.T(1500), function () { round(ctx); });
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (d.t !== 'hit' || d.r !== st.round) return;
      if (st.phase === 'wait') {
        if (st.false[id]) return;
        st.false[id] = true;
        st.scores[id] -= 1;
        SP.sfx.bad();
        var p = SP.players[id];
        SP.toast('💥 ' + SP.nameHtml(p) + ' : faux départ !', 'var(--red)');
        ctx.screen(id, { s: 'msg', icon: '🙈', title: 'Faux départ !', text: '−1 point. Attends le VERT la prochaine fois…', color: '#ff3b5c', vibrate: [100, 50, 100] });
        checkEnd(ctx);
      } else if (st.phase === 'go') {
        if (st.false[id] || st.hits[id] != null) return;
        var ms = Date.now() - st.goAt;
        st.hits[id] = ms;
        if (st.best[id] == null || ms < st.best[id]) st.best[id] = ms;
        SP.sfx.blip();
        ctx.screen(id, { s: 'msg', icon: '⚡', title: ms + ' ms', text: 'Bien joué ! Attends les autres…', color: '#01ffc3' });
        checkEnd(ctx);
      }
    },

    onLeave: function (ctx) { checkEnd(ctx); }
  };

  function round(ctx) {
    var st = ctx.state;
    st.round++;
    if (st.round > ROUNDS) {
      var labels = {};
      ctx.ids.forEach(function (id) {
        labels[id] = st.scores[id] + ' pts' + (st.best[id] != null ? ' · record ' + st.best[id] + ' ms' : '');
      });
      // Départage : meilleur temps
      var scores = {};
      ctx.ids.forEach(function (id) { scores[id] = st.scores[id] * 10000 - (st.best[id] != null ? st.best[id] : 9999); });
      return ctx.finish(scores, labels);
    }
    st.phase = 'wait';
    st.hits = {}; st.false = {};
    SP.$('.reflex .rnum').textContent = st.round;
    var sig = SP.$('.reflex .signal');
    sig.className = 'signal'; sig.style.setProperty('--s', 'var(--red)'); sig.textContent = 'ATTENDS…';
    SP.$('.reflex .times').innerHTML = '';
    ctx.screenAll({ s: 'reflex', r: st.round, total: ROUNDS });
    SP.sfx.count();
    // Délai aléatoire (non accéléré en mode test pour rester imprévisible)
    st.goTimer = ctx.after(Math.round(SP.rand(1800, 5200) * (SP.fast ? 0.5 : 1)), function () {
      if (st.phase !== 'wait') return;
      st.phase = 'go';
      st.goAt = Date.now();
      sig.className = 'signal go'; sig.style.setProperty('--s', 'var(--green)'); sig.textContent = 'TAPE !';
      SP.sfx.go();
      st.limit = ctx.after(2500, function () { endRound(ctx); });
    });
  }

  function checkEnd(ctx) {
    var st = ctx.state;
    if (st.phase !== 'go' && st.phase !== 'wait') return;
    var pending = ctx.connectedIds().filter(function (id) { return !st.false[id] && st.hits[id] == null; });
    if (pending.length === 0) {
      ctx.cancel(st.goTimer); ctx.cancel(st.limit);
      endRound(ctx);
    }
  }

  function endRound(ctx) {
    var st = ctx.state;
    if (st.phase === 'end') return;
    st.phase = 'end';
    var sig = SP.$('.reflex .signal');
    var order = Object.keys(st.hits).sort(function (a, b) { return st.hits[a] - st.hits[b]; });
    var bonus = [3, 2, 1];
    order.forEach(function (id, i) { st.scores[id] += bonus[i] || 0; });
    if (order.length) {
      var w = SP.players[order[0]];
      sig.className = 'signal'; sig.style.setProperty('--s', w.color);
      sig.innerHTML = '<div>' + w.avatar + '<br><span style="font-size:60px">' + SP.esc(w.name) + '</span></div>';
      SP.sfx.good();
    } else {
      sig.className = 'signal'; sig.style.setProperty('--s', 'var(--orange)'); sig.textContent = 'PERSONNE !';
      SP.sfx.bad();
    }
    var html = order.map(function (id, i) {
      var p = SP.players[id];
      return '<div class="t' + (i === 0 ? ' first' : '') + '" style="--c:' + p.color + '">' + SP.avatarHtml(p, 56) + SP.esc(p.name) + ' · ' + st.hits[id] + ' ms</div>';
    }).join('') + Object.keys(st.false).map(function (id) {
      var p = SP.players[id];
      return p ? '<div class="t bad" style="--c:' + p.color + '">' + SP.avatarHtml(p, 56) + SP.esc(p.name) + ' · faux départ</div>' : '';
    }).join('');
    SP.$('.reflex .times').innerHTML = html;
    ctx.ids.forEach(function (id) {
      if (st.hits[id] == null && !st.false[id]) ctx.screen(id, { s: 'msg', icon: '🐢', title: 'Trop lent !', text: 'Prépare-toi pour la suivante…', color: '#ff9e3d' });
    });
    ctx.after(SP.T(3200), function () { round(ctx); });
  }
})();
