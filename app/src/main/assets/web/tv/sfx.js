/* Sons et musique synthwave générés en direct (Web Audio) — aucun fichier audio nécessaire. */
(function () {
  var SP = window.SP = window.SP || {};
  var ac = null, master = null, musicGain = null, sfxGain = null;
  var musicOn = false, musicTimer = null, nextNoteTime = 0, step = 0;

  function init() {
    if (ac) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ac = new AC();
    } catch (e) { return false; }
    master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
    sfxGain = ac.createGain(); sfxGain.gain.value = 0.5; sfxGain.connect(master);
    musicGain = ac.createGain(); musicGain.gain.value = 0.0; musicGain.connect(master);
    return true;
  }
  function resume() { if (ac && ac.state === 'suspended') ac.resume(); }
  ['keydown', 'click', 'touchstart'].forEach(function (ev) {
    window.addEventListener(ev, function () { init(); resume(); }, true);
  });

  function tone(freq, dur, opts) {
    if (!init()) return;
    resume();
    opts = opts || {};
    var t = ac.currentTime + (opts.delay || 0);
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = opts.type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(opts.slide, t + dur);
    var v = opts.vol == null ? 0.25 : opts.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(opts.out || sfxGain);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise(dur, opts) {
    if (!init()) return;
    resume();
    opts = opts || {};
    var t = ac.currentTime + (opts.delay || 0);
    var len = Math.floor(ac.sampleRate * dur);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, opts.decay || 2);
    var src = ac.createBufferSource(); src.buffer = buf;
    var f = ac.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(opts.freq || 2000, t);
    if (opts.freqTo) f.frequency.exponentialRampToValueAtTime(opts.freqTo, t + dur);
    var g = ac.createGain(); g.gain.value = opts.vol || 0.5;
    src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start(t);
  }

  function arp(notes, gap, opts) {
    notes.forEach(function (n, i) {
      var o = Object.assign({}, opts || {}); o.delay = (o.delay || 0) + i * gap;
      tone(n, o.dur || 0.18, o);
    });
  }

  SP.sfx = {
    init: init,
    blip: function () { tone(880, 0.08, { vol: 0.15 }); },
    select: function () { tone(660, 0.06, { vol: 0.12 }); tone(990, 0.08, { vol: 0.12, delay: 0.05 }); },
    join: function () { arp([523, 659, 784, 1047], 0.07, { type: 'square', vol: 0.15, dur: 0.12 }); },
    leave: function () { arp([523, 392], 0.08, { type: 'triangle', vol: 0.18 }); },
    tick: function (hi) { tone(hi ? 1200 : 800, 0.05, { type: 'square', vol: 0.12 }); },
    count: function () { tone(440, 0.18, { type: 'square', vol: 0.18 }); },
    go: function () { tone(880, 0.45, { type: 'sawtooth', vol: 0.2 }); tone(1320, 0.45, { type: 'square', vol: 0.08 }); },
    good: function () { arp([659, 880, 1319], 0.08, { type: 'square', vol: 0.16, dur: 0.15 }); },
    bad: function () { tone(220, 0.35, { type: 'sawtooth', vol: 0.18, slide: 110 }); },
    coin: function () { tone(988, 0.07, { vol: 0.14 }); tone(1319, 0.25, { vol: 0.14, delay: 0.07 }); },
    whoosh: function () { noise(0.4, { freq: 600, freqTo: 4000, vol: 0.25, decay: 1 }); },
    boom: function () {
      noise(1.6, { freq: 1200, freqTo: 60, vol: 0.9, decay: 1.5 });
      tone(90, 0.9, { type: 'sine', vol: 0.6, slide: 30 });
    },
    fanfare: function () {
      arp([523, 659, 784, 1047, 784, 1047, 1319], 0.12, { type: 'square', vol: 0.15, dur: 0.22 });
      arp([262, 330, 392, 523], 0.24, { type: 'triangle', vol: 0.2, dur: 0.4 });
    },
    music: function (on, level) {
      if (!init()) return;
      var target = on ? (level == null ? 0.22 : level) : 0;
      musicGain.gain.cancelScheduledValues(ac.currentTime);
      musicGain.gain.setTargetAtTime(target, ac.currentTime, 0.4);
      if (on && !musicOn) startMusic();
      musicOn = on || musicOn;
    }
  };

  // ---- Boucle synthwave (La mineur : Am – F – C – G), 100 BPM ----
  var CHORDS = [
    [57, 60, 64], // Am
    [53, 57, 60], // F
    [48, 52, 55], // C
    [55, 59, 62]  // G
  ];
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function startMusic() {
    if (musicTimer) return;
    nextNoteTime = ac.currentTime + 0.1;
    step = 0;
    var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(musicGain);
    var sixteenth = 60 / 100 / 4;
    musicTimer = setInterval(function () {
      while (nextNoteTime < ac.currentTime + 0.25) {
        var bar = Math.floor(step / 16) % 4;
        var s = step % 16;
        var chord = CHORDS[bar];
        // Basse en croches
        if (s % 2 === 0) {
          var bn = chord[0] - 12 + (s % 4 === 2 ? 12 : 0);
          note(mtof(bn), sixteenth * 1.8, 'sawtooth', 0.22, nextNoteTime, lp);
        }
        // Arpège en doubles croches
        var arpNote = chord[[0, 1, 2, 1][s % 4]] + 12 + (s >= 8 ? 12 : 0);
        note(mtof(arpNote), sixteenth * 0.9, 'square', 0.06, nextNoteTime, lp);
        // Nappe au début de chaque mesure
        if (s === 0) chord.forEach(function (m) { note(mtof(m + 12), sixteenth * 15, 'triangle', 0.05, nextNoteTime, lp); });
        // Caisse claire synthétique sur les temps 2 et 4
        if (s === 4 || s === 12) snare(nextNoteTime);
        // Grosse caisse
        if (s === 0 || s === 8) kick(nextNoteTime);
        nextNoteTime += sixteenth;
        step++;
      }
    }, 50);
  }
  function note(freq, dur, type, vol, t, out) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function kick(t) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 0.35);
  }
  var snareBuf = null;
  function snare(t) {
    if (!snareBuf) {
      var len = Math.floor(ac.sampleRate * 0.25);
      snareBuf = ac.createBuffer(1, len, ac.sampleRate);
      var d = snareBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    var src = ac.createBufferSource(); src.buffer = snareBuf;
    var f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1500;
    var g = ac.createGain(); g.gain.value = 0.18;
    src.connect(f); f.connect(g); g.connect(musicGain); src.start(t);
  }
})();
