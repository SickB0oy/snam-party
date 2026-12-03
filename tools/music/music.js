/* Snam Party — générateur de la musique du jeu (style « party game » joyeux et rebondissant).
 * Sert uniquement à fabriquer le fichier app/src/main/assets/web/shared/music.ogg
 * (voir tools/music/render_loop.py) : l'app joue ensuite ce fichier en boucle, sans calcul.
 */
(function (root) {
  var BPM = 124;
  var STEP = 60 / BPM / 4;

  var PROG_A = [
    { bass: 48, chord: [60, 64, 67] }, // C
    { bass: 43, chord: [59, 62, 67] }, // G
    { bass: 45, chord: [60, 64, 69] }, // Am
    { bass: 41, chord: [60, 65, 69] }  // F
  ];
  var PROG_B = [
    { bass: 41, chord: [60, 65, 69] }, // F
    { bass: 43, chord: [59, 62, 67] }, // G
    { bass: 40, chord: [59, 64, 67] }, // Em
    { bass: 45, chord: [60, 64, 69] }  // Am
  ];
  var MELODY = [
    [[0, 72, 2], [2, 76, 2], [4, 79, 4], [8, 76, 2], [10, 77, 2], [12, 79, 4]],
    [[0, 74, 2], [2, 79, 2], [4, 83, 4], [8, 81, 4], [12, 79, 4]],
    [[0, 76, 4], [4, 72, 2], [6, 76, 2], [8, 81, 6], [14, 79, 2]],
    [[0, 77, 6], [6, 76, 2], [8, 74, 8]],
    [[0, 72, 2], [2, 76, 2], [4, 79, 4], [8, 76, 2], [10, 77, 2], [12, 79, 4]],
    [[0, 74, 2], [2, 79, 2], [4, 83, 4], [8, 86, 4], [12, 84, 4]],
    [[0, 84, 4], [4, 81, 4], [8, 79, 4], [12, 76, 4]],
    [[0, 77, 4], [4, 79, 4], [8, 72, 8]]
  ];
  var MELODY_B = [
    [[0, 81, 3], [3, 79, 3], [6, 77, 2], [8, 76, 4], [12, 77, 4]],
    [[0, 79, 6], [6, 74, 2], [8, 71, 4], [12, 74, 4]],
    [[0, 76, 3], [3, 74, 3], [6, 76, 2], [8, 79, 4], [12, 83, 4]],
    [[0, 81, 8], [8, 76, 4], [12, 79, 4]]
  ];
  var SECTIONS = ['intro', 'A', 'B', 'A2', 'break', 'B2'];

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function create(ac, out) {
    var master = ac.createGain();
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.15;
    master.connect(comp); comp.connect(out);
    function bus(v) { var g = ac.createGain(); g.gain.value = v; g.connect(master); return g; }
    var drums = bus(0.8), bass = bus(0.7), keys = bus(0.42), mar = bus(0.5), lead = bus(0.42), bell = bus(0.25);

    var len = Math.floor(ac.sampleRate * 1.6);
    var ir = ac.createBuffer(2, len, ac.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = ir.getChannelData(ch); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    var rev = ac.createConvolver(); rev.buffer = ir;
    var revG = ac.createGain(); revG.gain.value = 0.22; rev.connect(revG); revG.connect(master);
    function send(n, a) { var g = ac.createGain(); g.gain.value = a; n.connect(g); g.connect(rev); }
    send(keys, 0.3); send(mar, 0.35); send(lead, 0.35); send(bell, 0.6); send(drums, 0.08);

    var noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    var nd = noise.getChannelData(0); for (i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    function env(g, t, a, peak, dec) {
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
    }
    function osc(type, f, t, dur, dest, detune) {
      var o = ac.createOscillator(); o.type = type; o.frequency.value = f; if (detune) o.detune.value = detune;
      o.connect(dest); o.start(t); o.stop(t + dur + 0.05); return o;
    }
    function noiseHit(t, dur, type, freq, vol, dest) {
      var n = ac.createBufferSource(); n.buffer = noise;
      var f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      var g = ac.createGain(); env(g, t, 0.002, vol, dur);
      n.connect(f); f.connect(g); g.connect(dest || drums); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.05);
    }

    function kick(t) {
      var o = ac.createOscillator(), g = ac.createGain();
      o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.1);
      env(g, t, 0.003, 0.9, 0.28); o.connect(g); g.connect(drums); o.start(t); o.stop(t + 0.35);
    }
    function clap(t, v) {
      [0, 0.012, 0.024].forEach(function (o) { noiseHit(t + o, 0.09, 'bandpass', 1500, v); });
      noiseHit(t, 0.18, 'bandpass', 1200, v * 0.5);
    }
    function shaker(t, v) { noiseHit(t, 0.04, 'highpass', 7000, v); }
    function tamb(t, v) { noiseHit(t, 0.12, 'highpass', 9000, v); }

    function bassNote(t, m, dur) {
      var g = ac.createGain(); env(g, t, 0.005, 0.8, dur);
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      osc('triangle', mtof(m), t, dur, f); osc('sine', mtof(m - 12), t, dur, f);
      f.connect(g); g.connect(bass);
    }
    function stab(t, notes) { // accords piqués « bondissants » sur les contretemps
      var g = ac.createGain(); env(g, t, 0.004, 0.22, 0.13);
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
      notes.forEach(function (m) { osc('square', mtof(m), t, 0.16, f, -4); osc('triangle', mtof(m + 12), t, 0.16, f, 4); });
      f.connect(g); g.connect(keys);
    }
    function marimba(t, m, v) {
      var g = ac.createGain(); env(g, t, 0.002, v, 0.32);
      osc('sine', mtof(m), t, 0.35, g);
      var g2 = ac.createGain(); env(g2, t, 0.001, v * 0.35, 0.06);
      osc('sine', mtof(m) * 4, t, 0.08, g2); g2.connect(mar);
      g.connect(mar);
    }
    function bellNote(t, m) {
      var g = ac.createGain(); env(g, t, 0.002, 0.3, 0.9);
      osc('sine', mtof(m), t, 1, g); osc('sine', mtof(m) * 2.76, t, 0.4, g);
      g.connect(bell);
    }
    function leadNote(t, m, dur) {
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.015);
      g.gain.setValueAtTime(0.3, t + Math.max(0.03, dur - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3800;
      var lfo = ac.createOscillator(); lfo.frequency.value = 6; var lg = ac.createGain();
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(dur > 0.4 ? 18 : 0, t + Math.min(dur, 0.4));
      lfo.connect(lg);
      var o1 = osc('square', mtof(m), t, dur + 0.1, f, -5), o2 = osc('triangle', mtof(m), t, dur + 0.1, f, 5);
      lg.connect(o1.detune); lg.connect(o2.detune);
      lfo.start(t); lfo.stop(t + dur + 0.15);
      f.connect(g); g.connect(lead);
    }

    function sectionOf(bar) {
      var idx = Math.floor(bar / 8);
      if (idx >= SECTIONS.length) idx = 1 + (idx - 1) % (SECTIONS.length - 1);
      return SECTIONS[idx];
    }

    var step = 0, nextTime = ac.currentTime + 0.05;

    function scheduleStep(n, t) {
      var bar = Math.floor(n / 16), s = n % 16, bi = bar % 8;
      var sec = sectionOf(bar);
      var isB = sec === 'B' || sec === 'B2' || sec === 'break';
      var pc = (isB ? PROG_B : PROG_A)[bar % 4];
      var full = sec !== 'intro' && sec !== 'break';

      // Batterie
      if (full || (sec === 'intro' && bi >= 4)) {
        if (s % 4 === 0) kick(t);
        if (s === 4 || s === 12) clap(t, 0.45);
      }
      if (sec === 'break' && bi >= 6 && s % 2 === 0) clap(t, 0.12 + (bi - 6) * 0.1 + s * 0.01);
      if (full || sec === 'intro') shaker(t, s % 2 === 0 ? 0.08 : 0.14);
      if (full && s % 4 === 2) tamb(t, 0.12);
      if (full && bi === 7 && s >= 12) clap(t, 0.2 + (s - 12) * 0.06);

      // Basse « oum-pa »
      if (sec !== 'break') {
        if (s === 0 || s === 8) bassNote(t, pc.bass, STEP * 2.5);
        if (s === 6 || s === 14) bassNote(t, pc.bass + 7, STEP * 1.5);
        if (s === 11 && full) bassNote(t, pc.bass + 12, STEP);
      } else if (s === 0) bassNote(t, pc.bass, STEP * 12);

      // Accords sur les contretemps
      if (sec !== 'intro' || bi >= 2) { if (s % 4 === 2) stab(t, pc.chord); }
      if (sec === 'break' && s === 0) { pc.chord.forEach(function (m, k) { bellNote(t + k * STEP, m + 12); }); }

      // Marimba : arpège sautillant
      if (sec === 'intro' || sec === 'B' || sec === 'break' || sec === 'B2') {
        var arp = [0, 1, 2, 1, 2, 0, 1, 2];
        if (s % 2 === 0) marimba(t, pc.chord[arp[(s / 2) % 8]] + 12, sec === 'break' ? 0.5 : 0.38);
      }

      // Mélodies
      if (sec === 'A' || sec === 'A2') {
        MELODY[bi].forEach(function (nn) { if (nn[0] === s) leadNote(t, nn[1], nn[2] * STEP); });
      }
      if (sec === 'B2') {
        MELODY_B[bi % 4].forEach(function (nn) { if (nn[0] === s) leadNote(t, nn[1], nn[2] * STEP); });
      }
      // Petites clochettes en fin de phrase
      if (full && bi % 4 === 3 && s === 14) bellNote(t, pc.chord[2] + 24);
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
