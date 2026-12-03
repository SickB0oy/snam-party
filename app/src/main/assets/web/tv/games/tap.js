/* Mini-jeu : TURBO TAP — course en tapant alternativement gauche / droite. */
(function () {
  var SP = window.SP;
  var GOAL = 90;
  var TRACK = 1500; // px

  SP.style(
    '.tap{position:absolute;inset:0}' +
    '.tap .lanes{position:absolute;left:80px;right:80px;top:160px;bottom:20px;display:flex;flex-direction:column;justify-content:center;gap:14px}' +
    '.tap .lane{position:relative;height:88px;border-radius:44px;background:rgba(44,67,184,.7);border:2px solid rgba(255,255,255,.08);' +
    'box-shadow:inset 0 0 18px rgba(0,0,0,.6)}' +
    '.tap .lane .trail{position:absolute;left:0;top:50%;height:10px;margin-top:-5px;border-radius:6px;background:linear-gradient(90deg,transparent,var(--c));box-shadow:0 0 0 4px var(--c), 0 8px 0 4px rgba(20,25,70,.3);width:0}' +
    '.tap .lane .runner{position:absolute;left:0;top:6px;transition:transform .12s linear}' +
    '.tap .lane .lname{position:absolute;left:100px;top:22px;font-size:30px;font-weight:800;opacity:.75}' +
    '.tap .lane .place{position:absolute;right:120px;top:14px;font-size:44px;font-weight:900;color:var(--yellow);text-shadow: 0 3px 0 rgba(20,25,70,.45)}' +
    '.tap .finish{position:absolute;top:150px;bottom:10px;left:' + (80 + TRACK + 76) + 'px;width:16px;' +
    'background:repeating-linear-gradient(180deg,#fff 0 16px,#1e2a5a 16px 32px);box-shadow:0 0 20px #fff;opacity:.9}'
  );

  var game = SP.games.tap = {
    id: 'tap', name: 'Course turbo', icon: '🏁', color: '#ff9e3d', minPlayers: 1,
    rules: ['Tape <b>alternativement</b> sur les boutons GAUCHE et DROITE', 'Chaque double-tap fait avancer ton bolide', 'Le premier à franchir la ligne d\'arrivée gagne !'],
    phoneRules: 'Tape à toute vitesse sur GAUCHE puis DROITE, en alternant !',

    start: function (ctx) {
      var st = ctx.state;
      st.progress = {}; st.done = {}; st.order = [];
      ctx.ids.forEach(function (id) { st.progress[id] = 0; });
      st.phase = 'ready';
      var lanes = ctx.players().map(function (p) {
        return '<div class="lane" data-id="' + p.id + '" style="--c:' + p.color + '"><div class="trail"></div>' +
          '<div class="runner">' + SP.avatarHtml(p, 76) + '</div><div class="lname">' + SP.esc(p.name) + '</div><div class="place"></div></div>';
      }).join('');
      SP.view().innerHTML =
        '<div class="tap" style="--c:' + game.color + '">' +
        '<div class="g-head"><div class="tag">Course turbo · premier à l\'arrivée !</div>' + SP.timerHtml() + '</div>' +
        '<div class="finish"></div><div class="lanes">' + lanes + '</div></div>';
      SP.$('.timer span').textContent = '30';
      ctx.screenAll({ s: 'msg', icon: '🏁', title: 'Prêt ?', text: 'Les boutons apparaissent au GO !', color: game.color });
      ctx.after(SP.T(1200), function () {
        SP.countdown(ctx, function () { go(ctx); });
      });
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (st.phase !== 'race' || d.t !== 'tap' || st.done[id]) return;
      var n = Math.max(0, Math.min(GOAL, parseInt(d.n, 10) || 0));
      // Anti-triche simple : au plus 12 pas d'un coup
      n = Math.min(n, st.progress[id] + 12);
      if (n <= st.progress[id]) return;
      st.progress[id] = n;
      move(id, n);
      if (n >= GOAL) {
        st.done[id] = Date.now() - st.t0;
        st.order.push(id);
        var place = st.order.length;
        var lane = SP.$('.tap .lane[data-id="' + id + '"] .place');
        if (lane) lane.textContent = ['🥇', '🥈', '🥉'][place - 1] || ('#' + place);
        SP.sfx.coin();
        ctx.screen(id, { s: 'msg', icon: '🏁', title: 'Arrivé ' + (place === 1 ? '1er' : place + 'e') + ' !', text: (st.done[id] / 1000).toFixed(2) + ' secondes', color: '#ffe45e', vibrate: 120 });
        var racing = ctx.connectedIds().filter(function (x) { return !st.done[x]; });
        if (racing.length === 0) end(ctx);
      }
    },

    onLeave: function (ctx) {
      var st = ctx.state;
      if (st.phase !== 'race') return;
      if (ctx.connectedIds().filter(function (x) { return !st.done[x]; }).length === 0) end(ctx);
    }
  };

  function move(id, n) {
    var lane = SP.$('.tap .lane[data-id="' + id + '"]');
    if (!lane) return;
    var x = Math.round(TRACK * n / GOAL);
    lane.querySelector('.runner').style.transform = 'translateX(' + x + 'px)';
    lane.querySelector('.trail').style.width = (x + 40) + 'px';
  }

  function go(ctx) {
    var st = ctx.state;
    st.phase = 'race';
    st.t0 = Date.now();
    ctx.screenAll({ s: 'tap', goal: GOAL });
    var left = 30;
    var tEl = SP.$('.timer span');
    st.ticker = ctx.every(SP.T(1000), function () {
      left--;
      tEl.textContent = Math.max(0, left);
      if (left <= 5) { SP.$('.timer').classList.add('hurry'); SP.sfx.tick(left <= 2); }
      if (left <= 0) end(ctx);
    });
  }

  function end(ctx) {
    var st = ctx.state;
    if (st.phase !== 'race') return;
    st.phase = 'end';
    ctx.cancel(st.ticker);
    SP.flash('STOP !', 'var(--orange)', 900);
    SP.sfx.go();
    var scores = {}, labels = {};
    ctx.ids.forEach(function (id) {
      if (st.done[id] != null) {
        scores[id] = 1000000 - st.done[id];
        labels[id] = (st.done[id] / 1000).toFixed(2) + ' s';
      } else {
        scores[id] = st.progress[id];
        labels[id] = Math.round(100 * st.progress[id] / GOAL) + ' %';
        ctx.screen(id, { s: 'msg', icon: '😮‍💨', title: 'Temps écoulé !', text: 'Tu as fait ' + labels[id] + ' du parcours', color: '#ff9e3d' });
      }
    });
    ctx.after(SP.T(2200), function () { ctx.finish(scores, labels); });
  }
})();
