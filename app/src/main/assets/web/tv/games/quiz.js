/* Mini-jeu : QUIZ NÉON — 4 réponses, plus on répond vite et juste, plus on marque. */
(function () {
  var SP = window.SP;
  var QUESTIONS = 7;
  var SHAPES = ['▲', '◆', '●', '■'];
  var COLORS = ['#ff2a6d', '#05d9e8', '#ffe45e', '#01ffc3'];

  SP.style(
    '.quiz{position:absolute;inset:0}' +
    '.quiz .q-text{position:absolute;left:120px;right:120px;top:170px;height:250px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:62px;font-weight:800;line-height:1.2}' +
    '.quiz .q-grid{position:absolute;left:120px;right:120px;top:450px;display:grid;grid-template-columns:1fr 1fr;gap:26px}' +
    '.quiz .q-ans{position:relative;height:150px;border-radius:20px;display:flex;align-items:center;gap:26px;padding:0 34px;font-size:44px;font-weight:800;' +
    'background:rgba(14,3,38,.85);border:4px solid var(--c);box-shadow:0 0 16px var(--c),inset 0 0 20px var(--c);transition:opacity .4s,transform .4s}' +
    '.quiz .q-ans .shape{font-size:54px;color:var(--c);text-shadow:0 0 14px var(--c)}' +
    '.quiz .q-ans.dim{opacity:.22;transform:scale(.96)}' +
    '.quiz .q-ans.good{transform:scale(1.04);background:rgba(1,255,195,.14)}' +
    '.quiz .q-ans .who{position:absolute;right:16px;top:-26px;display:flex;gap:6px}' +
    '.quiz .q-ans .pts{position:absolute;right:20px;bottom:10px;font-size:30px;color:var(--yellow)}' +
    '.quiz .q-foot{position:absolute;left:0;right:0;bottom:24px}'
  );

  var game = SP.games.quiz = {
    id: 'quiz', name: 'Quiz Néon', icon: '🧠', color: '#b967ff', minPlayers: 1,
    rules: ['Une question, 4 réponses : choisis sur ton téléphone', 'Plus tu réponds vite, plus tu gagnes de points', QUESTIONS + ' questions — pas de points pour une mauvaise réponse'],
    phoneRules: 'Lis la question sur la TV et touche la bonne réponse le plus vite possible !',

    start: function (ctx) {
      var st = ctx.state;
      var pool = SP.data.questions.length ? SP.data.questions : [{ cat: 'Bonus', q: 'Combien font 2 + 2 ?', a: ['3', '4', '5', '22'], c: 1 }];
      st.qs = SP.shuffle(pool).slice(0, QUESTIONS);
      st.i = -1;
      st.scores = {};
      ctx.ids.forEach(function (id) { st.scores[id] = 0; });
      next(ctx);
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (d.t !== 'ans' || st.phase !== 'ask' || st.answers[id] || d.q !== st.i) return;
      var c = parseInt(d.c, 10);
      if (!(c >= 0 && c < 4)) return;
      st.answers[id] = { c: c, t: Date.now() - st.t0 };
      SP.sfx.blip();
      ctx.screen(id, { s: 'msg', icon: '📨', title: 'Réponse envoyée !', text: 'Regarde la TV…', color: COLORS[c] });
      var av = SP.$('.answered [data-id="' + id + '"]');
      if (av) av.classList.remove('wait');
      var waiting = ctx.connectedIds().filter(function (x) { return !st.answers[x]; });
      if (waiting.length === 0) {
        ctx.cancel(st.timer); ctx.cancel(st.ticker);
        ctx.after(400, function () { reveal(ctx); });
      }
    },

    onLeave: function (ctx) {
      var st = ctx.state;
      if (st.phase !== 'ask') return;
      var waiting = ctx.connectedIds().filter(function (x) { return !st.answers[x]; });
      if (waiting.length === 0 && Object.keys(st.answers).length > 0) {
        ctx.cancel(st.timer); ctx.cancel(st.ticker);
        reveal(ctx);
      }
    }
  };

  function next(ctx) {
    var st = ctx.state;
    st.i++;
    if (st.i >= st.qs.length) {
      var labels = {};
      ctx.ids.forEach(function (id) { labels[id] = st.scores[id] + ' pts'; });
      return ctx.finish(st.scores, labels);
    }
    var q = st.qs[st.i];
    st.q = q;
    st.answers = {};
    st.phase = 'ask';
    st.dur = SP.T(15000);
    st.t0 = Date.now();
    var who = ctx.players().map(function (p) {
      return '<span class="wait" data-id="' + p.id + '">' + SP.avatarHtml(p, 64) + '</span>';
    }).join('');
    SP.view().innerHTML =
      '<div class="quiz" style="--c:' + game.color + '">' +
      '<div class="g-head"><div class="tag">Question ' + (st.i + 1) + ' / ' + st.qs.length + ' · ' + SP.esc(q.cat || '') + '</div>' + SP.timerHtml() + '</div>' +
      '<div class="tbar"><i style="transition-duration:' + st.dur + 'ms"></i></div>' +
      '<div class="q-text">' + SP.esc(q.q) + '</div>' +
      '<div class="q-grid">' + q.a.map(function (a, k) {
        return '<div class="q-ans" data-k="' + k + '" style="--c:' + COLORS[k] + '"><span class="shape">' + SHAPES[k] + '</span><span>' + SP.esc(a) + '</span><div class="who"></div></div>';
      }).join('') + '</div>' +
      '<div class="q-foot answered">' + who + '</div>' +
      '</div>';
    var bar = SP.$('.tbar i');
    requestAnimationFrame(function () { requestAnimationFrame(function () { bar.style.width = '0%'; }); });
    var left = Math.round(st.dur / 1000);
    var tEl = SP.$('.timer span');
    tEl.textContent = left;
    st.ticker = ctx.every(SP.T(1000), function () {
      left--;
      tEl.textContent = Math.max(0, left);
      if (left <= 5) { SP.$('.timer').classList.add('hurry'); SP.sfx.tick(left <= 2); }
    });
    st.timer = ctx.after(st.dur, function () { ctx.cancel(st.ticker); reveal(ctx); });
    SP.sfx.whoosh();
    ctx.screenAll({ s: 'quiz', q: st.i, n: st.i + 1, total: st.qs.length, text: q.q, a: q.a });
  }

  function reveal(ctx) {
    var st = ctx.state;
    if (st.phase !== 'ask') return;
    st.phase = 'reveal';
    var q = st.q;
    var boxes = document.querySelectorAll('.q-ans');
    Array.prototype.forEach.call(boxes, function (b, k) { b.classList.add(k === q.c ? 'good' : 'dim'); });
    var t = SP.$('.timer'); if (t) t.classList.remove('hurry');
    var anyGood = false;
    ctx.ids.forEach(function (id) {
      var p = SP.players[id];
      var a = st.answers[id];
      if (!p) return;
      if (a) {
        var box = boxes[a.c];
        if (box) box.querySelector('.who').insertAdjacentHTML('beforeend', SP.avatarHtml(p, 52));
      }
      if (a && a.c === q.c) {
        anyGood = true;
        var pts = Math.round((500 + 500 * Math.max(0, 1 - a.t / st.dur)) / 10) * 10;
        st.scores[id] += pts;
        ctx.screen(id, { s: 'msg', icon: '✅', title: '+' + pts, text: 'Bonne réponse ! Total : ' + st.scores[id] + ' pts', color: '#01ffc3', vibrate: 60 });
      } else if (a) {
        ctx.screen(id, { s: 'msg', icon: '❌', title: 'Raté !', text: 'C\'était : ' + q.a[q.c], color: '#ff3b5c', vibrate: [80, 60, 80] });
      } else {
        ctx.screen(id, { s: 'msg', icon: '⌛', title: 'Trop tard !', text: 'C\'était : ' + q.a[q.c], color: '#ff9e3d' });
      }
    });
    if (anyGood) SP.sfx.good(); else SP.sfx.bad();
    ctx.after(SP.T(4500), function () { next(ctx); });
  }
})();
