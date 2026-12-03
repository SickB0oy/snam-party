/* Mini-jeu : PARTAGER OU VOLER — par duos, chacun choisit en secret de partager le butin ou de le voler. */
(function () {
  var SP = window.SP;
  var POTS = [100, 200, 400];
  var TALK = 12;    // secondes pour négocier à voix haute
  var CHOOSE = 8;   // secondes pour choisir en secret

  SP.style(
    '.split{position:absolute;inset:0}' +
    '.split .pot{position:absolute;left:0;right:0;top:120px;text-align:center;font-size:110px}' +
    '.split .phase{position:absolute;left:0;right:0;top:270px;text-align:center;font-size:40px;font-weight:800;opacity:.95}' +
    '.split .duels{position:absolute;left:80px;right:80px;top:360px;display:flex;flex-wrap:wrap;justify-content:center;gap:40px}' +
    '.split .duel{width:760px;padding:22px 30px;display:flex;align-items:center;justify-content:space-between}' +
    '.split .side{display:flex;flex-direction:column;align-items:center;gap:8px;width:250px;font-size:30px;font-weight:800}' +
    '.split .choice{font-family:Anton,Impact,sans-serif;font-size:36px;letter-spacing:.04em;min-height:46px}' +
    '.split .choice.share{color:#3ee08f}.split .choice.steal{color:#ff3d5a}' +
    '.split .vs{font-family:Anton,Impact,sans-serif;font-size:60px;color:#f2c14e}' +
    '.split .gain{font-size:30px;color:#f2c14e;min-height:40px}' +
    '.split .bye{position:absolute;left:0;right:0;bottom:30px;text-align:center;font-size:28px;opacity:.8}'
  );

  var game = SP.games.split = {
    id: 'split', name: 'Partager ou voler', icon: '🤝', color: '#f2c14e', minPlayers: 2,
    rules: ['Par duos, vous vous disputez un butin. Négociez à voix haute… puis choisissez en secret',
      '🤝 + 🤝 : moitié chacun · 🔪 contre 🤝 : le voleur prend tout · 🔪 + 🔪 : personne ne gagne rien',
      '3 manches, le butin grossit à chaque fois. À qui peux-tu faire confiance ?'],
    phoneRules: 'Négocie avec ton partenaire, puis choisis en secret : PARTAGER ou VOLER.',

    start: function (ctx) {
      var st = ctx.state;
      st.money = {}; st.steals = {}; st.byes = {};
      ctx.ids.forEach(function (id) { st.money[id] = 0; st.steals[id] = 0; st.byes[id] = 0; });
      st.round = 0;
      round(ctx);
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (d.t !== 'btn' || st.phase !== 'choose' || d.k !== st.nonce || st.choice[id]) return;
      if (d.id !== 'share' && d.id !== 'steal') return;
      if (!st.inDuel[id]) return;
      st.choice[id] = d.id;
      SP.sfx.blip();
      var el = SP.$('.split .side[data-id="' + id + '"] .choice');
      if (el) el.textContent = '✔️ CHOISI';
      ctx.screen(id, { s: 'msg', icon: '🤐', title: 'Choix verrouillé', text: 'Résultat dans quelques secondes…', color: '#f2c14e' });
      var waiting = Object.keys(st.inDuel).filter(function (x) { return !st.choice[x] && SP.players[x] && SP.players[x].connected; });
      if (!waiting.length) { ctx.cancel(st.timer); ctx.cancel(st.ticker); reveal(ctx); }
    }
  };

  function makeDuels(ctx) {
    var st = ctx.state;
    var ids = SP.shuffle(ctx.connectedIds());
    var bye = null;
    if (ids.length % 2 === 1) {
      // Celui qui a eu le moins de pauses passe son tour
      ids.sort(function (a, b) { return st.byes[a] - st.byes[b] || Math.random() - 0.5; });
      bye = ids.shift();
      st.byes[bye]++;
      ids = SP.shuffle(ids);
    }
    var duels = [];
    for (var i = 0; i + 1 < ids.length; i += 2) duels.push([ids[i], ids[i + 1]]);
    return { duels: duels, bye: bye };
  }

  function round(ctx) {
    var st = ctx.state;
    if (st.round >= POTS.length || ctx.connectedIds().length < 2) return finish(ctx);
    st.pot = POTS[st.round];
    st.round++;
    var m = makeDuels(ctx);
    st.duels = m.duels; st.bye = m.bye;
    st.inDuel = {}; st.choice = {};
    st.duels.forEach(function (d) { st.inDuel[d[0]] = d[1]; st.inDuel[d[1]] = d[0]; });
    st.phase = 'talk';
    SP.view().innerHTML = '<div class="split"><div class="g-head" style="--c:' + game.color + '"><div class="tag">Manche ' + st.round + ' / ' + POTS.length + '</div>' + SP.timerHtml() + '</div>' +
      '<div class="pot title-font neon" style="--c:var(--gold)">💰 ' + st.pot + ' K$</div>' +
      '<div class="phase">🗣️ Négociez ! Promettez… ou mentez.</div>' +
      '<div class="duels">' + st.duels.map(function (d) {
        return '<div class="duel panel" style="--c:var(--gold)">' + side(d[0]) + '<div class="vs">VS</div>' + side(d[1]) + '</div>';
      }).join('') + '</div>' +
      (st.bye ? '<div class="bye">☕ ' + SP.nameHtml(SP.players[st.bye]) + ' fait le guet cette manche</div>' : '') + '</div>';
    SP.sfx.whoosh();
    ctx.ids.forEach(function (id) {
      var other = st.inDuel[id];
      if (other) ctx.screen(id, { s: 'msg', icon: '🗣️', title: 'Négocie !', text: 'Ton partenaire : ' + SP.players[other].name + '. Butin : ' + st.pot + ' K$. Choix secret dans quelques secondes…', color: '#f2c14e' });
      else ctx.screen(id, { s: 'msg', icon: '☕', title: 'Tu fais le guet', text: 'Pas de duo pour toi cette manche. Regarde les autres se trahir…', color: '#8f5bff' });
    });
    countdown(ctx, TALK, function () { choose(ctx); });
  }

  function side(id) {
    var p = SP.players[id];
    return '<div class="side" data-id="' + id + '">' + SP.avatarHtml(p, 90) + '<span>' + SP.esc(p.name) + '</span><span class="choice"></span><span class="gain"></span></div>';
  }

  function countdown(ctx, secs, done) {
    var st = ctx.state;
    var left = secs;
    var tEl = SP.$('.timer span'); if (tEl) tEl.textContent = left;
    ctx.cancel(st.ticker);
    st.ticker = ctx.every(SP.T(1000), function () {
      left--; if (tEl) tEl.textContent = Math.max(0, left);
      if (left <= 3) SP.sfx.tick(left <= 1);
      if (left <= 0) { ctx.cancel(st.ticker); done(); }
    });
  }

  function choose(ctx) {
    var st = ctx.state;
    st.phase = 'choose';
    st.nonce = Math.floor(Math.random() * 1e9);
    SP.$('.split .phase').textContent = '🤐 Choix secret… maintenant !';
    SP.sfx.go();
    Object.keys(st.inDuel).forEach(function (id) {
      ctx.screen(id, { s: 'buttons', title: st.pot + ' K$', sub: 'Avec ' + SP.players[st.inDuel[id]].name + ' : que fais-tu ?', layout: 'row', once: true, k: st.nonce,
        buttons: [{ id: 'share', label: 'PARTAGER', icon: '🤝', color: '#3ee08f' }, { id: 'steal', label: 'VOLER', icon: '🔪', color: '#ff3d5a' }] });
    });
    st.timer = ctx.after(SP.T(CHOOSE * 1000) + 200, function () { reveal(ctx); });
    countdown(ctx, CHOOSE, function () { });
  }

  function reveal(ctx) {
    var st = ctx.state;
    if (st.phase !== 'choose') return;
    st.phase = 'reveal';
    ctx.cancel(st.ticker);
    SP.$('.split .phase').textContent = '🎭 Révélation…';
    ctx.after(SP.T(1400), function () {
      var betrayals = 0;
      st.duels.forEach(function (d) {
        var a = d[0], b = d[1];
        // Pas de choix = partage par défaut
        var ca = st.choice[a] || 'share', cb = st.choice[b] || 'share';
        var ga = 0, gb = 0;
        if (ca === 'share' && cb === 'share') { ga = gb = st.pot / 2; }
        else if (ca === 'steal' && cb === 'share') { ga = st.pot; }
        else if (ca === 'share' && cb === 'steal') { gb = st.pot; }
        if (ca === 'steal') st.steals[a]++;
        if (cb === 'steal') st.steals[b]++;
        if (ca !== cb) betrayals++;
        st.money[a] += ga; st.money[b] += gb;
        [[a, ca, ga, cb], [b, cb, gb, ca]].forEach(function (x) {
          var el = SP.$('.split .side[data-id="' + x[0] + '"]');
          if (el) {
            el.querySelector('.choice').className = 'choice ' + x[1];
            el.querySelector('.choice').textContent = x[1] === 'share' ? '🤝 PARTAGE' : '🔪 VOLE';
            el.querySelector('.gain').textContent = '+' + x[2] + ' K$';
          }
          var msg = x[1] === 'share' && x[3] === 'share' ? ['🤝', 'Confiance !', 'Vous partagez : +' + x[2] + ' K$'] :
            x[1] === 'steal' && x[3] === 'share' ? ['😈', 'Tu as tout pris !', '+' + x[2] + ' K$… sans aucun remords'] :
            x[1] === 'share' && x[3] === 'steal' ? ['🔪', 'Trahi !', 'Ton partenaire a tout volé…'] :
            ['💸', 'Deux voleurs…', 'Personne ne gagne rien !'];
          ctx.screen(x[0], { s: 'msg', icon: msg[0], title: msg[1], text: msg[2] + ' · Total : ' + st.money[x[0]] + ' K$', color: x[2] > 0 ? '#3ee08f' : '#ff3d5a', vibrate: x[2] > 0 ? 60 : 250 });
        });
      });
      SP.$('.split .phase').textContent = betrayals ? '🔪 ' + betrayals + ' trahison' + (betrayals > 1 ? 's' : '') + ' !' : '🤝 Que des gens honnêtes… pour l\'instant';
      if (betrayals) SP.sfx.bad(); else SP.sfx.good();
      ctx.after(SP.T(5000), function () { round(ctx); });
    });
  }

  function finish(ctx) {
    var st = ctx.state;
    var labels = {};
    ctx.ids.forEach(function (id) {
      labels[id] = st.money[id] + ' K$' + (st.steals[id] ? ' · ' + st.steals[id] + ' vol' + (st.steals[id] > 1 ? 's' : '') : ' · honnête');
    });
    ctx.finish(st.money, labels);
  }
})();
