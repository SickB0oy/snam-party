/* Mini-jeu : REGARDE AILLEURS — choisis une direction en secret. Si le fantôme regarde du même côté, perdu ! */
(function () {
  var SP = window.SP;
  var ROUNDS = 6;
  var DIRS = [
    { id: 'up', label: 'HAUT', icon: '⬆️' },
    { id: 'left', label: 'GAUCHE', icon: '⬅️' },
    { id: 'right', label: 'DROITE', icon: '➡️' },
    { id: 'down', label: 'BAS', icon: '⬇️' }
  ];
  var OFFSET = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  SP.style(
    '.look{position:absolute;inset:0}' +
    '.look .ghost{position:absolute;left:50%;top:360px;width:300px;height:300px;margin:-150px 0 0 -150px;font-size:230px;line-height:300px;text-align:center;' +
    'transition:transform .25s;filter:drop-shadow(0 0 40px var(--purple))}' +
    '.look .eyes{position:absolute;left:50%;top:360px;width:0;height:0}' +
    '.look .beam{position:absolute;left:50%;top:360px;width:520px;height:22px;margin-top:-11px;transform-origin:0 50%;opacity:0;' +
    'background:linear-gradient(90deg,var(--purple),transparent);box-shadow:0 0 30px var(--purple);transition:opacity .2s}' +
    '.look .beam.on{opacity:1}' +
    '.look .msg{position:absolute;left:0;right:0;top:640px;text-align:center;font-size:56px;font-weight:900}' +
    '.look .players{position:absolute;left:0;right:0;top:760px;display:flex;justify-content:center;gap:26px}' +
    '.look .players .p{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:24px;font-weight:800}' +
    '.look .players .p .d{font-size:40px;min-height:48px}' +
    '.look .players .p.caught .avatar{border-color:#ff3b5c;box-shadow:0 0 30px #ff3b5c}'
  );

  var game = SP.games.lookaway = {
    id: 'lookaway', name: 'Regarde ailleurs', icon: '👻', color: '#b967ff', minPlayers: 1,
    rules: ['Choisis en secret une direction sur ton téléphone', 'Puis le fantôme tourne la tête… S\'il regarde du même côté que toi, perdu !',
      ROUNDS + ' manches : chaque manche survécue rapporte 1 point'],
    phoneRules: 'Choisis une direction avant la fin du temps. Évite le regard du fantôme !',

    start: function (ctx) {
      var st = ctx.state;
      st.pts = {};
      ctx.ids.forEach(function (id) { st.pts[id] = 0; });
      st.round = 0;
      SP.view().innerHTML = '<div class="look"><div class="g-head" style="--c:' + game.color + '"><div class="tag">Manche <span class="num">1</span> / ' + ROUNDS + '</div>' + SP.timerHtml() + '</div>' +
        '<div class="beam"></div><div class="ghost">👻</div><div class="msg"></div>' +
        '<div class="players">' + ctx.players().map(function (p) {
          return '<div class="p" data-id="' + p.id + '"><div class="d"></div>' + SP.avatarHtml(p, 76) + '<span>' + SP.esc(p.name) + '</span><span class="pt">0</span></div>';
        }).join('') + '</div></div>';
      ctx.after(SP.T(1200), function () { round(ctx); });
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (d.t !== 'btn' || st.phase !== 'choose' || !OFFSET[d.id]) return;
      st.choice[id] = d.id;
      var el = SP.$('.look .players .p[data-id="' + id + '"] .d');
      if (el) el.textContent = '✔️';
    }
  };

  function round(ctx) {
    var st = ctx.state;
    if (st.round >= ROUNDS) return finish(ctx);
    st.round++;
    st.phase = 'choose';
    st.choice = {};
    SP.$('.look .num').textContent = st.round;
    SP.$('.look .ghost').style.transform = 'none';
    SP.$('.look .beam').classList.remove('on');
    SP.$('.look .msg').textContent = 'Choisissez une direction…';
    Array.prototype.forEach.call(document.querySelectorAll('.look .players .p'), function (el) {
      el.classList.remove('caught'); el.querySelector('.d').textContent = '';
    });
    var nonce = Math.floor(Math.random() * 1e9);
    ctx.screenAll({ s: 'buttons', title: 'Où regardes-tu ?', sub: 'Tu peux changer jusqu\'à la fin du temps', layout: 'cross', once: false, k: nonce, buttons: DIRS });
    var left = 5;
    var tEl = SP.$('.timer span'); tEl.textContent = left;
    var tick = ctx.every(SP.T(1000), function () {
      left--; tEl.textContent = Math.max(0, left); SP.sfx.tick(left <= 2);
      if (left <= 0) { ctx.cancel(tick); reveal(ctx); }
    });
  }

  function reveal(ctx) {
    var st = ctx.state;
    st.phase = 'reveal';
    var dir = SP.pick(DIRS).id;
    var ghost = SP.$('.look .ghost');
    var o = OFFSET[dir];
    ctx.screenAll({ s: 'msg', icon: '👻', title: '…', text: 'Le fantôme se retourne !', color: '#b967ff' });
    SP.$('.look .msg').textContent = '3… 2… 1…';
    // Petite feinte avant de choisir
    var fake = OFFSET[SP.pick(DIRS).id];
    ghost.style.transform = 'translate(' + fake[0] * 40 + 'px,' + fake[1] * 40 + 'px)';
    ctx.after(SP.T(1200), function () {
      ghost.style.transform = 'translate(' + o[0] * 90 + 'px,' + o[1] * 90 + 'px) scale(1.1)';
      var beam = SP.$('.look .beam');
      var angle = { right: 0, down: 90, left: 180, up: -90 }[dir];
      beam.style.transform = 'rotate(' + angle + 'deg)';
      beam.classList.add('on');
      SP.sfx.whoosh();
      var caught = [];
      ctx.ids.forEach(function (id) {
        var c = st.choice[id] || SP.pick(DIRS).id; // pas de choix = direction au hasard
        var el = SP.$('.look .players .p[data-id="' + id + '"]');
        if (el) el.querySelector('.d').textContent = DIRS.filter(function (x) { return x.id === c; })[0].icon;
        if (c === dir) {
          caught.push(id);
          if (el) el.classList.add('caught');
          ctx.screen(id, { s: 'msg', icon: '😱', title: 'Repéré !', text: 'Le fantôme regardait du même côté…', color: '#ff3b5c', vibrate: 250 });
        } else {
          st.pts[id]++;
          if (el) el.querySelector('.pt').textContent = st.pts[id];
          ctx.screen(id, { s: 'msg', icon: '😎', title: 'Sauvé ! +1', text: 'Total : ' + st.pts[id], color: '#01ffc3' });
        }
      });
      SP.$('.look .msg').textContent = caught.length ? caught.length + ' joueur' + (caught.length > 1 ? 's repérés' : ' repéré') + ' !' : 'Personne de repéré !';
      if (caught.length) SP.sfx.bad(); else SP.sfx.good();
      ctx.after(SP.T(2600), function () { round(ctx); });
    });
  }

  function finish(ctx) {
    var st = ctx.state;
    var labels = {};
    ctx.ids.forEach(function (id) { labels[id] = st.pts[id] + ' / ' + ROUNDS + ' manches'; });
    ctx.finish(st.pts, labels);
  }
})();
