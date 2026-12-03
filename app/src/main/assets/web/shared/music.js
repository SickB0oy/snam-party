/* Snam Party — musique synthwave moderne générée en direct (Web Audio).
 * Batterie punchy, basse « galopante », nappes supersaw avec sidechain (effet de pompe),
 * arpèges avec delay, mélodie lead, réverbes. Structure en sections pour éviter la répétition.
 *
 *   var m = SPMusic.create(audioContext, destinationNode);
 *   m.scheduleUntil(audioContext.currentTime + 0.3);   // à appeler régulièrement
 *   m.setMood('lobby' | 'game');
 */
(function (root) {
  var BPM = 106;
  var STEP = 60 / BPM / 4; // durée d'une double croche

  // Progression en La mineur : Am9 – Fmaj9 – Cadd9 – G6
  var CHORDS = [
    { bass: 45, pad: [57, 60, 64, 67, 71] },
    { bass: 41, pad: [53, 57, 60, 64, 67] },
    { bass: 48, pad: [52, 55, 60, 62, 67] },
    { bass: 43, pad: [55, 59, 62, 64, 71] }
  ];
  // Mélodie lead sur 8 mesures : [pas, note MIDI, durée en pas]
  var LEAD = [
    [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 71, 4]],
    [[0, 72, 6], [6, 69, 2], [8, 67, 8]],
    [[0, 67, 4], [4, 72, 4], [8, 74, 6], [14, 76, 2]],
    [[0, 74, 12], [12, 71, 4]],
    [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 71, 4]],
    [[0, 72, 4], [4, 74, 4], [8, 76, 8]],
    [[0, 79, 6], [6, 76, 2], [8, 74, 8]],
    [[0, 76, 16]]
  ];
  // Galop de basse : 1 = note, 2 = octave au-dessus
  var BASS_PAT = [1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 2, 1];
  // Ordre des sections (8 mesures chacune) ; après la dernière, on reprend à l'index 1
  var SECTIONS = ['intro', 'groove', 'lead', 'groove2', 'break', 'lead2'];

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function create(ac, out) {
    // ---------- Bus et effets ----------
    var master = ac.createGain(); master.gain.value = 1;
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4;
    comp.attack.value = 0.005; comp.release.value = 0.2;
    master.connect(comp); comp.connect(out);

    // Sidechain : tout ce qui passe par "pump" baisse à chaque grosse caisse
    var pump = ac.createGain(); pump.connect(master);

    function bus(dest, vol) { var g = ac.createGain(); g.gain.value = vol; g.connect(dest); return g; }
    var drums = bus(master, 0.9);
    var bass = bus(pump, 0.55);
    var pad = bus(pump, 0.32);
    var arp = bus(pump, 0.4);
    var lead = bus(master, 0.3);

    // Réverbe longue (nappes, lead) et réverbe "gated" (caisse claire années 80)
    function impulse(seconds, decay, gate) {
      var len = Math.floor(ac.sampleRate * seconds);
      var buf = ac.createBuffer(2, len, ac.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var d = buf.getChannelData(ch);
        for (var i = 0; i < len; i++) {
          var t = i / len;
          var env = gate ? (t < 0.85 ? 1 - t * 0.3 : (1 - t) * 4) : Math.pow(1 - t, decay);
          d[i] = (Math.random() * 2 - 1) * env;
        }
      }
      return buf;
    }
    var reverb = ac.createConvolver(); reverb.buffer = impulse(2.8, 3, false);
    var revOut = ac.createGain(); revOut.gain.value = 0.35; reverb.connect(revOut); revOut.connect(pump);
    var gated = ac.createConvolver(); gated.buffer = impulse(0.32, 0, true);
    var gatedOut = ac.createGain(); gatedOut.gain.value = 0.28; gated.connect(gatedOut); gatedOut.connect(drums);

    // Delay en croche pointée avec filtre dans la boucle
    var delay = ac.createDelay(2); delay.delayTime.value = STEP * 3;
    var fb = ac.createGain(); fb.gain.value = 0.38;
    var dlf = ac.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2600;
    delay.connect(dlf); dlf.connect(fb); fb.connect(delay);
    var delayOut = ac.createGain(); delayOut.gain.value = 0.45; dlf.connect(delayOut); delayOut.connect(master);

    function send(node, dest, amount) { var g = ac.createGain(); g.gain.value = amount; node.connect(g); g.connect(dest); }
    send(pad, reverb, 0.5);
    send(lead, reverb, 0.35);
    send(lead, delay, 0.35);
    send(arp, delay, 0.5);

    // Bruit blanc réutilisable
    var noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    var nd = noiseBuf.getChannelData(0);
    for (var i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    // ---------- Instruments ----------
    function kick(t, vol) {
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(160, t);
      o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      o.connect(g); g.connect(drums); o.start(t); o.stop(t + 0.45);
      // clic d'attaque
      var n = ac.createBufferSource(); n.buffer = noiseBuf;
      var hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
      var ng = ac.createGain(); ng.gain.setValueAtTime(vol * 0.25, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.015);
      n.connect(hp); hp.connect(ng); ng.connect(drums); n.start(t, Math.random() * 0.5); n.stop(t + 0.02);
      // sidechain
      pump.gain.cancelScheduledValues(t);
      pump.gain.setValueAtTime(0.28, t);
      pump.gain.linearRampToValueAtTime(1, t + STEP * 2.6);
    }

    function snare(t, vol) {
      var n = ac.createBufferSource(); n.buffer = noiseBuf;
      var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.7;
      var g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      n.connect(bp); bp.connect(g); g.connect(drums); g.connect(gated);
      n.start(t, Math.random() * 0.5); n.stop(t + 0.25);
      var o = ac.createOscillator(), og = ac.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
      og.gain.setValueAtTime(vol * 0.6, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(og); og.connect(drums); og.connect(gated); o.start(t); o.stop(t + 0.14);
    }

    function hat(t, vol, open) {
      var n = ac.createBufferSource(); n.buffer = noiseBuf;
      var hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = open ? 7000 : 8500;
      var g = ac.createGain(); var len = open ? 0.22 : 0.045;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      n.connect(hp); hp.connect(g); g.connect(drums); n.start(t, Math.random() * 0.5); n.stop(t + len + 0.02);
    }

    function crash(t, vol) {
      var n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
      var hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4500;
      var g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
      n.connect(hp); hp.connect(g); g.connect(drums); g.connect(reverb); n.start(t); n.stop(t + 2.3);
    }

    function riser(t, dur, vol) {
      var n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
      var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2;
      bp.frequency.setValueAtTime(400, t); bp.frequency.exponentialRampToValueAtTime(7000, t + dur);
      var g = ac.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur);
      n.connect(bp); bp.connect(g); g.connect(drums); g.connect(reverb); n.start(t); n.stop(t + dur + 0.05);
    }

    function bassNote(t, midi, dur, cutoff) {
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6;
      f.frequency.setValueAtTime(cutoff * 2.2, t); f.frequency.exponentialRampToValueAtTime(cutoff, t + dur * 0.8);
      var g = ac.createGain();
      g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.008);
      g.gain.setValueAtTime(0.3, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      [-7, 7].forEach(function (cents) {
        var o = ac.createOscillator(); o.type = 'sawtooth';
        o.frequency.value = mtof(midi); o.detune.value = cents;
        o.connect(f); o.start(t); o.stop(t + dur + 0.02);
      });
      var sub = ac.createOscillator(); sub.type = 'sine'; sub.frequency.value = mtof(midi - 12);
      var sg = ac.createGain(); sg.gain.value = 0.7; sub.connect(sg); sg.connect(g);
      sub.start(t); sub.stop(t + dur + 0.02);
      f.connect(g); g.connect(bass);
    }

    function padChord(t, notes, dur, cutoff) {
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1;
      f.frequency.setValueAtTime(cutoff, t);
      var g = ac.createGain();
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.055, t + 0.35);
      g.gain.setValueAtTime(0.055, t + dur - 0.1); g.gain.linearRampToValueAtTime(0.001, t + dur + 0.5);
      notes.forEach(function (m) {
        [-14, 0, 14].forEach(function (cents) {
          var o = ac.createOscillator(); o.type = 'sawtooth';
          o.frequency.value = mtof(m); o.detune.value = cents + (Math.random() * 4 - 2);
          o.connect(f); o.start(t); o.stop(t + dur + 0.6);
        });
      });
      f.connect(g); g.connect(pad);
      return f;
    }

    function pluck(t, midi, vol) {
      var o = ac.createOscillator(); o.type = 'square'; o.frequency.value = mtof(midi);
      var o2 = ac.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = mtof(midi); o2.detune.value = 9;
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 4;
      f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.18);
      var g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(f); o2.connect(f); f.connect(g); g.connect(arp);
      o.start(t); o2.start(t); o.stop(t + 0.27); o2.stop(t + 0.27);
    }

    function leadNote(t, midi, dur) {
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2;
      f.frequency.setValueAtTime(1200, t); f.frequency.linearRampToValueAtTime(3200, t + 0.08);
      var g = ac.createGain();
      g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
      g.gain.setValueAtTime(0.42, t + Math.max(0.05, dur - 0.08)); g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.15);
      var lfo = ac.createOscillator(); lfo.frequency.value = 5.5;
      var lg = ac.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(dur > 0.5 ? 14 : 0, t + Math.min(dur, 0.6));
      lfo.connect(lg);
      [['sawtooth', -6], ['sawtooth', 6], ['square', 1200]].forEach(function (v) {
        var o = ac.createOscillator(); o.type = v[0];
        o.frequency.value = mtof(midi); o.detune.value = v[1];
        lg.connect(o.detune);
        var og = ac.createGain(); og.gain.value = v[0] === 'square' ? 0.25 : 0.5;
        o.connect(og); og.connect(f); o.start(t); o.stop(t + dur + 0.2);
      });
      lfo.start(t); lfo.stop(t + dur + 0.2);
      f.connect(g); g.connect(lead);
    }

    // ---------- Séquenceur ----------
    var step = 0;
    var nextTime = ac.currentTime + 0.1;
    var padFilter = null;

    function sectionOf(bar) {
      var idx = Math.floor(bar / 8);
      if (idx >= SECTIONS.length) idx = 1 + (idx - 1) % (SECTIONS.length - 1);
      return SECTIONS[idx];
    }

    function scheduleStep(n, t) {
      var bar = Math.floor(n / 16), s = n % 16, barInSec = bar % 8;
      var sec = sectionOf(bar);
      var nextSec = sectionOf(bar + 1);
      var chord = CHORDS[bar % 4];
      var full = sec !== 'intro' && sec !== 'break';
      var lastBar = barInSec === 7;

      // Batterie
      if (s % 4 === 0 && (full || (sec === 'intro' && barInSec >= 4))) kick(t, 0.95);
      if (full && (s === 4 || s === 12)) snare(t, 0.55);
      if (sec !== 'break') {
        if (s % 2 === 1 || full) hat(t, s % 4 === 2 ? 0.16 : 0.07, false);
        if (full && s === 14 && bar % 2 === 1) hat(t, 0.1, true);
      }
      // Roulement de caisse claire avant une nouvelle section
      if (lastBar && nextSec !== sec && full && s >= 12) snare(t, 0.25 + (s - 12) * 0.08);
      if (s === 0 && barInSec === 0 && full) crash(t, 0.25);
      if (sec === 'break' && barInSec === 6 && s === 0) riser(t, STEP * 32, 0.3);

      // Basse
      if (sec !== 'break') {
        var b = BASS_PAT[s];
        if (b) bassNote(t, chord.bass + (b === 2 ? 12 : 0), STEP * 0.9, sec === 'intro' ? 380 + barInSec * 60 : 900);
      } else if (s === 0) {
        bassNote(t, chord.bass, STEP * 15, 300);
      }

      // Nappes (une par mesure)
      if (s === 0) {
        var cutoff = sec === 'break' ? 700 : (sec === 'intro' ? 900 + barInSec * 150 : 2400);
        padFilter = padChord(t, chord.pad, STEP * 16, cutoff);
        if (sec === 'break' && barInSec >= 4) {
          padFilter.frequency.setValueAtTime(700 + (barInSec - 4) * 700, t);
          padFilter.frequency.exponentialRampToValueAtTime(700 + (barInSec - 3) * 700, t + STEP * 16);
        }
      }

      // Arpèges
      if (sec === 'groove' || sec === 'groove2' || sec === 'break' || sec === 'lead2') {
        var tones = chord.pad.slice(1, 4);
        var octave = sec === 'groove2' || sec === 'lead2' ? 24 : 12;
        var order = [0, 1, 2, 1, 2, 0, 1, 2];
        var midi = tones[order[s % 8]] + octave - (s >= 8 && sec !== 'break' ? 0 : 0);
        if (sec !== 'break' || s % 2 === 0) pluck(t, midi, sec === 'break' ? 0.35 : 0.28);
      }

      // Mélodie
      if (sec === 'lead' || sec === 'lead2') {
        var notes = LEAD[barInSec];
        for (var i = 0; i < notes.length; i++) {
          if (notes[i][0] === s) leadNote(t, notes[i][1], notes[i][2] * STEP);
        }
      }
    }

    // Humeurs : volume de chaque piste
    var MOODS = {
      lobby: { drums: 0.9, bass: 0.55, pad: 0.32, arp: 0.4, lead: 0.3 },
      game: { drums: 0.45, bass: 0.4, pad: 0.22, arp: 0.0, lead: 0.0 }
    };
    var buses = { drums: drums, bass: bass, pad: pad, arp: arp, lead: lead };

    return {
      scheduleUntil: function (until) {
        if (nextTime < ac.currentTime - 0.2) nextTime = ac.currentTime + 0.05; // rattrapage après une pause
        while (nextTime < until) {
          scheduleStep(step, nextTime);
          step++;
          nextTime += STEP;
        }
      },
      setMood: function (name) {
        var m = MOODS[name] || MOODS.lobby;
        Object.keys(buses).forEach(function (k) { buses[k].gain.setTargetAtTime(m[k], ac.currentTime, 0.8); });
      }
    };
  }

  root.SPMusic = { create: create, BPM: BPM };
})(window);
