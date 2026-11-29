"""Loading screen: 3D math surfaces slowly morphing into one another, each with its formula.
Pure HTML canvas, no network. Runs in the browser, so it keeps moving while Python is busy."""
import streamlit as st

MIN_SHOW_S = 3.0     # shortest time the start-up screen stays up, seconds. 0 = gone as soon as loaded.

_HTML = r"""
<style>
  html, body { margin: 0; background: transparent; }
  #card { position: relative; height: __H__px; border-radius: 14px; overflow: hidden;
          background: radial-gradient(120% 90% at 50% 35%, #1d2530 0%, #0d1117 70%); }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .f { position: absolute; left: 0; right: 0; bottom: 46px; text-align: center; color: #e8e2d4;
       font: italic 24px/1.2 "Cambria Math", "STIX Two Math", Georgia, "Times New Roman", serif;
       letter-spacing: 0.3px; }
  .f sup { font-size: 0.62em; }
  .f .n { font-style: normal; }
  #msg { position: absolute; left: 0; right: 0; bottom: 16px; text-align: center; color: #8d97a5;
         font: 13px/1 system-ui, sans-serif; letter-spacing: 1.5px; text-transform: uppercase; }
  #name { position: absolute; left: 0; right: 0; top: 16px; text-align: center; color: #8d97a5;
          font: 13px/1 system-ui, sans-serif; letter-spacing: 1.5px; text-transform: uppercase; }
</style>
<div id="card">
  <canvas id="c"></canvas>
  <div id="name"></div>
  <div class="f" id="fa"></div><div class="f" id="fb"></div>
  <div id="msg">__MSG__</div>
</div>
<script>
(function () {
  var S = [
    { n: "Ripple",       h: "z = <span class='n'>sin</span>(3r) / 3r",
      f: function (x, y) { var r = 3 * Math.hypot(x, y) * 3 + 1e-6; return Math.sin(r) / r * 1.05 - 0.15; } },
    { n: "Egg crate",    h: "z = <span class='n'>sin</span>(x) · <span class='n'>cos</span>(y)",
      f: function (x, y) { return 0.55 * Math.sin(3.6 * x) * Math.cos(3.6 * y); } },
    { n: "Saddle",       h: "z = x<sup>2</sup> − y<sup>2</sup>",
      f: function (x, y) { return 0.8 * (x * x - y * y); } },
    { n: "Gaussian",     h: "z = e<sup>−(x² + y²)</sup>",
      f: function (x, y) { return 1.1 * Math.exp(-4.5 * (x * x + y * y)) - 0.25; } },
    { n: "Monkey saddle", h: "z = x<sup>3</sup> − 3xy<sup>2</sup>",
      f: function (x, y) { return 0.75 * (x * x * x - 3 * x * y * y); } },
    { n: "Rose wave",    h: "z = r · <span class='n'>cos</span>(5θ) · e<sup>−r²</sup>",
      f: function (x, y) { var r = Math.hypot(x, y) * 1.9, t = Math.atan2(y, x);
                           return 1.5 * r * Math.cos(5 * t) * Math.exp(-r * r); } },
    { n: "Twist",        h: "z = <span class='n'>sin</span>(x · y)",
      f: function (x, y) { return 0.6 * Math.sin(5.5 * x * y); } },
    { n: "Standing wave", h: "z = <span class='n'>cos</span>(r) · e<sup>−r/4</sup>",
      f: function (x, y) { var r = Math.hypot(x, y) * 11; return 0.75 * Math.cos(r) * Math.exp(-r / 5); } }
  ];
  var HOLD = 2600, MORPH = 3400, N = 46;
  var cv = document.getElementById("c"), g = cv.getContext("2d");
  var fa = document.getElementById("fa"), fb = document.getElementById("fb"), nm = document.getElementById("name");
  var Z = S.map(function (s) {
    var a = new Float32Array((N + 1) * (N + 1));
    for (var j = 0; j <= N; j++) for (var i = 0; i <= N; i++)
      a[j * (N + 1) + i] = s.f(-1 + 2 * i / N, -1 + 2 * j / N);
    return a;
  });
  function size() {
    var d = window.devicePixelRatio || 1;
    cv.width = cv.clientWidth * d; cv.height = cv.clientHeight * d;
  }
  size(); window.addEventListener("resize", size);
  function ease(t) { return t * t * t * (t * (6 * t - 15) + 10); }
  var PX = new Float32Array((N + 1) * (N + 1)), PY = new Float32Array((N + 1) * (N + 1)),
      PD = new Float32Array((N + 1) * (N + 1)), ZZ = new Float32Array((N + 1) * (N + 1));
  var order = []; for (var q = 0; q < N * N; q++) order.push(q);
  var t0 = performance.now();
  function frame(now) {
    var T = Math.max(0, now - t0), per = HOLD + MORPH, k = Math.floor(T / per) % S.length, k2 = (k + 1) % S.length;
    var u = T % per, m = u < HOLD ? 0 : ease((u - HOLD) / MORPH);
    fa.innerHTML = S[k].h; fb.innerHTML = S[k2].h;
    fa.style.opacity = 1 - m; fb.style.opacity = m;
    nm.textContent = m < 0.5 ? S[k].n : S[k2].n; nm.style.opacity = Math.abs(1 - 2 * m);
    var A = Z[k], B = Z[k2], W = cv.width, H = cv.height;
    var yaw = T * 0.00022, ca = Math.cos(yaw), sa = Math.sin(yaw), tilt = 1.02, ct = Math.cos(tilt), st = Math.sin(tilt);
    var sc = Math.min(W * 0.27, H * 0.37), cx = W / 2, cy = H * 0.47;
    for (var j = 0; j <= N; j++) for (var i = 0; i <= N; i++) {
      var id = j * (N + 1) + i, x = -1 + 2 * i / N, y = -1 + 2 * j / N, z = A[id] + (B[id] - A[id]) * m;
      ZZ[id] = z;
      var xr = x * ca - y * sa, yr = x * sa + y * ca;
      var yv = yr * ct - z * st, dz = yr * st + z * ct, p = 3.4 / (3.4 + yv);
      PX[id] = cx + xr * sc * p; PY[id] = cy - (dz * 0.9 - 0.0) * sc * p + yv * 0.0; PD[id] = yv;
    }
    order.sort(function (a, b) {
      var ja = (a / N) | 0, ia = a % N, jb = (b / N) | 0, ib = b % N;
      return PD[jb * (N + 1) + ib] - PD[ja * (N + 1) + ia];
    });
    g.clearRect(0, 0, W, H); g.lineWidth = Math.max(1, W / 1400); g.lineJoin = "round";
    for (var o = 0; o < order.length; o++) {
      var c = order[o], jj = (c / N) | 0, ii = c % N;
      var a0 = jj * (N + 1) + ii, a1 = a0 + 1, a2 = a0 + N + 2, a3 = a0 + N + 1;
      var zm = (ZZ[a0] + ZZ[a1] + ZZ[a2] + ZZ[a3]) / 4, h = Math.max(0, Math.min(1, zm / 1.3 + 0.5));
      var sl = (ZZ[a1] - ZZ[a0]) * ca * 6 - (ZZ[a3] - ZZ[a0]) * sa * 6, li = Math.max(-1, Math.min(1, sl));
      var hue = 205 - 170 * h, lum = 34 + 22 * h + 14 * li;
      g.fillStyle = "hsl(" + hue + ",62%," + lum + "%)";
      g.strokeStyle = "hsla(" + hue + ",70%," + (lum + 16) + "%,0.55)";
      g.beginPath(); g.moveTo(PX[a0], PY[a0]); g.lineTo(PX[a1], PY[a1]); g.lineTo(PX[a2], PY[a2]); g.lineTo(PX[a3], PY[a3]);
      g.closePath(); g.fill(); g.stroke();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
</script>
"""


def show(message="Loading", height=460):
    """Render the loading screen in the current Streamlit container."""
    st.iframe(_HTML.replace("__H__", str(height)).replace("__MSG__", message), height=height + 4)
