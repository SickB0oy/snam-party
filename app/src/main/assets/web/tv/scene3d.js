/* Snam Party — décor 3D temps réel (three.js) : une ville de nuit sous la pluie.
 * Gratte-ciel éclairés, sol mouillé, néons, voitures, pluie, caméra « cinéma » qui change selon l'écran.
 * Qualité adaptée automatiquement à la puissance de la TV ; si WebGL n'est pas disponible, on garde le fond CSS.
 *
 *   SP.scene3d.setMode('lobby' | 'intro' | 'game' | 'results' | 'final');
 *   SP.scene3d.setAccent('#ff3d5a');
 */
(function () {
  var SP = window.SP = window.SP || {};
  var api = { ok: false, setMode: function () { }, setAccent: function () { } };
  SP.scene3d = api;
  var THREE = window.THREE;
  var canvas = document.getElementById('scene3d');
  if (!THREE || !canvas) return;

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    canvas.style.display = 'none';
    return;
  }
  api.ok = true;
  document.body.classList.add('has3d');

  // Résolution interne réduite (mise à l'échelle par la scène 1920×1080) : ajustée selon les FPS
  var QUALITY = [[1280, 720], [960, 540], [720, 405], [560, 315]];
  var q = 1;
  function applyQuality() {
    renderer.setPixelRatio(1);
    renderer.setSize(QUALITY[q][0], QUALITY[q][1], false);
    camera.aspect = 16 / 9;
    camera.updateProjectionMatrix();
  }

  var scene = new THREE.Scene();
  var FOG = new THREE.Color('#0b0a1a');
  scene.background = FOG.clone();
  scene.fog = new THREE.FogExp2(FOG, 0.0095);
  var camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.5, 400);

  // ------------------------------------------------------------------ Textures procédurales
  function windowTexture(seed, lit) {
    var c = document.createElement('canvas');
    c.width = 64; c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = '#05050a'; g.fillRect(0, 0, 64, 128);
    var rnd = mulberry(seed);
    for (var y = 4; y < 124; y += 8) {
      for (var x = 4; x < 60; x += 8) {
        var r = rnd();
        if (r < lit) {
          var warm = rnd() < 0.7;
          var v = 150 + Math.floor(rnd() * 105);
          g.fillStyle = warm ? 'rgb(' + v + ',' + Math.floor(v * 0.78) + ',' + Math.floor(v * 0.45) + ')' : 'rgb(' + Math.floor(v * 0.55) + ',' + Math.floor(v * 0.8) + ',' + v + ')';
          g.fillRect(x, y, 5, 5);
        } else {
          g.fillStyle = '#0d0d18'; g.fillRect(x, y, 5, 5);
        }
      }
    }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.NearestFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function glowTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  function signTexture(text, color) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, 256, 64);
    g.font = 'bold 44px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = color; g.shadowBlur = 16; g.fillStyle = '#fff'; g.fillText(text, 128, 34);
    g.shadowBlur = 0; g.strokeStyle = color; g.lineWidth = 2; g.strokeText(text, 128, 34);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function mulberry(a) {
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  var rnd = mulberry(42);
  var GLOW = glowTexture();

  // ------------------------------------------------------------------ Lumières
  scene.add(new THREE.HemisphereLight('#3a3d7a', '#0a0610', 0.9));
  var moon = new THREE.DirectionalLight('#8fa6ff', 0.55);
  moon.position.set(-40, 80, -30); scene.add(moon);
  var accent = new THREE.PointLight('#ff3d5a', 60, 90, 1.6);
  accent.position.set(0, 10, 0); scene.add(accent);
  var teal = new THREE.PointLight('#23d5c8', 45, 80, 1.6);
  teal.position.set(-22, 8, 26); scene.add(teal);

  // ------------------------------------------------------------------ Sol mouillé + routes
  var ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600),
    new THREE.MeshPhongMaterial({ color: '#07070d', specular: '#6c6c9a', shininess: 90 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  var roadMat = new THREE.MeshPhongMaterial({ color: '#0c0c14', specular: '#9a9ac8', shininess: 120 });
  [[0, 0, 14, 400], [0, 0, 400, 14]].forEach(function (r) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(r[2], r[3]), roadMat);
    m.rotation.x = -Math.PI / 2; m.position.set(r[0], 0.02, r[1]); scene.add(m);
  });
  // marquage
  var dashMat = new THREE.MeshBasicMaterial({ color: '#c9b46a' });
  for (var d = -190; d < 190; d += 8) {
    if (Math.abs(d) < 9) continue;
    var dash = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 3), dashMat);
    dash.rotation.x = -Math.PI / 2; dash.position.set(0, 0.04, d); scene.add(dash);
    var dash2 = dash.clone(); dash2.rotation.z = Math.PI / 2; dash2.position.set(d, 0.04, 0); scene.add(dash2);
  }

  // ------------------------------------------------------------------ Gratte-ciel (instanciés)
  var winTex = [windowTexture(1, 0.35), windowTexture(2, 0.55), windowTexture(3, 0.2), windowTexture(4, 0.45)];
  var dummy = new THREE.Object3D();
  var towers = []; // pour les néons
  winTex.forEach(function (tex, k) {
    var mat = new THREE.MeshLambertMaterial({ color: '#15151f', emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 1.1 });
    var count = 70;
    var mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, count);
    var placed = 0;
    while (placed < count) {
      var x = (rnd() * 2 - 1) * 170, z = (rnd() * 2 - 1) * 170;
      if (Math.abs(x) < 14 || Math.abs(z) < 14) continue;     // pas sur les routes
      var dist = Math.sqrt(x * x + z * z);
      if (dist < 48) continue;                                  // place centrale dégagée pour la caméra
      var w = 6 + rnd() * 9, dpt = 6 + rnd() * 9;
      var h = 10 + rnd() * (dist < 60 ? 45 : 85);
      dummy.position.set(x, h / 2, z);
      dummy.scale.set(w, h, dpt);
      dummy.rotation.y = 0;
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      if (dist < 80) towers.push({ x: x, z: z, w: w, d: dpt, h: h });
      placed++;
    }
    tex.repeat.set(3, 10);
    scene.add(mesh);
  });

  // ------------------------------------------------------------------ Néons, lampadaires, halos
  var signs = [['HOTEL', '#ff3d5a'], ['BAR', '#23d5c8'], ['24/7', '#ffcf4a'], ['CASINO', '#ff3d8b'], ['PAWN', '#8f5bff'], ['MOTEL', '#23d5c8'], ['CLUB', '#ff3d5a'], ['DINER', '#ffcf4a']];
  towers.slice(0, signs.length).forEach(function (t, i) {
    var s = signs[i];
    var mat = new THREE.MeshBasicMaterial({ map: signTexture(s[0], s[1]), transparent: true, depthWrite: false, fog: true });
    var m = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), mat);
    // face tournée vers le carrefour
    var fx = t.x > 0 ? t.x - t.w / 2 - 0.05 : t.x + t.w / 2 + 0.05;
    m.position.set(fx, Math.min(t.h - 2, 6 + (i % 3) * 4), t.z);
    m.rotation.y = t.x > 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(m);
    var halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: s[1], transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.copy(m.position); halo.scale.set(14, 6, 1); scene.add(halo);
  });
  var poleMat = new THREE.MeshLambertMaterial({ color: '#1a1a22' });
  var bulbMat = new THREE.MeshBasicMaterial({ color: '#ffd9a0' });
  for (var p = -120; p <= 120; p += 20) {
    [[9, p], [-9, p], [p, 9], [p, -9]].forEach(function (pos) {
      if (Math.sqrt(pos[0] * pos[0] + pos[1] * pos[1]) < 42) return;
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 7, 5), poleMat);
      pole.position.set(pos[0], 3.5, pos[1]); scene.add(pole);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 4), bulbMat);
      bulb.position.set(pos[0], 7.1, pos[1]); scene.add(bulb);
      var h = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: '#ffb877', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      h.position.copy(bulb.position); h.scale.set(6, 6, 1); scene.add(h);
      // reflet sur le sol mouillé
      var r = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: '#ff9c55', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
      r.position.set(pos[0], 0.1, pos[1]); r.scale.set(3, 9, 1); scene.add(r);
    });
  }

  // ------------------------------------------------------------------ Voitures
  var cars = [];
  var carBody = new THREE.BoxGeometry(1.9, 1.1, 4.2);
  var carColors = ['#1b1b24', '#3a0b12', '#0b1f3a', '#2a2a2a', '#d8d8d8'];
  var headMat = new THREE.MeshBasicMaterial({ color: '#fff4d6' });
  var tailMat = new THREE.MeshBasicMaterial({ color: '#ff2236' });
  for (var cI = 0; cI < 14; cI++) {
    var car = new THREE.Group();
    var body = new THREE.Mesh(carBody, new THREE.MeshPhongMaterial({ color: carColors[cI % carColors.length], shininess: 80, specular: '#888' }));
    body.position.y = 0.75; car.add(body);
    var top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.7, 2.2), body.material);
    top.position.set(0, 1.6, -0.2); car.add(top);
    [-0.6, 0.6].forEach(function (x) {
      var hl = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.2), headMat); hl.position.set(x, 0.8, 2.11); car.add(hl);
      var tl = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.2), tailMat); tl.position.set(x, 0.8, -2.11); tl.rotation.y = Math.PI; car.add(tl);
    });
    var beam = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: '#fff1c4', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.position.set(0, 0.6, 4); beam.scale.set(5, 2.5, 1); car.add(beam);
    var tail = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: '#ff2236', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    tail.position.set(0, 0.8, -2.6); tail.scale.set(3, 1.4, 1); car.add(tail);
    var axis = cI % 2 === 0 ? 'z' : 'x';
    var dir = rnd() < 0.5 ? 1 : -1;
    var lane = dir * 3.2;
    car.userData = { axis: axis, dir: dir, speed: 12 + rnd() * 14, pos: (rnd() * 2 - 1) * 180, lane: lane };
    if (axis === 'x') car.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    else car.rotation.y = dir > 0 ? 0 : Math.PI;
    scene.add(car);
    cars.push(car);
  }

  // ------------------------------------------------------------------ Pluie
  var RAIN = 1400;
  var rainGeo = new THREE.BufferGeometry();
  var rainPos = new Float32Array(RAIN * 6);
  var rainSpeed = new Float32Array(RAIN);
  for (var ri = 0; ri < RAIN; ri++) {
    var rx = (rnd() * 2 - 1) * 60, ry = rnd() * 50, rz = (rnd() * 2 - 1) * 60;
    rainPos.set([rx, ry, rz, rx + 0.05, ry + 0.9, rz], ri * 6);
    rainSpeed[ri] = 30 + rnd() * 20;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  var rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#8fa0d8', transparent: true, opacity: 0.35 }));
  scene.add(rain);

  // ------------------------------------------------------------------ Caméra « cinéma »
  // Chaque mode : fonction t -> {pos, look}
  var MODES = {
    lobby: function (t) { var a = t * 0.05; return { pos: [Math.cos(a) * 30, 14, Math.sin(a) * 30], look: [Math.cos(a + 2.4) * 60, 26, Math.sin(a + 2.4) * 60] }; },
    intro: function (t) { var z = 60 - (t * 3 % 80); return { pos: [4, 3.2, z], look: [0, 8, z - 30] }; },
    game: function (t) { var a = t * 0.02; return { pos: [Math.cos(a) * 18, 110, Math.sin(a) * 18], look: [0, 0, 0] }; },
    results: function (t) { var a = t * 0.1; return { pos: [Math.cos(a) * 34, 5, Math.sin(a) * 34], look: [Math.cos(a + Math.PI) * 60, 30, Math.sin(a + Math.PI) * 60] }; },
    final: function (t) { var a = t * 0.06; var h = 4 + Math.min(60, t * 2.5); return { pos: [Math.cos(a) * 30, h, Math.sin(a) * 30], look: [Math.cos(a + 2.8) * 80, h * 0.7 + 10, Math.sin(a + 2.8) * 80] }; }
  };
  var mode = 'lobby', modeT0 = 0;
  var camPos = new THREE.Vector3(70, 34, 0), camLook = new THREE.Vector3(0, 12, 0);
  var tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3();
  var accentTarget = new THREE.Color('#ff3d5a');

  api.setMode = function (m) {
    if (!MODES[m] || m === mode) return;
    mode = m; modeT0 = clock.getElapsedTime();
  };
  api.setAccent = function (hex) { try { accentTarget.set(hex); } catch (e) { } };

  // ------------------------------------------------------------------ Boucle
  var clock = { t0: performance.now(), getElapsedTime: function () { return (performance.now() - this.t0) / 1000; } };
  applyQuality();
  var frames = 0, fpsT = 0, slowStreak = 0, fastStreak = 0;
  var last = performance.now();
  var paused = false;

  function frame(now) {
    requestAnimationFrame(frame);
    if (paused) return;
    var dt = Math.min(0.1, (now - last) / 1000);
    // ~30 i/s maximum : économise la TV
    if (now - last < 30) return;
    last = now;
    var t = clock.getElapsedTime();

    // Caméra : interpolation douce vers la position du mode
    var target = MODES[mode](t - modeT0);
    tmpP.set(target.pos[0], target.pos[1], target.pos[2]);
    tmpL.set(target.look[0], target.look[1], target.look[2]);
    var k = 1 - Math.pow(0.15, dt);
    camPos.lerp(tmpP, k * 0.9);
    camLook.lerp(tmpL, k * 0.9);
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    accent.color.lerp(accentTarget, 0.05);
    accent.position.set(Math.sin(t * 0.3) * 10, 9, Math.cos(t * 0.3) * 10);
    accent.intensity = 55 + Math.sin(t * 3.1) * 6;

    // Voitures
    for (var i = 0; i < cars.length; i++) {
      var c = cars[i], u = c.userData;
      u.pos += u.dir * u.speed * dt;
      if (u.pos > 190) u.pos = -190; if (u.pos < -190) u.pos = 190;
      if (u.axis === 'z') c.position.set(u.lane, 0, u.pos); else c.position.set(u.pos, 0, -u.lane);
    }
    // Pluie autour de la caméra
    var arr = rainGeo.attributes.position.array;
    for (var r = 0; r < RAIN; r++) {
      var o = r * 6;
      var fall = rainSpeed[r] * dt;
      arr[o + 1] -= fall; arr[o + 4] -= fall;
      if (arr[o + 1] < 0) {
        var nx = camPos.x + (Math.random() * 2 - 1) * 60, nz = camPos.z + (Math.random() * 2 - 1) * 60, ny = camPos.y + 20 + Math.random() * 20;
        arr[o] = nx; arr[o + 1] = ny; arr[o + 2] = nz; arr[o + 3] = nx + 0.05; arr[o + 4] = ny + 0.9; arr[o + 5] = nz;
      }
    }
    rainGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);

    // Qualité automatique
    frames++;
    if (now - fpsT > 2000) {
      var fps = frames * 1000 / (now - fpsT);
      frames = 0; fpsT = now;
      if (fps < 22) { slowStreak++; fastStreak = 0; } else if (fps > 28) { fastStreak++; slowStreak = 0; }
      if (slowStreak >= 2 && q < QUALITY.length - 1) { q++; applyQuality(); slowStreak = 0; }
      if (fastStreak >= 5 && q > 1) { q--; applyQuality(); fastStreak = 0; }
      api.fps = Math.round(fps);
      api.quality = q;
    }
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', function () { paused = document.hidden; });
})();
