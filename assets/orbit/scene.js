(function () {
  "use strict";

  var CX = 720;
  var CY = 440;
  var R = 240;

  // Time-lapse: one sidereal day (23h 56m 4s = 86164 s) is drawn in
  // EARTH_PERIOD seconds (90 s), a factor of 86164/90 ≈ 957.4. A circular
  // 90-minute LEO (5400 s) therefore has PERIOD = 5400 * 90 / 86164 ≈ 5.640 s,
  // or 86164/5400 ≈ 15.96 orbits per illustrated day — the same ratio as in
  // real time. Orbit radius follows Kepler's third law for that period
  // (μ = 3.986004418×10^5 km³/s², Re = 6371 km): a ≈ 6653 km, so
  // RO/R = a/Re ≈ 1.044. Inclination is a generic mid-latitude LEO, not a
  // named vehicle or site. The 10° elevation mask is a typical ground-station
  // cutoff. Passes are brief on screen (~0.3 s) because a ~5-minute real
  // visibility window is compressed by the same 957× factor.
  var SIDEREAL_DAY_S = 86164;
  var EARTH_PERIOD = 90;
  var REAL_LEO_PERIOD_S = 5400;
  var RE_KM = 6371;
  var MU_KM3 = 398600.4418;
  var PERIOD = REAL_LEO_PERIOD_S * EARTH_PERIOD / SIDEREAL_DAY_S;
  var RO = R * Math.cbrt(MU_KM3 * REAL_LEO_PERIOD_S * REAL_LEO_PERIOD_S / (4 * Math.PI * Math.PI)) / RE_KM;
  var INC = (52 * Math.PI) / 180;
  var NODE = (20 * Math.PI) / 180;
  var AXIAL_TILT = (23.4 * Math.PI) / 180;
  var ST_LAT = (-26 * Math.PI) / 180;
  var ST_LON = (28 * Math.PI) / 180;
  var MASK = (10 * Math.PI) / 180;

  var orbitBack = document.getElementById("orbitBack");
  var orbitFront = document.getElementById("orbitFront");
  var satEl = document.getElementById("sat");
  var stationEl = document.getElementById("station");
  var linkEl = document.getElementById("link");
  var landEl = document.getElementById("landmasses");
  var pulsesEl = document.getElementById("pulses");

  var tiltC = Math.cos(AXIAL_TILT);
  var tiltS = Math.sin(AXIAL_TILT);

  // Tilt from Earth-equatorial coordinates into the inertial view frame.
  // The orbit lives here and does not spin with the planet.
  function tilt(p) {
    return { x: p.x, y: p.y * tiltC - p.z * tiltS, z: p.y * tiltS + p.z * tiltC };
  }

  function satPos(theta) {
    var x = RO * Math.cos(theta);
    var y = -RO * Math.sin(theta) * Math.sin(INC);
    var z = RO * Math.sin(theta) * Math.cos(INC);
    return tilt({
      x: x * Math.cos(NODE) + z * Math.sin(NODE),
      y: y,
      z: -x * Math.sin(NODE) + z * Math.cos(NODE),
    });
  }

  function toScreen(p) {
    return { x: CX + p.x, y: CY - p.y, z: p.z };
  }

  function occluded(p) {
    return p.z < 0 && p.x * p.x + p.y * p.y < R * R;
  }

  // Surface point: west-to-east spin, then the same axial tilt as the orbit frame.
  function earthPoint(lat, lon, spin) {
    var lon2 = lon + spin;
    return tilt({
      x: R * Math.cos(lat) * Math.sin(lon2),
      y: R * Math.sin(lat),
      z: R * Math.cos(lat) * Math.cos(lon2),
    });
  }

  // Elevation above the station's local horizon (tangent plane).
  function elevation(st, sat) {
    var dx = sat.x - st.x;
    var dy = sat.y - st.y;
    var dz = sat.z - st.z;
    var mag = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var sr = Math.sqrt(st.x * st.x + st.y * st.y + st.z * st.z);
    if (mag === 0 || sr === 0) return 0;
    var dot = (dx * st.x + dy * st.y + dz * st.z) / (mag * sr);
    if (dot > 1) dot = 1;
    if (dot < -1) dot = -1;
    return Math.asin(dot);
  }

  function frontPath(sample, n) {
    var d = "";
    var drawing = false;
    for (var i = 0; i <= n; i++) {
      var p = sample(i, n);
      if (p.z < 0) {
        drawing = false;
        continue;
      }
      var s = toScreen(p);
      d += (drawing ? "L" : "M") + s.x.toFixed(1) + " " + s.y.toFixed(1);
      drawing = true;
    }
    return d;
  }

  function updateLandmasses(spin) {
    if (!landEl) return;
    var continents = [
      [[72,-165],[68,-140],[60,-130],[55,-125],[50,-128],[48,-123],[42,-124],[38,-118],[32,-117],[28,-110],[23,-105],[18,-100],[15,-92],[20,-88],[18,-85],[15,-83],[10,-84],[8,-78],[9,-75],[12,-72],[8,-66],[10,-60],[7,-58],[5,-52],[12,-48],[18,-62],[25,-80],[30,-82],[25,-97],[30,-105],[35,-115],[45,-123],[55,-130],[62,-145]],
      [[12,-72],[8,-75],[2,-78],[-5,-80],[-12,-78],[-20,-75],[-28,-72],[-38,-70],[-52,-68],[-55,-62],[-48,-53],[-38,-50],[-28,-48],[-18,-44],[-8,-40],[0,-48],[5,-55],[8,-65]],
      [[72,-10],[70,25],[68,45],[62,60],[58,70],[55,85],[52,95],[50,110],[45,125],[40,135],[35,140],[30,130],[25,120],[20,110],[15,105],[10,100],[5,105],[0,110],[-5,115],[-8,130],[-5,140],[2,145],[8,140],[15,125],[20,115],[25,105],[30,95],[35,85],[40,75],[45,65],[50,55],[55,45],[60,35],[65,25],[70,15]],
      [[37,-10],[35,-5],[36,5],[33,12],[30,20],[25,32],[20,38],[12,44],[5,42],[-2,40],[-10,40],[-18,36],[-25,33],[-34,28],[-35,18],[-30,12],[-20,10],[-10,12],[0,10],[8,5],[15,-5],[25,-10],[32,-8]],
      [[60,-8],[58,-5],[55,-3],[52,0],[50,5],[48,8],[45,10],[43,15],[40,18],[38,25],[42,30],[45,35],[48,40],[50,45],[55,40],[58,30],[60,20]],
      [[-12,112],[-18,115],[-25,114],[-32,116],[-35,122],[-34,135],[-31,145],[-25,153],[-18,147],[-15,135],[-12,125]],
      [[-40,172],[-44,170],[-46,168],[-43,174],[-40,176]]
    ];
    var html = "";
    for (var p = 0; p < continents.length; p++) {
      var poly = continents[p], points = [];
      for (var e = 0; e < poly.length; e++) {
        var a = poly[e], b = poly[(e + 1) % poly.length];
        for (var j = 0; j < 5; j++) {
          var u = j / 5;
          points.push(earthPoint((a[0] + (b[0] - a[0]) * u) * Math.PI / 180, (a[1] + (b[1] - a[1]) * u) * Math.PI / 180, spin));
        }
      }
      var run = "";
      for (var q = 0; q <= points.length; q++) {
        var pt = points[q % points.length];
        if (q < points.length && pt.z >= 0) {
          var s = toScreen(pt);
          run += (run ? "L" : "M") + s.x.toFixed(1) + " " + s.y.toFixed(1);
        } else if (run) {
          html += '<path d="' + run + 'Z"/>';
          run = "";
        }
      }
    }
    landEl.innerHTML = html;
  }

  function updatePlanetGrid(spin) {
    var grid = document.getElementById("planetGrid");
    if (!grid) return;
    var d = "";
    var meridians = 6;
    var meridiansN = 32;
    for (var m = 0; m < meridians; m++) {
      var lon = (m * Math.PI * 2) / meridians;
      d += frontPath(function (i, n) {
        return earthPoint(-Math.PI / 2 + (i / n) * Math.PI, lon, spin);
      }, meridiansN);
    }
    var parallels = [-Math.PI / 3, -Math.PI / 6, 0, Math.PI / 6, Math.PI / 3];
    var parallelsN = 48;
    for (var k = 0; k < parallels.length; k++) {
      var lat = parallels[k];
      d += frontPath(function (i, n) {
        return earthPoint(lat, (i / n) * Math.PI * 2, spin);
      }, parallelsN);
    }
    grid.setAttribute("d", d);
  }

  function pathFromThetas(thetas) {
    var d = "";
    for (var i = 0; i < thetas.length; i++) {
      var s = toScreen(satPos(thetas[i]));
      d += (i === 0 ? "M" : "L") + s.x.toFixed(2) + " " + s.y.toFixed(2);
    }
    return d;
  }

  function buildOrbit() {
    var n = 360;
    var step = (Math.PI * 2) / n;
    var frontSegs = [[]];
    var backSegs = [[]];
    var prevFront = null;
    for (var i = 0; i <= n; i++) {
      var th = (i % n) * step;
      var front = satPos(th).z >= 0;
      if (prevFront === null) {
        (front ? frontSegs : backSegs)[0].push(th);
      } else if (front === prevFront) {
        (front ? frontSegs : backSegs)[front ? frontSegs.length - 1 : backSegs.length - 1].push(th);
      } else {
        (prevFront ? frontSegs : backSegs)[(prevFront ? frontSegs : backSegs).length - 1].push(th);
        if (front) frontSegs.push([th]);
        else backSegs.push([th]);
      }
      prevFront = front;
    }
    function segsToPath(segs) {
      return segs.filter(function (s) { return s.length > 1; }).map(pathFromThetas).join("");
    }
    orbitBack.setAttribute("d", segsToPath(backSegs));
    orbitFront.setAttribute("d", segsToPath(frontSegs));
  }

  function fitViewBox() {
    var svg = document.querySelector(".scene");
    if (!svg) return;
    var w = window.innerWidth || 1440;
    var h = window.innerHeight || 900;
    var aspect = w / h;
    if (aspect >= 1.25) {
      svg.setAttribute("viewBox", "0 0 1440 900");
      return;
    }
    var vbW = aspect >= 0.75 ? 1000 : 720;
    var vbH = vbW / aspect;
    var vbX = CX - vbW / 2;
    var vbY = CY - vbH * 0.40;
    svg.setAttribute("viewBox", vbX.toFixed(1) + " " + vbY.toFixed(1) + " " + vbW.toFixed(1) + " " + vbH.toFixed(1));
  }

  function buildPlanet() {
    var disk = document.getElementById("planetDisk");
    var atmo = document.getElementById("planetAtmosphere");
    var limb = document.getElementById("planetLimb");
    disk.setAttribute("cx", CX);
    disk.setAttribute("cy", CY);
    disk.setAttribute("r", R);
    atmo.setAttribute("cx", CX);
    atmo.setAttribute("cy", CY);
    atmo.setAttribute("r", R + 7);
    var a0 = (-122 * Math.PI) / 180;
    var a1 = (-55 * Math.PI) / 180;
    var x0 = CX + R * Math.cos(a0);
    var y0 = CY + R * Math.sin(a0);
    var x1 = CX + R * Math.cos(a1);
    var y1 = CY + R * Math.sin(a1);
    limb.setAttribute("d", "M " + x0.toFixed(2) + " " + y0.toFixed(2) + " A " + R + " " + R + " 0 0 1 " + x1.toFixed(2) + " " + y1.toFixed(2));
  }

  function buildStation() {
    stationEl.innerHTML = '<circle class="station-body" r="5.2" cx="0" cy="0"/>';
  }

  function updateStation(st) {
    var s = toScreen(st);
    stationEl.setAttribute("transform", "translate(" + s.x.toFixed(2) + " " + s.y.toFixed(2) + ")");
    var hidden = occluded(st);
    var behind = st.z < 0;
    stationEl.classList.toggle("is-hidden", hidden);
    stationEl.classList.toggle("is-behind", !hidden && behind);
  }

  // Best camera-facing pass (station and satellite both in front, el > mask).
  function findPassTime() {
    var bestT = 0;
    var bestEl = -Math.PI;
    var dt = 0.02;
    for (var t = 0; t < EARTH_PERIOD; t += dt) {
      var spin = ((t / EARTH_PERIOD) * Math.PI * 2) % (Math.PI * 2);
      var theta = ((t / PERIOD) * Math.PI * 2) % (Math.PI * 2);
      var sat = satPos(theta);
      var st = earthPoint(ST_LAT, ST_LON, spin);
      if (occluded(sat) || occluded(st)) continue;
      var el = elevation(st, sat);
      if (el > bestEl) {
        bestEl = el;
        bestT = t;
      }
    }
    return bestT;
  }

  var pulses = [];
  var lastSpawn = -999;
  var UPLINK = 1;
  var DOWNLINK = -1;
  var PULSE_DUR = 0.16;
  var SPAWN_EVERY = 0.18;

  function clearPulses() {
    pulses = [];
    pulsesEl.innerHTML = "";
  }

  function spawnPair(time) {
    pulses.push({ t0: time, dir: DOWNLINK, dur: PULSE_DUR });
    pulses.push({ t0: time + 0.08, dir: UPLINK, dur: PULSE_DUR });
  }

  function renderPulses(time, st, sat, passing) {
    if (passing && time - lastSpawn >= SPAWN_EVERY) {
      spawnPair(time);
      lastSpawn = time;
    }
    if (!passing && pulses.length === 0) {
      pulsesEl.innerHTML = "";
      return;
    }
    var html = "";
    var keep = [];
    for (var i = 0; i < pulses.length; i++) {
      var p = pulses[i];
      var u = (time - p.t0) / p.dur;
      if (u < 0 || u > 1) continue;
      keep.push(p);
      var tt = p.dir === UPLINK ? u : 1 - u;
      var x = st.x + (sat.x - st.x) * tt;
      var y = st.y + (sat.y - st.y) * tt;
      var fade = 1 - Math.abs(u - 0.5) * 1.4;
      if (fade < 0) fade = 0;
      html +=
        '<circle class="pulse" cx="' +
        x.toFixed(2) +
        '" cy="' +
        y.toFixed(2) +
        '" r="2.1" opacity="' +
        fade.toFixed(2) +
        '"/>';
    }
    pulses = keep;
    pulsesEl.innerHTML = html;
  }

  function render(time, opts) {
    opts = opts || {};
    var reduced = !!opts.reduced;
    var theta = ((time / PERIOD) * Math.PI * 2) % (Math.PI * 2);
    if (theta < 0) theta += Math.PI * 2;
    var spin = ((time / EARTH_PERIOD) * Math.PI * 2) % (Math.PI * 2);
    if (spin < 0) spin += Math.PI * 2;
    updatePlanetGrid(spin);\n    updateLandmasses(spin);
    var p = satPos(theta);
    var st = earthPoint(ST_LAT, ST_LON, spin);
    var s = toScreen(p);
    var stS = toScreen(st);
    var satHidden = occluded(p);
    var stHidden = occluded(st);
    var inView = elevation(st, p) > MASK;
    var passing = inView && !satHidden && !stHidden;

    satEl.setAttribute("transform", "translate(" + s.x.toFixed(2) + " " + s.y.toFixed(2) + ")");
    satEl.classList.toggle("is-hidden", satHidden);
    satEl.classList.toggle("is-behind", !satHidden && p.z < 0);

    updateStation(st);

    if (passing) {
      linkEl.setAttribute("d", "M " + stS.x.toFixed(2) + " " + stS.y.toFixed(2) + " L " + s.x.toFixed(2) + " " + s.y.toFixed(2));
      linkEl.classList.add("is-on");
    } else {
      linkEl.classList.remove("is-on");
    }

    if (reduced) {
      clearPulses();
    } else {
      renderPulses(time, stS, s, passing);
    }
  }

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var playing = !reduced;
  var epoch = 0;
  var passTime = 0;
  var startOffset = 0;

  fitViewBox();
  buildPlanet();
  buildOrbit();
  buildStation();
  passTime = findPassTime();
  startOffset = passTime - 0.35;
  if (startOffset < 0) startOffset += EARTH_PERIOD;
  updatePlanetGrid(0);
  window.addEventListener("resize", fitViewBox);

  if (reduced) {
    render(passTime, { reduced: true });
  } else {
    epoch = performance.now() / 1000 - startOffset;
    function tick(now) {
      if (!playing) return;
      render(now / 1000 - epoch);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  window.__scene = {
    period: PERIOD,
    earthPeriod: EARTH_PERIOD,
    passTime: passTime,
    startOffset: startOffset,
    setTime: function (t, opts) {
      playing = false;
      opts = opts || {};
      if (opts.seedPulses) {
        pulses = [];
        lastSpawn = t - 0.1;
        spawnPair(t - 0.1);
      }
      render(t, opts);
    },
    still: function (t) {
      return window.__scene.setTime(t, { seedPulses: true });
    },
    resetPulses: function () {
      pulses = [];
      lastSpawn = -999;
    },
    pause: function () {
      playing = false;
    },
    play: function () {
      if (reduced) return;
      playing = true;
      epoch = performance.now() / 1000 - (window.__scene._t || startOffset);
      requestAnimationFrame(function tick(now) {
        if (!playing) return;
        window.__scene._t = now / 1000 - epoch;
        render(window.__scene._t);
        requestAnimationFrame(tick);
      });
    },
  };
})();
