/* Snam Party — générateur de la musique du jeu : instru trap / hip-hop « Miami by night ».
 * Sert uniquement à fabriquer app/src/main/assets/web/shared/music.ogg (voir render_loop.py) :
 * l'app joue ensuite ce fichier en boucle, sans aucun calcul pendant le jeu.
 */
(function (root) {
  var BPM = 140;
  var STEP = 60 / BPM / 4;

  // Do mineur : Cm – Ab – Eb – Bb
  var PROG = [
    { root: 36, chord: [60, 63, 67] },
    { root: 32, chord: [60, 63, 68] },
    { root: 39, chord: [58, 63, 67] },
    { root: 34, chord: [58, 62, 65] }
  ];
  // Motif de cloches (pas, note) sur 2 mesures
  var BELLS = [
    [[0, 72], [3, 75], [6, 79], [8, 77], [10, 75], [12, 72], [14, 70]],
    [[0, 72], [3, 75], [6, 80], [8, 79], [11, 75], [14, 77]]
  ];
  var BELLS_B = [
    [[0, 84], [2, 82], [4, 79], [6, 75], [8, 77], [11, 79], [14, 82]],
    [[0, 80], [3, 79], [6, 75], [8, 74], [10, 75], [12, 79], [14, 77]]
  ];
  // 808 : pas où la basse frappe (1 = fondamentale, 2 = octave, 3 = glissé vers la note suivante)
  var BASS_A = { 0: 1, 6: 1, 10: 2, 14: 3 };
  var BASS_B = { 0: 1, 3: 1, 6: 1, 8: 2, 11: 1, 14: 3 };
  var SECTIONS = ['intro', 'A', 'B', 'A2', 'break', 'B2'];

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function create(ac, out, opts) {
    opts = opts || {};
    var master = ac.createGain(); master.gain.value = 0.9;
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.12;
    master.connect(comp); comp.connect(out);
    function bus(v) { var g = ac.createGain(); g.gain.value = v; g.connect(master); return g; }
    var drums = bus(0.85), sub = bus(0.9), keys = bus(0.32), pad = bus(0.22);

    // Saturation douce pour le 808
    var shaper = ac.createWaveShaper();
    var curve = new Float32Array(1024);
    for (var i = 0; i < 1024; i++) { var x = i / 512 - 1; curve[i] = Math.tanh(2.2 * x); }
    shaper.curve = curve; shaper.connect(sub);

    var len = Math.floor(ac.sampleRate * 2.4);
    var ir = ac.createBuffer(2, len, ac.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = ir.getChannelData(ch); for (i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
    var rev = ac.createConvolver(); rev.buffer = ir;
    var revG = ac.createGain(); revG.gain.value = 0.3; rev.connect(revG); revG.connect(master);
    function send(n, a) { var g = ac.createGain(); g.gain.value = a; n.connect(g); g.connect(rev); }
    send(keys, 0.45); send(pad, 0.6);
    var clapBus = ac.createGain(); clapBus.connect(drums); send(clapBus, 0.35);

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
      var o = ac.createOscillator(), g = ac.createGain();
      o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.06);
      env(g, t, 0.002, 0.7, 0.12); o.connect(g); g.connect(drums); o.start(t); o.stop(t + 0.2);
    }
    function bass808(t, m, dur, slideTo) {
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(mtof(m) * 2.2, t);
      o.frequency.exponentialRampToValueAtTime(mtof(m), t + 0.04);
      if (slideTo) {
        o.frequency.setValueAtTime(mtof(m), t + dur * 0.55);
        o.frequency.exponentialRampToValueAtTime(mtof(slideTo), t + dur * 0.95);
      }
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.005);
      g.gain.setValueAtTime(0.8, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(shaper); o.start(t); o.stop(t + dur + 0.05);
    }
    function clap(t, v) {
      [0, 0.01, 0.022].forEach(function (o) { noiseHit(t + o, 0.07, 'bandpass', 1400, v, clapBus, 1.2); });
      noiseHit(t, 0.22, 'bandpass', 1100, v * 0.6, clapBus);
      var o2 = ac.createOscillator(), g2 = ac.createGain(); o2.type = 'triangle'; o2.frequency.value = 190;
      env(g2, t, 0.001, v * 0.5, 0.09); o2.connect(g2); g2.connect(clapBus); o2.start(t); o2.stop(t + 0.15);
    }
    function hat(t, v) { noiseHit(t, 0.03, 'highpass', 8500, v); }
    function openHat(t, v) { noiseHit(t, 0.25, 'highpass', 7000, v); }
    function riser(t, dur) {
      var n = ac.createBufferSource(); n.buffer = noise; n.loop = true;
      var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.5;
      f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(8000, t + dur);
      var g = ac.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.25, t + dur);
      n.connect(f); f.connect(g); g.connect(drums); g.connect(rev); n.start(t); n.stop(t + dur + 0.02);
    }
    function bell(t, m, v) { // cloche FM sombre
      var car = ac.createOscillator(), mod = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
      car.frequency.value = mtof(m); mod.frequency.value = mtof(m) * 3.5;
      mg.gain.setValueAtTime(mtof(m) * 1.4, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.6);
      mod.connect(mg); mg.connect(car.frequency);
      env(g, t, 0.002, v, 1.1);
      car.connect(g); g.connect(keys);
      car.start(t); mod.start(t); car.stop(t + 1.2); mod.stop(t + 1.2);
    }
    function padChord(t, notes, dur) {
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100; f.Q.value = 0.5;
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.6);
      g.gain.setValueAtTime(0.06, t + dur - 0.2); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.4);
      notes.forEach(function (m) {
        [-9, 9].forEach(function (c) {
          var o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m - 12); o.detune.value = c;
          o.connect(f); o.start(t); o.stop(t + dur + 0.5);
        });
      });
      f.connect(g); g.connect(pad);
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
      var sec = sectionOf(bar);
      var nextSec = sectionOf(bar + 1);
      var pc = PROG[Math.floor(bar / 2) % 4];        // un accord toutes les 2 mesures
      var pcNext = PROG[Math.floor((bar + 1) / 2) % 4];
      var full = sec !== 'intro' && sec !== 'break';
      var isB = sec === 'B' || sec === 'B2';

      // Nappe sombre (toutes les 2 mesures)
      if (s === 0 && bar % 2 === 0) padChord(t, pc.chord, STEP * 32);

      // Cloches
      var motif = isB ? BELLS_B : BELLS;
      if (sec !== 'A' || bi >= 4) {
        motif[bar % 2].forEach(function (nn) { if (nn[0] === s) bell(t, nn[1], sec === 'intro' ? 0.22 : 0.18); });
      }

      // Batterie
      if (full) {
        if (s === 8) clap(t, 0.55);
        // charlestons : croches, avec roulements en fin de phrase
        var roll = (bi % 4 === 3 && s >= 12) || (isB && bi % 2 === 1 && s >= 10 && s < 12);
        if (roll) {
          var div = s >= 14 ? 4 : 3;
          for (var k = 0; k < div; k++) hat(t + k * STEP / div, 0.1 + k * 0.03);
        } else if (s % 2 === 0) hat(t, s % 4 === 0 ? 0.16 : 0.1);
        else if (isB && (s === 5 || s === 13)) hat(t, 0.08);
        if (s === 10 && bi % 2 === 0) openHat(t, 0.09);
        // 808 + grosse caisse
        var pat = isB ? BASS_B : BASS_A;
        if (pat[s]) {
          var m = pc.root + (pat[s] === 2 ? 12 : 0);
          var nextIdx = Object.keys(pat).map(Number).filter(function (x) { return x > s; })[0];
          var dur = ((nextIdx != null ? nextIdx : 16) - s) * STEP * 0.98;
          kick(t);
          bass808(t, m, dur, pat[s] === 3 && bar % 2 === 1 ? pcNext.root : null);
        }
      } else if (sec === 'break') {
        if (s % 4 === 0) hat(t, 0.06);
        if (s === 0 && bi % 2 === 0) bass808(t, pc.root, STEP * 30);
      } else if (sec === 'intro' && bi >= 4) {
        if (s % 2 === 0) hat(t, 0.06 + (bi - 4) * 0.02);
      }
      // Montée avant le retour des drums
      if (nextSec !== sec && (nextSec === 'A' || nextSec === 'A2' || nextSec === 'B2') && bi === 7 && s === 0) riser(t, STEP * 16);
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
