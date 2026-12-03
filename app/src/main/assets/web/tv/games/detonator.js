/* Mini-jeu : DÉTONATEUR — chacun son tour appuie sur un bouton. L'un d'eux fait tout sauter ! */
(function () {
  var SP = window.SP;
  var COLORS = ['#ff2a6d', '#05d9e8', '#ffe45e', '#01ffc3', '#b967ff', '#ff9e3d', '#4d7cff', '#b6ff3b', '#ff3b5c'];

  SP.style(
    '.deto{position:absolute;inset:0}' +
    '.deto .row{position:absolute;left:0;right:0;top:330px;display:flex;justify-content:center;gap:40px}' +
    '.deto .plunger{width:170px;display:flex;flex-direction:column;align-items:center;transition:opacity .4s,transform .3s}' +
    '.deto .plunger .handle{width:110px;height:26px;border-radius:12px;background:var(--c);box-shadow:0 0 0 4px var(--c), 0 8px 0 4px rgba(20,25,70,.3);transition:transform .3s}' +
    '.deto .plunger .rod{width:16px;height:90px;background:linear-gradient(90deg,#666,#ddd,#666);transition:height .3s}' +
    '.deto .plunger .box{width:170px;height:150px;border-radius:18px;border:4px solid var(--c);background:rgba(44,67,184,.9);' +
    'box-shadow:0 0 0 4px var(--c), 0 8px 0 4px rgba(20,25,70,.3),inset 0 -6px 0 rgba(0,0,0,.15);display:flex;align-items:center;justify-content:center;font-size:70px;font-weight:900;font-style:italic}' +
    '.deto .plunger.used{opacity:.22}.deto .plunger.used .rod{height:20px}' +
    '.deto .plunger.active{transform:scale(1.08)}.deto .plunger.active .handle{animation:shake .15s infinite}' +
    '.deto .turn{position:absolute;left:0;right:0;top:150px;display:flex;justify-content:center;align-items:center;gap:24px;font-size:52px;font-weight:900}' +
    '.deto .alive{position:absolute;left:0;right:0;top:720px;display:flex;justify-content:center;gap:26px}' +
    '.deto .alive .p{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:26px;font-weight:800;transition:opacity .4s}' +
    '.deto .alive .p.out{opacity:.25;filter:grayscale(1)}.deto .alive .p.now .avatar{transform:scale(1.2)}' +
    '.deto .boom{position:absolute;inset:0;background:radial-gradient(circle,#fff,#ffe45e 20%,#ff2a6d 45%,transparent 70%);animation:boom 1s ease-out forwards;pointer-events:none}' +
    '@keyframes boom{0%{opacity:1;transform:scale(.2)}100%{opacity:0;transform:scale(2.2)}}'
  );

  var game = SP.games.detonator = {
    id: 'detonator', name: 'Détonateur', icon: '🧨', color: '#ff3b5c', minPlayers: 2,
    rules: ['Chacun son tour, choisis un détonateur sur ton téléphone', 'Un seul est piégé… et il fait tout sauter !', 'Le dernier survivant gagne'],
    phoneRules: 'Quand c\'est ton tour, choisis un détonateur. Croise les doigts !',

    start: function (ctx) {
      var st = ctx.state;
      st.alive = SP.shuffle(ctx.ids);
      st.out = [];          // ordre d'élimination
      st.turn = 0;
      st.round = 0;
      newRound(ctx);
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (d.t !== 'btn' || st.phase !== 'pick' || id !== st.current || d.k !== st.nonce) return;
      var b = parseInt(d.id, 10);
      if (st.used[b] || !(b >= 0 && b < st.count)) return;
      press(ctx, b);
    },

    onLeave: function (ctx, id) {
      var st = ctx.state;
      if (st.phase === 'pick' && id === st.current) {
        ctx.cancel(st.timer);
        press(ctx, randomFree(st));
      }
    }
  };

  function randomFree(st) {
    var free = [];
    for (var i = 0; i < st.count; i++) if (!st.used[i]) free.push(i);
    return SP.pick(free);
  }

  function render(ctx) {
    var st = ctx.state;
    var html = '<div class="deto"><div class="g-head" style="--c:' + game.color + '"><div class="tag">Manche ' + st.round + '</div>' + SP.timerHtml() + '</div>' +
      '<div class="turn"></div><div class="row">';
    for (var i = 0; i < st.count; i++) {
      html += '<div class="plunger" data-b="' + i + '" style="--c:' + COLORS[i] + '"><div class="handle"></div><div class="rod"></div><div class="box">' + (i + 1) + '</div></div>';
    }
    html += '</div><div class="alive">' + ctx.ids.map(function (id) {
      var p = SP.players[id];
      return '<div class="p' + (st.alive.indexOf(id) < 0 ? ' out' : '') + '" data-id="' + id + '">' + SP.avatarHtml(p, 80) + SP.esc(p.name) + '</div>';
    }).join('') + '</div></div>';
    SP.view().innerHTML = html;
  }

  function newRound(ctx) {
    var st = ctx.state;
    if (st.alive.length <= 1) return finish(ctx);
    st.round++;
    st.count = st.alive.length + 1;
    st.bomb = Math.floor(Math.random() * st.count);
    st.used = {};
    st.order = st.alive.slice(st.turn % st.alive.length).concat(st.alive.slice(0, st.turn % st.alive.length));
    st.idx = 0;
    render(ctx);
    SP.sfx.whoosh();
    ctx.after(SP.T(1200), function () { nextTurn(ctx); });
  }

  function nextTurn(ctx) {
    var st = ctx.state;
    // Saute les joueurs déconnectés
    while (st.idx < st.order.length && !(SP.players[st.order[st.idx]] && SP.players[st.order[st.idx]].connected)) st.idx++;
    if (st.idx >= st.order.length) {
      // Tout le monde a joué sans explosion : nouvelle manche
      SP.toast('😅 Personne n\'a sauté ! On recommence…', 'var(--yellow)');
      st.turn++;
      return ctx.after(SP.T(1500), function () { newRound(ctx); });
    }
    st.current = st.order[st.idx];
    st.phase = 'pick';
    st.nonce = Math.floor(Math.random() * 1e9);
    var p = SP.players[st.current];
    SP.$('.deto .turn').innerHTML = 'Au tour de ' + SP.avatarHtml(p, 70) + SP.nameHtml(p);
    Array.prototype.forEach.call(document.querySelectorAll('.deto .alive .p'), function (el) {
      el.classList.toggle('now', el.getAttribute('data-id') === st.current);
    });
    var buttons = [];
    for (var i = 0; i < st.count; i++) if (!st.used[i]) buttons.push({ id: String(i), label: String(i + 1), color: COLORS[i] });
    ctx.screen(st.current, { s: 'buttons', title: 'À toi !', sub: 'Choisis un détonateur…', buttons: buttons, layout: 'grid', once: true, k: st.nonce, vibrate: 150 });
    ctx.ids.forEach(function (id) {
      if (id !== st.current) {
        var out = st.alive.indexOf(id) < 0;
        ctx.screen(id, { s: 'msg', icon: out ? '👻' : '😬', title: out ? 'Éliminé' : 'Attends…', text: 'C\'est au tour de ' + p.name + '.', color: '#ff3b5c' });
      }
    });
    var left = 8;
    var tEl = SP.$('.timer span'); tEl.textContent = left;
    ctx.cancel(st.ticker);
    st.ticker = ctx.every(SP.T(1000), function () { left--; tEl.textContent = Math.max(0, left); if (left <= 3) SP.sfx.tick(left <= 1); });
    st.timer = ctx.after(SP.T(8000), function () { press(ctx, randomFree(st)); });
  }

  function press(ctx, b) {
    var st = ctx.state;
    if (st.phase !== 'pick') return;
    st.phase = 'suspense';
    ctx.cancel(st.timer); ctx.cancel(st.ticker);
    st.used[b] = true;
    var el = SP.$('.deto .plunger[data-b="' + b + '"]');
    if (el) el.classList.add('active');
    SP.sfx.tick(true);
    var who = st.current;
    ctx.after(SP.T(1300), function () {
      if (el) { el.classList.remove('active'); el.classList.add('used'); }
      if (b === st.bomb) {
        SP.sfx.boom();
        SP.$('.deto').insertAdjacentHTML('beforeend', '<div class="boom"></div>');
        SP.flash('BOUM !', 'var(--orange)', 1300);
        st.alive = st.alive.filter(function (x) { return x !== who; });
        st.out.push(who);
        var pe = SP.$('.deto .alive .p[data-id="' + who + '"]'); if (pe) pe.classList.add('out');
        ctx.screen(who, { s: 'msg', icon: '💥', title: 'BOUM !', text: 'Tu as trouvé le détonateur piégé…', color: '#ff3b5c', vibrate: [300, 100, 300] });
        st.turn++;
        ctx.after(SP.T(2600), function () { newRound(ctx); });
      } else {
        SP.sfx.select();
        ctx.screen(who, { s: 'msg', icon: '😮‍💨', title: 'Ouf !', text: 'Rien ne s\'est passé…', color: '#01ffc3' });
        st.idx++;
        ctx.after(SP.T(700), function () { nextTurn(ctx); });
      }
    });
  }

  function finish(ctx) {
    var st = ctx.state;
    var scores = {}, labels = {};
    st.out.forEach(function (id, i) { scores[id] = i; labels[id] = 'Éliminé ' + (st.out.length - i + st.alive.length) + 'e'; });
    st.alive.forEach(function (id) { scores[id] = 100; labels[id] = 'Survivant ! 🏆'; });
    ctx.ids.forEach(function (id) { if (scores[id] == null) { scores[id] = -1; labels[id] = '—'; } });
    ctx.finish(scores, labels);
  }
})();
