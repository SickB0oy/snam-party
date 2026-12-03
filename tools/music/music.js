/* Snam Party — générateur de la musique : électro « French touch » saturée et funky
 * (basse distordue qui pompe, accords coups de poing, claps géants, chœurs, montées filtrées).
 * Sert uniquement à fabriquer app/src/main/assets/web/shared/music.ogg (voir render_loop.py).
 */
(function (root) {
  var BPM = 120;
  var STEP = 60 / BPM / 4;

  // La mineur : Am – F – G – Em (décalages par rapport à La)
  var SHIFT = [0, -4, -2, -5];
  var TRIADS = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]];
  // Riff de basse funky (pas, note, durée en pas) sur une mesure, en La
  var RIFF = [[0, 45, 2], [3, 57, 1], [4, 45, 2], [6, 55, 1], [7, 45, 1], [8, 45, 2], [11, 57, 1], [12, 48, 2], [14, 50, 1], [15, 52, 1]];
  var STABS = [0, 3, 6, 10, 12];
  var SECTIONS = ['intro', 'A', 'B', 'A2', 'break', 'B2'];

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function create(ac, out, opts) {
    opts = opts || {};
    var master = ac.createGain(); master.gain.value = 0.8;
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.08; comp.knee.value = 4;
    master.connect(comp); comp.connect(out);

    // Sidechain : basse, accords, nappes « pompent » à chaque grosse caisse
    var pump = ac.createGain(); pump.connect(master);
    function bus(dest, v) { var g = ac.createGain(); g.gain.value = v; g.connect(dest); return g; }
    var drums = bus(master, 0.9);
    var bassOut = bus(pump, 0.5), stabOut = bus(pump, 0.3), leadOut = bus(pump, 0.2), padOut = bus(pump, 0.22);

    function shaper(amount) {
      var w = ac.createWaveShaper(), c = new Float32Array(2048);
      for (var i = 0; i < 2048; i++) { var x = i / 1024 - 1; c[i] = Math.tanh(amount * x) / Math.tanh(amount); }
      w.curve = c; w.oversample = '2x'; return w;
    }
    // Chaîne de la basse : saturation forte + filtre global automatisé (montées)
    var bassDrive = shaper(9);
    var bassFilter = ac.createBiquadFilter(); bassFilter.type = 'lowpass'; bassFilter.Q.value = 7; bassFilter.frequency.value = 2200;
    bassDrive.connect(bassFilter); bassFilter.connect(bassOut);
    var stabDrive = shaper(5);
    var stabFilter = ac.createBiquadFilter(); stabFilter.type = 'lowpass'; stabFilter.Q.value = 3; stabFilter.frequency.value = 3500;
    stabDrive.connect(stabFilter); stabFilter.connect(stabOut);
    var leadDrive = shaper(4); leadDrive.connect(leadOut);

    var len = Math.floor(ac.sampleRate * 2.2);
    var ir = ac.createBuffer(2, len, ac.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = ir.getChannelData(ch); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    var rev = ac.createConvolver(); rev.buffer = ir;
    var revG = ac.createGain(); revG.gain.value = 0.28; rev.connect(revG); revG.connect(master);
    function send(n, a) { var g = ac.createGain(); g.gain.value = a; n.connect(g); g.connect(rev); }
    send(padOut, 0.6); send(leadOut, 0.3); send(stabOut, 0.15);
    var clapBus = bus(drums, 1); send(clapBus, 0.4);

    var noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    var nd = noise.getChannelData(0); for (i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    function env(g, t, a, peak, dec) {
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
    }
    function noiseHit(t, dur, type, freq, vol, dest, q) {
      var n = ac.createBufferSource(); n.buffer = noise;
      var f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
      var g = ac.createGain(); env(g, t, 0.001, vol, dur);
      n.connect(f); f.connect(g); g.connect(dest || drums); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.05);
    }

    function kick(t) {
      var o = ac.createOscillator(), g = ac.createGain(), sh = shaper(3);
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
      env(g, t, 0.002, 1, 0.3); o.connect(sh); sh.connect(g); g.connect(drums); o.start(t); o.stop(t + 0.35);
      noiseHit(t, 0.012, 'highpass', 4000, 0.4);
      pump.gain.cancelScheduledValues(t);
      pump.gain.setValueAtTime(0.18, t);
      pump.gain.linearRampToValueAtTime(1, t + STEP * 3);
    }
    function clap(t, v) {
      [0, 0.009, 0.019, 0.03].forEach(function (o) { noiseHit(t + o, 0.06, 'bandpass', 1300, v, clapBus, 1.4); });
      noiseHit(t, 0.3, 'bandpass', 1000, v * 0.55, clapBus, 0.8);
    }
    function hat(t, v, open) { noiseHit(t, open ? 0.2 : 0.03, 'highpass', open ? 7000 : 9000, v); }
    function crash(t) { noiseHit(t, 1.8, 'highpass', 5000, 0.22); }
    function riser(t, dur) {
      var n = ac.createBufferSource(); n.buffer = noise; n.loop = true;
      var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
      f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(9000, t + dur);
      var g = ac.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.3, t + dur);
      n.connect(f); f.connect(g); g.connect(drums); g.connect(rev); n.start(t); n.stop(t + dur + 0.02);
    }

    function bassNote(t, m, dur) {
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.004);
      g.gain.setValueAtTime(0.6, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      [-12, 0, 11].forEach(function (c, k) {
        var o = ac.createOscillator(); o.type = k === 1 ? 'square' : 'sawtooth';
        o.frequency.value = mtof(m); o.detune.value = c; o.connect(g); o.start(t); o.stop(t + dur + 0.02);
      });
      var sub = ac.createOscillator(); sub.frequency.value = mtof(m - 12);
      var sg = ac.createGain(); env(sg, t, 0.004, 0.5, dur); sub.connect(sg); sg.connect(bassOut); sub.start(t); sub.stop(t + dur + 0.02);
      g.connect(bassDrive);
    }
    function stab(t, notes) {
      var g = ac.createGain(); env(g, t, 0.003, 0.35, 0.16);
      notes.concat([notes[0] + 12]).forEach(function (m) {
        [-9, 9].forEach(function (c) {
          var o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = c;
          o.connect(g); o.start(t); o.stop(t + 0.2);
        });
      });
      g.connect(stabDrive);
    }
    function leadNote(t, m, dur) {
      var g = ac.createGain(); env(g, t, 0.005, 0.4, dur);
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5;
      f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(900, t + dur);
      var o = ac.createOscillator(); o.type = 'square'; o.frequency.value = mtof(m);
      var o2 = ac.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = mtof(m + 12); o2.detune.value = 6;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(leadDrive);
      o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
    }
    function choir(t, notes, dur) { // nappe « chœur » : scies filtrées en formants (voyelle « a »)
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.35, t + 0.5);
      g.gain.setValueAtTime(0.35, t + dur - 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.3);
      var f1 = ac.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 800; f1.Q.value = 6;
      var f2 = ac.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1150; f2.Q.value = 6;
      notes.forEach(function (m) {
        [-7, 0, 7].forEach(function (c) {
          var o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = c;
          o.connect(f1); o.connect(f2); o.start(t); o.stop(t + dur + 0.4);
        });
      });
      f1.connect(g); f2.connect(g); g.connect(padOut);
    }

    function sectionOf(bar) {
      var idx = Math.floor(bar / 8);
      if (idx >= SECTIONS.length) idx = 1 + (idx - 1) % (SECTIONS.length - 1);
      return SECTIONS[idx];
    }

    var step = (opts.startBar || 0) * 16;
    var nextTime = ac.currentTime + 0.02;

    function scheduleStep(n, t) {
      var bar = Math.floor(n / 16), s = n % 16, bi = bar % 8;
      var sec = sectionOf(bar), nextSec = sectionOf(bar + 1);
      var ci = bar % 4;
      var shift = SHIFT[ci], triad = TRIADS[ci];
      var full = sec !== 'intro' && sec !== 'break';
      var isB = sec === 'B' || sec === 'B2';

      // Filtre de basse : s'ouvre pendant l'intro, se referme dans le pont
      if (s === 0) {
        var cut = sec === 'intro' ? 300 + bi * 260 : sec === 'break' ? 500 : 2400;
        bassFilter.frequency.setTargetAtTime(cut, t, 0.3);
      }

      // Batterie
      if (full || (sec === 'intro' && bi >= 2)) {
        if (s % 4 === 0) kick(t);
        if (s % 4 === 2) hat(t, 0.16, true);
        hat(t, s % 2 ? 0.06 : 0.1, false);
      }
      if (full && (s === 4 || s === 12)) clap(t, 0.6);
      if (full && bi === 7 && s >= 8 && s % 2 === 0 && nextSec !== sec) clap(t, 0.25 + (s - 8) * 0.04);
      if (full && bi === 0 && s === 0) crash(t);
      if (sec === 'break' && bi === 6 && s === 0) riser(t, STEP * 32);
      if (sec === 'intro' && bi === 7 && s === 0) riser(t, STEP * 16);

      // Basse funky saturée
      if (sec !== 'break') {
        RIFF.forEach(function (r) { if (r[0] === s) bassNote(t, r[1] + shift, r[2] * STEP * 0.95); });
      } else if (s === 0 || s === 8) bassNote(t, 33 + 12 + shift, STEP * 7);

      // Accords « coups de poing »
      if (full && STABS.indexOf(s) >= 0 && (isB || s !== 3)) stab(t, triad);

      // Lead arpégé dans les refrains
      if (isB && s % 2 === 0) {
        var arp = [0, 1, 2, 1, 2, 0, 2, 1];
        leadNote(t, triad[arp[(s / 2) % 8]] + 12 + (bi >= 4 ? 12 : 0), STEP * 1.8);
      }
      // Chœurs : pont + refrains
      if (s === 0 && (sec === 'break' || isB)) choir(t, triad, STEP * 16);
    }

    return {
      scheduleUntil: function (until) {
        while (nextTime < until) { scheduleStep(step, nextTime); step++; nextTime += STEP; }
      },
      setMood: function () { }
    };
  }

  root.SPMusic = { create: create, BPM: BPM };
})(window);
