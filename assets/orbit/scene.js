(function () {
  "use strict";

  var CX = 720;
  var CY = 440;
  var R = 240;
  var RO = 480;
  var INC = (40 * Math.PI) / 180;
  var NODE = (20 * Math.PI) / 180;
  var ST_LAT = (-40 * Math.PI) / 180;
  var ST_LON = (12 * Math.PI) / 180;
  var PERIOD = 36;
  var EARTH_PERIOD = 90;
  var AXIAL_TILT = (23.4 * Math.PI) / 180;
  var PASS_THETA = (96 * Math.PI) / 180;
  var PASS_WINDOW = (18 * Math.PI) / 180;
  var START_BEFORE_PASS = 7;

  var station = {
    x: R * Math.cos(ST_LAT) * Math.sin(ST_LON),
    y: R * Math.sin(ST_LAT),
    z: R * Math.cos(ST_LAT) * Math.cos(ST_LON),
  };

  var orbitBack = document.getElementById("orbitBack");
  var orbitFront = document.getElementById("orbitFront");
  var satEl = document.getElementById("sat");
  var stationEl = document.getElementById("station");
  var linkEl = document.getElementById("link");
  var pulsesEl = document.getElementById("pulses");

  function satPos(theta) {
    var x = RO * Math.cos(theta);
    var y = -RO * Math.sin(theta) * Math.sin(INC);
    var z = RO * Math.sin(theta) * Math.cos(INC);
    return {
      x: x * Math.cos(NODE) + z * Math.sin(NODE),
      y: y,
      z: -x * Math.sin(NODE) + z * Math.cos(NODE),
    };
  }

  function toScreen(p) {
    return { x: CX + p.x, y: CY - p.y, z: p.z };
  }

  function occluded(p) {
    return p.z < 0 && p.x * p.x + p.y * p.y < R * R;
  }

  // Surface point after west-to-east spin and a modest axial tilt.
  // Longitude increases with time so features on the near side drift east (to the right).
  function earthPoint(lat, lon, spin) {
    var lon2 = lon + spin;
    var x = R * Math.cos(lat) * Math.sin(lon2);
    var y = R * Math.sin(lat);
    var z = R * Math.cos(lat) * Math.cos(lon2);
    var c = Math.cos(AXIAL_TILT);
    var s = Math.sin(AXIAL_TILT);
    return { x: x, y: y * c - z * s, z: y * s + z * c };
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

  function angleDiff(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function inPass(theta) {
    return Math.abs(angleDiff(theta, PASS_THETA)) <= PASS_WINDOW;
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
        // include the crossing in both so the stroke meets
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
    // Taller screens: zoom in on the planet so the scene fills the viewport.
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
    // Lit limb, upper left (from about 210° to 300° in screen space, y-down)
    var a0 = (-122 * Math.PI) / 180;
    var a1 = (-55 * Math.PI) / 180;
    var x0 = CX + R * Math.cos(a0);
    var y0 = CY + R * Math.sin(a0);
    var x1 = CX + R * Math.cos(a1);
    var y1 = CY + R * Math.sin(a1);
    limb.setAttribute("d", "M " + x0.toFixed(2) + " " + y0.toFixed(2) + " A " + R + " " + R + " 0 0 1 " + x1.toFixed(2) + " " + y1.toFixed(2));
  }

  function buildStation() {
    var s = toScreen(station);
    var over = toScreen(satPos(PASS_THETA));
    var ang = (Math.atan2(over.y - s.y, over.x - s.x) * 180) / Math.PI;
    stationEl.innerHTML =
      '<g transform="translate(' +
      s.x.toFixed(2) +
      " " +
      s.y.toFixed(2) +
      ") rotate(" +
      ang.toFixed(2) +
      ')">' +
      '<circle class="station-body" r="3.4" cx="0" cy="0"/>' +
      '<rect class="station-body" x="-1.5" y="-12" width="3" height="12" rx="0.6"/>' +
      '<path class="station-dish" d="M 11 -22 Q 0 -7 -11 -22"/>' +
      "</g>";
  }

  var pulses = [];
  var lastSpawn = -999;
  var UPLINK = 1;
  var DOWNLINK = -1;
  var PULSE_DUR = 0.62;
  var SPAWN_EVERY = 0.72;

  function clearPulses() {
    pulses = [];
    pulsesEl.innerHTML = "";
  }

  function spawnPair(time) {
    pulses.push({ t0: time, dir: DOWNLINK, dur: PULSE_DUR });
    pulses.push({ t0: time + 0.3, dir: UPLINK, dur: PULSE_DUR });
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
      var t = p.dir === UPLINK ? u : 1 - u;
      var x = st.x + (sat.x - st.x) * t;
      var y = st.y + (sat.y - st.y) * t;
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
    var spin = reduced ? 0 : ((time / EARTH_PERIOD) * Math.PI * 2) % (Math.PI * 2);
    updatePlanetGrid(spin);
    var p = satPos(theta);
    var s = toScreen(p);
    var st = toScreen(station);
    var hidden = occluded(p);
    var behind = p.z < 0;
    var passing = !reduced && !hidden && inPass(theta);

    satEl.setAttribute("transform", "translate(" + s.x.toFixed(2) + " " + s.y.toFixed(2) + ")");
    satEl.classList.toggle("is-hidden", hidden);
    satEl.classList.toggle("is-behind", !hidden && behind);

    if (reduced || passing) {
      linkEl.setAttribute("d", "M " + st.x.toFixed(2) + " " + st.y.toFixed(2) + " L " + s.x.toFixed(2) + " " + s.y.toFixed(2));
      linkEl.classList.add("is-on");
    } else {
      linkEl.classList.remove("is-on");
    }

    if (reduced) {
      clearPulses();
    } else {
      renderPulses(time, st, s, passing);
    }
  }

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var playing = !reduced;
  var epoch = 0;
  var passTime = (PASS_THETA / (Math.PI * 2)) * PERIOD;
  var startOffset = passTime - START_BEFORE_PASS;
  if (startOffset < 0) startOffset += PERIOD;

  fitViewBox();
  buildPlanet();
  updatePlanetGrid(0);
  buildOrbit();
  buildStation();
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
    passTime: passTime,
    startOffset: startOffset,
    setTime: function (t, opts) {
      playing = false;
      opts = opts || {};
      if (opts.seedPulses) {
        pulses = [];
        lastSpawn = t - 0.35;
        spawnPair(t - 0.35);
      }
      render(t);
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
