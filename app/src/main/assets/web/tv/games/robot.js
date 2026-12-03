/* Mini-jeu : LE ROBOT A DIT — lève le bon drapeau, vite ! Le robot essaie de te piéger. */
(function () {
  var SP = window.SP;
  var MAX_ORDERS = 14;
  var LIVES = 2;
  var FLAGS = { L: { name: 'ROUGE', color: '#ff4d5e' }, R: { name: 'BLEU', color: '#3d8bff' } };

  SP.style(
    '.robot{position:absolute;inset:0}' +
    '.robot .bot{position:absolute;left:50%;top:170px;width:600px;margin-left:-300px;height:420px}' +
    '.robot .bot .face{position:absolute;left:200px;top:40px;font-size:200px;line-height:1}' +
    '.robot .flag{position:absolute;top:120px;width:200px;height:260px;transform-origin:50% 100%;transition:transform .18s}' +
    '.robot .flag .pole{position:absolute;left:96px;bottom:0;width:8px;height:240px;background:#ddd}' +
    '.robot .flag .cloth{position:absolute;left:104px;top:20px;width:110px;height:80px;background:var(--c);box-shadow:0 0 0 4px var(--c), 0 8px 0 4px rgba(20,25,70,.3)}' +
    '.robot .flag.L{left:0;transform:rotate(-55deg)}.robot .flag.R{right:0;transform:rotate(55deg)}' +
    '.robot .flag.up{transform:rotate(0)}' +
    '.robot .order{position:absolute;left:0;right:0;top:620px;text-align:center;font-size:96px}' +
    '.robot .players{position:absolute;left:0;right:0;top:770px;display:flex;justify-content:center;gap:26px}' +
    '.robot .players .p{display:flex;flex-direction:column;align-items:center;font-size:24px;font-weight:800;gap:4px;transition:opacity .4s}' +
    '.robot .players .p.out{opacity:.2;filter:grayscale(1)}' +
    '.robot .players .p.ok .avatar{box-shadow:0 0 30px #01ffc3;border-color:#01ffc3}' +
    '.robot .players .p.ko .avatar{box-shadow:0 0 30px #ff3b5c;border-color:#ff3b5c}'
  );

  var game = SP.games.robot = {
    id: 'robot', name: 'Le Robot a dit', icon: '🤖', color: '#05d9e8', minPlayers: 1,
    rules: ['Le robot donne un ordre : « ROUGE ! », « BLEU ! » ou « PAS ROUGE ! »', 'Touche le bon drapeau sur ton téléphone avant la fin du temps',
      'Attention : le robot lève parfois le mauvais drapeau pour te piéger ! ' + LIVES + ' vies.'],
    phoneRules: 'Écoute l\'ordre affiché sur la TV (pas ce que fait le robot !) et touche le bon drapeau.',

    start: function (ctx) {
      var st = ctx.state;
      st.lives = {}; st.survived = {};
      ctx.ids.forEach(function (id) { st.lives[id] = LIVES; st.survived[id] = 0; });
      st.n = 0;
      SP.view().innerHTML =
        '<div class="robot"><div class="g-head" style="--c:' + game.color + '"><div class="tag">Ordre <span class="num">0</span> / ' + MAX_ORDERS + '</div><div></div></div>' +
        '<div class="bot"><div class="flag L" style="--c:' + FLAGS.L.color + '"><div class="pole"></div><div class="cloth"></div></div>' +
        '<div class="face">🤖</div>' +
        '<div class="flag R" style="--c:' + FLAGS.R.color + '"><div class="pole"></div><div class="cloth"></div></div></div>' +
        '<div class="order title-font neon" style="--c:var(--purple)">PRÊTS ?</div>' +
        '<div class="players">' + ctx.players().map(function (p) {
          return '<div class="p" data-id="' + p.id + '">' + SP.avatarHtml(p, 76) + '<span>' + SP.esc(p.name) + '</span><span class="lv">' + hearts(LIVES) + '</span></div>';
        }).join('') + '</div></div>';
      ctx.after(SP.T(1500), function () { order(ctx); });
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (d.t !== 'btn' || st.phase !== 'order' || d.k !== st.nonce || st.answers[id] || st.lives[id] <= 0) return;
      if (d.id !== 'L' && d.id !== 'R') return;
      st.answers[id] = d.id;
      var alive = aliveIds(ctx);
      if (alive.every(function (x) { return st.answers[x]; })) { ctx.cancel(st.timer); resolve(ctx); }
    },

    onLeave: function (ctx) {
      var st = ctx.state;
      if (st.phase !== 'order') return;
      var alive = aliveIds(ctx);
      if (alive.length && alive.every(function (x) { return st.answers[x]; })) { ctx.cancel(st.timer); resolve(ctx); }
    }
  };

  function hearts(n) { return new Array(n + 1).join('❤️') || '💀'; }
  function aliveIds(ctx) {
    var st = ctx.state;
    return ctx.connectedIds().filter(function (id) { return st.lives[id] > 0; });
  }

  function order(ctx) {
    var st = ctx.state;
    var alive = ctx.ids.filter(function (id) { return st.lives[id] > 0; });
    if (st.n >= MAX_ORDERS || alive.length === 0 || (ctx.ids.length > 1 && alive.length <= 1)) return finish(ctx);
    st.n++;
    st.phase = 'order';
    st.answers = {};
    st.nonce = Math.floor(Math.random() * 1e9);
    var side = Math.random() < 0.5 ? 'L' : 'R';
    var negate = st.n > 3 && Math.random() < 0.35;
    st.good = negate ? (side === 'L' ? 'R' : 'L') : side;
    var text = (negate ? 'PAS ' : '') + FLAGS[side].name + ' !';
    // Le robot lève un drapeau : parfois le bon, parfois un piège
    var shown = Math.random() < (st.n > 2 ? 0.6 : 0.85) ? st.good : (st.good === 'L' ? 'R' : 'L');
    SP.$('.robot .num').textContent = st.n;
    Array.prototype.forEach.call(document.querySelectorAll('.robot .players .p'), function (el) { el.classList.remove('ok', 'ko'); });
    SP.$('.robot .flag.L').classList.toggle('up', shown === 'L');
    SP.$('.robot .flag.R').classList.toggle('up', shown === 'R');
    var o = SP.$('.robot .order');
    o.textContent = text;
    o.style.setProperty('--c', negate ? 'var(--yellow)' : FLAGS[side].color);
    SP.sfx.go();
    ctx.ids.forEach(function (id) {
      if (st.lives[id] > 0) ctx.screen(id, {
        s: 'buttons', title: '', sub: '', layout: 'row', once: true, k: st.nonce,
        buttons: [{ id: 'L', label: 'ROUGE', icon: '🚩', color: FLAGS.L.color }, { id: 'R', label: 'BLEU', icon: '🏳️', color: FLAGS.R.color }]
      });
    });
    var window_ = Math.max(1000, 2600 - st.n * 110);
    st.timer = ctx.after(window_, function () { resolve(ctx); });
  }

  function resolve(ctx) {
    var st = ctx.state;
    if (st.phase !== 'order') return;
    st.phase = 'resolve';
    SP.$('.robot .flag.L').classList.toggle('up', st.good === 'L');
    SP.$('.robot .flag.R').classList.toggle('up', st.good === 'R');
    var anyKo = false;
    ctx.ids.forEach(function (id) {
      if (st.lives[id] <= 0) return;
      var el = SP.$('.robot .players .p[data-id="' + id + '"]');
      if (st.answers[id] === st.good) {
        st.survived[id]++;
        if (el) el.classList.add('ok');
        ctx.screen(id, { s: 'msg', icon: '✅', title: 'Bien !', text: 'Prépare-toi pour le prochain ordre…', color: '#01ffc3' });
      } else {
        anyKo = true;
        st.lives[id]--;
        if (el) { el.classList.add('ko'); el.querySelector('.lv').textContent = hearts(st.lives[id]); if (st.lives[id] <= 0) el.classList.add('out'); }
        ctx.screen(id, {
          s: 'msg', icon: st.lives[id] > 0 ? '💔' : '💀', title: st.answers[id] ? 'Raté !' : 'Trop lent !',
          text: st.lives[id] > 0 ? 'Il te reste ' + st.lives[id] + ' vie.' : 'Tu es éliminé…', color: '#ff3b5c', vibrate: 200
        });
      }
    });
    if (anyKo) SP.sfx.bad(); else SP.sfx.good();
    ctx.after(SP.T(1700), function () { order(ctx); });
  }

  function finish(ctx) {
    var st = ctx.state;
    var scores = {}, labels = {};
    ctx.ids.forEach(function (id) {
      scores[id] = st.survived[id] * 10 + st.lives[id];
      labels[id] = st.survived[id] + ' ordres réussis' + (st.lives[id] > 0 ? ' · ' + hearts(st.lives[id]) : '');
    });
    ctx.finish(scores, labels);
  }
})();
