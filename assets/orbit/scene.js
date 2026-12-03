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
  var ST_LAT = (-40 * Math.PI) / 180;
  var ST_LON = (12 * Math.PI) / 180;
  var MASK = (10 * Math.PI) / 180;

  var orbitBack = document.getElementById("orbitBack");
  var orbitFront = document.getElementById("orbitFront");
  var satEl = document.getElementById("sat");
  var stationEl = document.getElementById("station");
  var linkEl = document.getElementById("link");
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

  function updatePlanetGrid(spin) {
    var grid = document.getElementById("planetGrid");
    if (!grid) return;
    var d = "";
    var meridians = 12;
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
    stationEl.innerHTML =
      '<circle class="station-body" r="3.4" cx="0" cy="0"/>' +
      '<rect class="station-body" x="-1.5" y="-12" width="3" height="12" rx="0.6"/>' +
      '<path class="station-dish" d="M 11 -22 Q 0 -7 -11 -22"/>';
  }

  function updateStation(st, sat, passing) {
    var s = toScreen(st);
    var ang;
    if (passing) {
      var satS = toScreen(sat);
      ang = (Math.atan2(satS.y - s.y, satS.x - s.x) * 180) / Math.PI + 90;
    } else {
      ang = (Math.atan2(s.y - CY, s.x - CX) * 180) / Math.PI + 90;
    }
    stationEl.setAttribute("transform", "translate(" + s.x.toFixed(2) + " " + s.y.toFixed(2) + ") rotate(" + ang.toFixed(2) + ")");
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
    updatePlanetGrid(spin);
    var p = satPos(theta);
    var st = earthPoint(ST_LAT, ST_LON, spin);
    var s = toScreen(p);
    var stS = toScreen(st);
    var satHidden = occluded(p);
    var stHidden = occluded(st);
    var inView = elevation(st, p) > MASK;
    var passing = inView && !satHidden && !stHidden;

    satEl.setAttribute("transform", "translate(" + s.x.toFixed(2) + " " + s.y.toFixed(2) + ") scale(0.6)");
    satEl.classList.toggle("is-hidden", satHidden);
    satEl.classList.toggle("is-behind", !satHidden && p.z < 0);

    updateStation(st, p, passing);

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
