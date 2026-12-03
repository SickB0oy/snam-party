/* Mini-jeu : BOMBE NÉON (patate chaude) — débarrasse-toi de la bombe avant qu'elle explose ! */
(function () {
  var SP = window.SP;
  var ROUNDS = 3;
  var CX = 960, CY = 470, RX = 640, RY = 300;

  SP.style(
    '.bomb{position:absolute;inset:0}' +
    '.bomb .seat{position:absolute;width:200px;margin-left:-100px;margin-top:-90px;text-align:center;transition:transform .25s}' +
    '.bomb .seat .n{font-size:28px;font-weight:800;margin-top:6px}' +
    '.bomb .seat .x{font-size:26px;min-height:32px}' +
    '.bomb .seat.hot{transform:scale(1.18)}' +
    '.bomb .seat.hot .avatar{border-color:#ff3b5c;box-shadow:0 0 40px #ff3b5c,inset 0 0 20px #ff3b5c;animation:shake .25s infinite}' +
    '.bomb .seat.off{opacity:.3}' +
    '.bomb .bombi{position:absolute;left:0;top:0;font-size:120px;margin:-150px 0 0 -60px;transition:transform .35s cubic-bezier(.3,1.4,.5,1);filter:drop-shadow(0 0 24px #ff2a6d)}' +
    '.bomb .bombi .spark{position:absolute;right:-6px;top:-12px;font-size:46px;animation:flicker .3s infinite}' +
    '.bomb .center{position:absolute;left:50%;top:' + CY + 'px;transform:translate(-50%,-50%);text-align:center;font-size:40px;font-weight:800;opacity:.9}' +
    '.bomb .boom{position:absolute;inset:0;background:radial-gradient(circle,#fff,#ffe45e 20%,#ff2a6d 45%,transparent 70%);animation:boom 1s ease-out forwards;pointer-events:none}' +
    '@keyframes boom{0%{opacity:1;transform:scale(.2)}100%{opacity:0;transform:scale(2.2)}}'
  );

  var game = SP.games.bomb = {
    id: 'bomb', name: 'Bombe surprise', icon: '💣', color: '#ff2a6d', minPlayers: 2,
    rules: ['Si la bombe arrive sur ton téléphone : tape dessus le nombre de fois indiqué', 'Elle part alors chez un autre joueur au hasard',
      'Celui qui l\'a quand elle explose perd la manche · ' + ROUNDS + ' manches'],
    phoneRules: 'Si tu reçois la bombe, tape dessus vite pour la refiler à quelqu\'un d\'autre !',

    start: function (ctx) {
      var st = ctx.state;
      st.expl = {}; st.hold = {};
      ctx.ids.forEach(function (id) { st.expl[id] = 0; st.hold[id] = 0; });
      st.round = 0;
      var n = ctx.ids.length;
      var seats = ctx.players().map(function (p, i) {
        var a = -Math.PI / 2 + i * 2 * Math.PI / n;
        var x = CX + RX * Math.cos(a), y = CY + RY * Math.sin(a);
        st['pos_' + p.id] = [x, y];
        return '<div class="seat" data-id="' + p.id + '" style="left:' + x + 'px;top:' + y + 'px">' + SP.avatarHtml(p, 110) +
          '<div class="n" style="color:' + p.color + '">' + SP.esc(p.name) + '</div><div class="x"></div></div>';
      }).join('');
      SP.view().innerHTML =
        '<div class="bomb"><div class="g-head" style="--c:' + game.color + '"><div class="tag">Manche <span class="rnum">1</span> / ' + ROUNDS + '</div><div></div></div>' +
        '<div class="center">🔥 Ne garde pas la bombe ! 🔥</div>' + seats +
        '<div class="bombi" style="transform:translate(' + CX + 'px,' + (CY + 60) + 'px)">💣<span class="spark">✨</span></div></div>';
      ctx.after(SP.T(1200), function () { round(ctx); });
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (st.phase !== 'live' || d.t !== 'pass' || id !== st.holder || d.k !== st.nonce) return;
      SP.sfx.whoosh();
      passBomb(ctx, id);
    },

    onLeave: function (ctx, id) {
      var st = ctx.state;
      var seat = SP.$('.bomb .seat[data-id="' + id + '"]');
      if (seat) seat.classList.add('off');
      if (st.phase === 'live' && id === st.holder) passBomb(ctx, id);
    },
    onBack: function (ctx, id) {
      var seat = SP.$('.bomb .seat[data-id="' + id + '"]');
      if (seat) seat.classList.remove('off');
    },
    cleanup: function (ctx) { clearTimeout(ctx.state.tickTimer); }
  };

  function round(ctx) {
    var st = ctx.state;
    st.round++;
    if (st.round > ROUNDS) {
      var scores = {}, labels = {};
      ctx.ids.forEach(function (id) {
        scores[id] = -st.expl[id] * 1000000 - st.hold[id];
        labels[id] = st.expl[id] + ' 💥 · ' + (st.hold[id] / 1000).toFixed(1) + ' s avec la bombe';
      });
      return ctx.finish(scores, labels);
    }
    var alive = ctx.connectedIds();
    if (alive.length < 2) { st.round = ROUNDS; return round(ctx); }
    SP.$('.bomb .rnum').textContent = st.round;
    st.phase = 'live';
    st.prev = null;
    st.fuse = SP.T(Math.round(SP.rand(16000, 30000)));
    st.start = Date.now();
    st.holder = null;
    giveTo(ctx, SP.pick(alive));
    tick(ctx);
    st.boomTimer = ctx.after(st.fuse, function () { explode(ctx); });
  }

  function tick(ctx) {
    var st = ctx.state;
    if (!ctx.alive || st.phase !== 'live') return;
    var frac = Math.min(1, (Date.now() - st.start) / st.fuse);
    SP.sfx.tick(frac > 0.75);
    st.tickTimer = setTimeout(function () { tick(ctx); }, Math.max(120, 650 - frac * 530));
  }

  function giveTo(ctx, id) {
    var st = ctx.state;
    var now = Date.now();
    if (st.holder) {
      st.hold[st.holder] += now - st.since;
      st.prev = st.holder;
      var oldSeat = SP.$('.bomb .seat[data-id="' + st.holder + '"]');
      if (oldSeat) oldSeat.classList.remove('hot');
      ctx.screen(st.holder, { s: 'msg', icon: '😮‍💨', title: 'Ouf !', text: 'Bombe refilée… pour l\'instant.', color: '#01ffc3' });
    }
    var center = SP.$('.bomb .center'); if (center) center.style.opacity = '0';
    st.holder = id;
    st.since = now;
    st.nonce = Math.floor(Math.random() * 1e9);
    var pos = st['pos_' + id];
    var bombi = SP.$('.bomb .bombi');
    if (pos && bombi) bombi.style.transform = 'translate(' + pos[0] + 'px,' + pos[1] + 'px)';
    var seat = SP.$('.bomb .seat[data-id="' + id + '"]');
    if (seat) seat.classList.add('hot');
    var need = Math.floor(SP.rand(4, 8));
    ctx.screen(id, { s: 'bomb', need: need, k: st.nonce });
    ctx.ids.forEach(function (x) {
      if (x !== id && x !== st.prev) ctx.screen(x, { s: 'msg', icon: '😬', title: 'Tranquille…', text: SP.players[id].name + ' a la bombe ! Ça peut tomber sur toi.', color: '#ff2a6d' });
    });
  }

  function passBomb(ctx, from) {
    var st = ctx.state;
    var cands = ctx.connectedIds().filter(function (x) { return x !== from; });
    if (cands.length === 0) return;
    if (cands.length > 1 && st.prev && cands.indexOf(st.prev) >= 0 && Math.random() < 0.6) {
      cands = cands.filter(function (x) { return x !== st.prev; });
    }
    giveTo(ctx, SP.pick(cands));
  }

  function explode(ctx) {
    var st = ctx.state;
    if (st.phase !== 'live') return;
    st.phase = 'boom';
    clearTimeout(st.tickTimer);
    var id = st.holder;
    st.hold[id] += Date.now() - st.since;
    st.expl[id]++;
    SP.sfx.boom();
    var root = SP.$('.bomb');
    root.insertAdjacentHTML('beforeend', '<div class="boom"></div>');
    var bombi = SP.$('.bomb .bombi');
    if (bombi) bombi.style.opacity = '0';
    var seat = SP.$('.bomb .seat[data-id="' + id + '"]');
    if (seat) { seat.classList.remove('hot'); seat.querySelector('.x').textContent = new Array(st.expl[id] + 1).join('💥'); }
    var p = SP.players[id];
    SP.flash('BOUM !', 'var(--orange)', 1400);
    SP.toast('💥 ' + SP.nameHtml(p) + ' a explosé !', 'var(--red)');
    ctx.screenAll(function (pl) {
      if (pl.id === id) return { s: 'msg', icon: '💥', title: 'BOUM !', text: 'La bombe t\'a explosé dans les mains…', color: '#ff3b5c', vibrate: [300, 100, 300] };
      return { s: 'msg', icon: '😅', title: 'Survécu !', text: p.name + ' a explosé.', color: '#01ffc3' };
    });
    ctx.after(SP.T(3500), function () {
      var b = SP.$('.bomb .boom'); if (b) b.remove();
      if (bombi) { bombi.style.opacity = '1'; bombi.style.transform = 'translate(' + CX + 'px,' + (CY + 60) + 'px)'; }
      round(ctx);
    });
  }
})();
