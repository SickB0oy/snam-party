/* Sons et musique synthwave générés en direct (Web Audio) — aucun fichier audio nécessaire. */
(function () {
  var SP = window.SP = window.SP || {};
  var ac = null, master = null, musicGain = null, sfxGain = null;
  var musicTimer = null;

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
    /** Musique : on/off, volume, humeur ('lobby' = pleine, 'game' = plus discrète et étouffée). */
    music: function (on, level, mood) {
      if (!init()) return;
      var target = on ? (level == null ? 0.5 : level) : 0;
      musicGain.gain.cancelScheduledValues(ac.currentTime);
      musicGain.gain.setTargetAtTime(target, ac.currentTime, 0.5);
      if (on) startMusic();
      if (mood && musicFilter) {
        musicFilter.frequency.setTargetAtTime(mood === 'game' ? 1600 : 20000, ac.currentTime, 0.4);
      }
    }
  };

  // ---- Musique : fichier pré-enregistré (shared/music.ogg) joué en boucle, sans calcul pendant le jeu ----
  var musicFilter = null, musicLoading = false;
  function startMusic() {
    if (musicTimer || musicLoading) return;
    musicLoading = true;
    fetch('../shared/music.ogg').then(function (r) { return r.arrayBuffer(); }).then(function (data) {
      return new Promise(function (ok, ko) { ac.decodeAudioData(data, ok, ko); });
    }).then(function (buf) {
      musicFilter = ac.createBiquadFilter();
      musicFilter.type = 'lowpass';
      musicFilter.frequency.value = 20000;
      musicFilter.connect(musicGain);
      var src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(musicFilter);
      src.start();
      musicTimer = src;
    }).catch(function (e) { musicLoading = false; console.warn('Musique indisponible', e); });
  }
})();
