/* Mini-jeu : SAUTE-CORDE — saute au bon moment quand la corde laser passe sous tes pieds. Ça accélère ! */
(function () {
  var SP = window.SP;
  var W = 1800, H = 760;
  var MAX_TURNS = 40;

  SP.style(
    '.rope{position:absolute;inset:0}' +
    '.rope canvas{position:absolute;left:60px;top:130px}' +
    '.rope .info{position:absolute;left:0;right:0;top:40px;text-align:center;font-size:40px;font-weight:800}'
  );

  var game = SP.games.rope = {
    id: 'rope', name: 'Rayons laser', icon: '🔴', color: '#ff3d5a', minPlayers: 1,
    rules: ['Un laser de sécurité balaie la salle des coffres', 'Touche « SAUTE ! » sur ton téléphone juste avant qu\'il passe sous tes pieds',
      'Il accélère à chaque passage : le dernier qui ne déclenche pas l\'alarme gagne'],
    phoneRules: 'Regarde le laser sur la TV et touche SAUTE juste avant qu\'il passe en bas !',

    start: function (ctx) {
      var st = ctx.state;
      st.alive = ctx.ids.slice();
      st.out = [];
      st.jumps = {}; st.lastJump = {};
      ctx.ids.forEach(function (id) { st.jumps[id] = 0; st.lastJump[id] = -1e9; });
      st.turns = 0;
      st.period = 1700;
      SP.view().innerHTML = '<div class="rope"><div class="info">Sauts : <b class="n">0</b></div><canvas width="' + W + '" height="' + H + '"></canvas></div>';
      st.g = SP.$('.rope canvas').getContext('2d');
      st.pos = {};
      var n = ctx.ids.length, gap = Math.min(190, 1300 / Math.max(1, n));
      ctx.ids.forEach(function (id, i) { st.pos[id] = W / 2 + (i - (n - 1) / 2) * gap; });
      st.jumpAnim = {};
      ctx.screenAll({ s: 'buttons', title: 'SAUTE !', sub: 'Regarde la corde sur la TV', layout: 'one', once: false, k: 1,
        buttons: [{ id: 'jump', label: 'SAUTE !', icon: '⤴️', color: '#b6ff3b' }] });
      st.phase = 'ready';
      st.t0 = performance.now() + SP.T(2500);  // la corde est en haut à t0
      st.nextBottom = st.t0 + st.period / 2;
      loop(ctx);
    },

    onMessage: function (ctx, id, d) {
      var st = ctx.state;
      if (d.t !== 'btn' || d.id !== 'jump' || st.alive.indexOf(id) < 0) return;
      var now = performance.now();
      if (now - st.lastJump[id] < 450) return; // déjà en l'air
      st.lastJump[id] = now;
      st.jumpAnim[id] = now;
    },

    onLeave: function () { },
    cleanup: function (ctx) { ctx.state.dead = true; }
  };

  function loop(ctx) {
    var st = ctx.state;
    if (!ctx.alive || st.dead) return;
    var now = performance.now();
    // Passage de la corde en bas : vérification des sauts
    if (now >= st.nextBottom + 160 && st.phase !== 'end') {
      check(ctx, st.nextBottom);
      st.turns++;
      st.period = Math.max(780, st.period * 0.955);
      st.nextBottom += st.period;
    }
    draw(ctx, now);
    if (st.phase !== 'end') requestAnimationFrame(function () { loop(ctx); });
  }

  function ropeAngle(st, now) {
    // angle 0 = en haut, PI = en bas ; on recalcule à partir du prochain passage en bas
    var phase = 1 - (st.nextBottom - now) / st.period; // 0..1 avant le passage en bas
    return 2 * Math.PI * phase - Math.PI; // un tour complet par période, en bas quand phase = 1
  }

  function draw(ctx, now) {
    var st = ctx.state, g = st.g;
    g.clearRect(0, 0, W, H);
    var groundY = 620;
    // sol néon
    g.strokeStyle = 'rgba(30,42,90,.45)'; g.lineWidth = 4; g.shadowBlur = 0;
    g.beginPath(); g.moveTo(80, groundY + 8); g.lineTo(W - 80, groundY + 8); g.stroke();
    var a = now < st.t0 ? 0 : ropeAngle(st, now);
    var y = 330 - Math.cos(a) * 300; // en haut (30) → en bas (630)
    var depth = Math.sin(a); // >0 : devant les joueurs
    function rope() {
      g.strokeStyle = '#ff2a3d'; g.lineWidth = 7; g.shadowColor = '#ff2a3d'; g.shadowBlur = 24;
      g.beginPath(); g.moveTo(90, 330); g.quadraticCurveTo(W / 2, 2 * y - 330, W - 90, 330); g.stroke();
      g.shadowBlur = 0;
    }
    if (depth < 0) rope();
    // tourneurs
    g.font = '90px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('📡', 60, 340); g.fillText('📡', W - 60, 340);
    // joueurs
    ctx.ids.forEach(function (id) {
      var p = SP.players[id]; if (!p) return;
      var out = st.alive.indexOf(id) < 0;
      var j = st.jumpAnim[id], h = 0;
      if (j && now - j < 450) { var t = (now - j) / 450; h = Math.sin(t * Math.PI) * 150; }
      var x = st.pos[id];
      g.globalAlpha = out ? 0.2 : 1;
      g.beginPath(); g.arc(x, groundY - 60 - h, 56, 0, Math.PI * 2);
      g.fillStyle = '#1b1230'; g.fill();
      g.lineWidth = 9; g.strokeStyle = p.color; g.stroke();
      g.font = '62px sans-serif'; g.fillStyle = '#fff'; g.fillText(p.avatar, x, groundY - 56 - h);
      g.font = '900 30px Montserrat, sans-serif'; g.lineWidth = 6; g.strokeStyle = '#1e2a5a'; g.strokeText(p.name, x, groundY + 50); g.fillStyle = p.color; g.fillText(p.name, x, groundY + 50);
      g.globalAlpha = 1;
    });
    if (depth >= 0) rope();
    if (now < st.t0) {
      g.font = '110px Anton, Impact, sans-serif'; g.fillStyle = '#fff'; g.shadowColor = '#1e2a5a'; g.shadowBlur = 0; g.lineWidth = 10; g.strokeStyle = '#1e2a5a'; g.strokeText('PRÊTS…', W / 2, 200);
      g.fillText('PRÊTS…', W / 2, 200); g.shadowBlur = 0;
    }
  }

  function check(ctx, bottom) {
    var st = ctx.state;
    var failed = [];
    st.alive.forEach(function (id) {
      var p = SP.players[id];
      if (!p || !p.connected) { failed.push(id); return; }
      var dt = bottom - st.lastJump[id];           // >0 : sauté avant le passage
      var ok = dt >= -120 && dt <= 520;
      if (ok) st.jumps[id]++; else failed.push(id);
    });
    var n = SP.$('.rope .n'); if (n) n.textContent = st.turns + 1;
    if (failed.length === st.alive.length && st.alive.length > 1) {
      // Tout le monde rate en même temps : personne n'est éliminé, on continue
      SP.toast('😵 Tout le monde a raté ! On continue…', 'var(--yellow)');
      SP.sfx.bad();
    } else if (failed.length) {
      SP.sfx.bad();
      failed.forEach(function (id) {
        st.alive = st.alive.filter(function (x) { return x !== id; });
        st.out.push(id);
        var p = SP.players[id];
        if (p) SP.toast('🚨 ' + SP.nameHtml(p) + ' a déclenché l\'alarme !', 'var(--red)');
        ctx.screen(id, { s: 'msg', icon: '🚨', title: 'Alarme déclenchée !', text: st.jumps[id] + ' sauts réussis.', color: '#ff3b5c', vibrate: 250 });
      });
    } else {
      SP.sfx.tick(false);
    }
    var solo = ctx.ids.length === 1;
    if (st.alive.length === 0 || (!solo && st.alive.length <= 1) || st.turns + 1 >= MAX_TURNS) {
      st.phase = 'end';
      SP.flash('FIN !', 'var(--lime)', 1000);
      ctx.after(SP.T(1800), function () {
        var scores = {}, labels = {};
        ctx.ids.forEach(function (id) {
          scores[id] = st.jumps[id] + (st.alive.indexOf(id) >= 0 ? 1000 : 0);
          labels[id] = st.jumps[id] + ' sauts' + (st.alive.indexOf(id) >= 0 ? ' · survivant 🏆' : '');
        });
        ctx.finish(scores, labels);
      });
    }
  }
})();
