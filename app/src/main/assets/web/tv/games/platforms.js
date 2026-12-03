/* Mini-jeu : PLATEFORMES — rejoins vite la plateforme de la couleur annoncée, les autres s'effondrent ! */
(function () {
  var SP = window.SP;
  var PLAT = [
    { id: 'rouge', name: 'ROUGE', color: '#ff4d5e' },
    { id: 'bleu', name: 'BLEU', color: '#3d8bff' },
    { id: 'jaune', name: 'JAUNE', color: '#ffd23f' },
    { id: 'vert', name: 'VERT', color: '#3ddc84' }
  ];
  var MAX_ROUNDS = 12;

  SP.style(
    '.plat{position:absolute;inset:0}' +
    '.plat .call{position:absolute;left:0;right:0;top:120px;text-align:center;font-size:120px;height:150px}' +
    '.plat .pads{position:absolute;left:100px;right:100px;top:420px;display:flex;justify-content:space-between}' +
    '.plat .pad{position:relative;width:380px;height:70px;border-radius:50%;background:var(--c);box-shadow:0 0 0 4px var(--c), 0 8px 0 4px rgba(20,25,70,.3),inset 0 -12px 0 rgba(0,0,0,.35);transition:transform .7s ease-in,opacity .7s}' +
    '.plat .pad.fall{transform:translateY(500px) scale(.6);opacity:0}' +
    '.plat .pad.safe{box-shadow:0 0 0 4px var(--c), 0 8px 0 4px rgba(20,25,70,.3),0 0 20px #fff,inset 0 -12px 0 rgba(0,0,0,.35)}' +
    '.plat .pad .on{position:absolute;left:0;right:0;bottom:50px;display:flex;justify-content:center;flex-wrap:wrap;gap:4px}' +
    '.plat .out{position:absolute;left:0;right:0;top:800px;display:flex;justify-content:center;gap:16px;opacity:.5}'
  );

  var game = SP.games.platforms = {
    id: 'platforms', name: 'Plateformes', icon: '🟪', color: '#ffe45e', minPlayers: 1,
    rules: ['La TV annonce une couleur : touche-la vite sur ton téléphone', 'Lis bien le MOT, pas la couleur dans laquelle il est écrit !',
      'Les autres plateformes s\'effondrent… Le temps raccourcit à chaque manche'],
    phoneRules: 'Lis le MOT affiché sur la TV et touche la plateforme de cette couleur. Attention aux pièges !',

    start: function (ctx) {
      var st = ctx.state;
      st.alive = ctx.ids.slice();
      st.out = [];
      st.where = {};
      st.round = 0;
      st.survived = {};
      ctx.ids.forEach(function (id, i) { st.where[id] = PLAT[i % 4].id; st.survived[id] = 0; });
      render(ctx);
      ctx.after(SP.T(1500), function () { round(ctx); });
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (d.t !== 'btn' || st.phase !== 'go' || st.alive.indexOf(id) < 0) return;
      if (!PLAT.some(function (p) { return p.id === d.id; })) return;
      st.where[id] = d.id;
      placeAvatars(ctx);
      SP.sfx.blip();
    }
  };

  function render(ctx) {
    var st = ctx.state;
    SP.view().innerHTML = '<div class="plat"><div class="g-head" style="--c:' + game.color + '"><div class="tag">Manche <span class="num">1</span></div><div></div></div>' +
      '<div class="call title-font"></div><div class="pads">' + PLAT.map(function (p) {
        return '<div class="pad" data-p="' + p.id + '" style="--c:' + p.color + '"><div class="on"></div></div>';
      }).join('') + '</div><div class="out"></div></div>';
    placeAvatars(ctx);
  }

  function placeAvatars(ctx) {
    var st = ctx.state;
    PLAT.forEach(function (pl) {
      var el = SP.$('.plat .pad[data-p="' + pl.id + '"] .on');
      if (!el) return;
      el.innerHTML = st.alive.filter(function (id) { return st.where[id] === pl.id; }).map(function (id) {
        return SP.avatarHtml(SP.players[id], 70);
      }).join('');
    });
    var out = SP.$('.plat .out');
    if (out) out.innerHTML = st.out.map(function (id) { return SP.avatarHtml(SP.players[id], 56); }).join('');
  }

  function round(ctx) {
    var st = ctx.state;
    var solo = ctx.ids.length === 1;
    if (st.round >= MAX_ROUNDS || st.alive.length === 0 || (!solo && st.alive.length <= 1)) return finish(ctx);
    st.round++;
    st.phase = 'go';
    Array.prototype.forEach.call(document.querySelectorAll('.plat .pad'), function (el) { el.classList.remove('fall', 'safe'); });
    SP.$('.plat .num').textContent = st.round;
    var target = SP.pick(PLAT);
    // Piège : à partir de la manche 3, le mot est souvent écrit dans une autre couleur
    var inkPool = st.round >= 3 && Math.random() < 0.7 ? PLAT.filter(function (p) { return p !== target; }) : [target];
    var ink = SP.pick(inkPool);
    st.target = target.id;
    var call = SP.$('.plat .call');
    call.textContent = target.name;
    call.style.color = ink.color;
    call.style.textShadow = '0 6px 0 #1e2a5a, 3px 0 0 #fff, -3px 0 0 #fff, 0 3px 0 #fff, 0 -3px 0 #fff';
    SP.sfx.go();
    var order = SP.shuffle(PLAT);
    var nonce = Math.floor(Math.random() * 1e9);
    st.alive.forEach(function (id) {
      ctx.screen(id, { s: 'buttons', title: '', sub: 'Touche la bonne plateforme !', layout: 'grid', once: false, k: nonce, sel: st.where[id],
        buttons: order.map(function (p) { return { id: p.id, label: p.name, color: p.color }; }) });
    });
    var dur = Math.max(1100, 3200 - st.round * 180);
    ctx.after(dur, function () { drop(ctx); });
  }

  function drop(ctx) {
    var st = ctx.state;
    st.phase = 'drop';
    Array.prototype.forEach.call(document.querySelectorAll('.plat .pad'), function (el) {
      if (el.getAttribute('data-p') === st.target) el.classList.add('safe'); else el.classList.add('fall');
    });
    SP.sfx.whoosh();
    var fallen = st.alive.filter(function (id) { return st.where[id] !== st.target || !(SP.players[id] && SP.players[id].connected); });
    var solo = ctx.ids.length === 1;
    if (fallen.length === st.alive.length && !solo) {
      SP.toast('😵 Tout le monde est tombé ! Manche rejouée', 'var(--yellow)');
      fallen = [];
    }
    st.alive.forEach(function (id) {
      if (fallen.indexOf(id) >= 0) return;
      st.survived[id]++;
      ctx.screen(id, { s: 'msg', icon: '😎', title: 'Sauvé !', text: 'Reste concentré…', color: '#01ffc3' });
    });
    fallen.forEach(function (id) {
      st.alive = st.alive.filter(function (x) { return x !== id; });
      st.out.push(id);
      ctx.screen(id, { s: 'msg', icon: '🕳️', title: 'Tu es tombé !', text: 'C\'était ' + st.target.toUpperCase() + '.', color: '#ff3b5c', vibrate: 250 });
    });
    if (fallen.length) SP.sfx.bad(); else SP.sfx.good();
    ctx.after(SP.T(1800), function () { placeAvatars(ctx); round(ctx); });
  }

  function finish(ctx) {
    var st = ctx.state;
    var scores = {}, labels = {};
    ctx.ids.forEach(function (id) {
      var alive = st.alive.indexOf(id) >= 0;
      scores[id] = st.survived[id] + (alive ? 100 : 0);
      labels[id] = st.survived[id] + ' manches' + (alive ? ' · survivant 🏆' : '');
    });
    ctx.finish(scores, labels);
  }
})();
