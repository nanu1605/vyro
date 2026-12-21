// What moves on the website (3.2): one script of its own, inline under the page's nonce, with no
// library. It runs only what is on the screen, stops with the tab hidden, and stands still on
// Pause or where the system asks for less motion. Its readings are a made-up PC's, said so beside
// them. Without it, every page reads the same, still. It keeps nothing in the browser.

/** Frame times (ms) of the two lanes on the home page (constructed): 120 frames in 2 seconds
 * each, so 60 a second on average both. The second has three slow ones. */
export const LANES = {
  steady: Array.from({ length: 120 }, (_, i) => 1000 / 60 + 0.5 * Math.sin(i * 1.7) - (0.5 / 120) * Array.from({ length: 120 }, (_, k) => Math.sin(k * 1.7)).reduce((a, b) => a + b, 0)),
  uneven: Array.from({ length: 120 }, (_, i) => (i === 31 || i === 66 || i === 104 ? 90 : (2000 - 270) / 117)),
};

/** The average and the 1% low of `frames`, as Clokrix counts them (clokrix-core gaming/stats.rs):
 * the low is the rate at the 99th percentile frame time. */
export function rates(frames: readonly number[]): { average: number; low: number } {
  const sorted = [...frames].sort((a, b) => a - b);
  const at = sorted[Math.min(sorted.length, Math.max(1, Math.ceil(0.99 * sorted.length))) - 1]!;
  return { average: Math.round((1000 * frames.length) / frames.reduce((a, b) => a + b, 0)), low: Math.round(1000 / at) };
}

/** The script, as text for the page. No backtick, no "</" in it. */
export const MOTION = String.raw`(function () {
'use strict';
var doc = document, root = doc.documentElement, M = '#ff2e93', C = '#22d3ee';
function $(q, on) { return (on || doc).querySelector(q); }
function $$(q, on) { return Array.prototype.slice.call((on || doc).querySelectorAll(q)); }
function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
function mix(a, b, k) { return a + (b - a) * k; }

// Playing, unless the system asks for less motion. Pause and Play are for the page they are
// pressed on: nothing is kept in the browser (the Privacy page says what is, site.ts).
var playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
root.dataset.motion = playing ? 'on' : 'off';
root.classList.add('js');
// Should any of this fail, nothing stays waiting to come in.
addEventListener('error', function () { root.classList.remove('js'); });

// The scenes: each draws while it shows. draw(dt, t) in seconds; dt is 0 for a still.
var scenes = [], raf = 0, last = 0, clock = 0;
function scene(el, draw) {
  var s = { el: el, draw: draw, shown: false };
  scenes.push(s);
  seen.observe(el);
  return s;
}
var seen = new IntersectionObserver(function (es) {
  es.forEach(function (e) {
    scenes.forEach(function (s) { if (s.el === e.target) { s.shown = e.isIntersecting; if (s.shown && !playing) s.draw(0, clock); } });
  });
  run();
}, { rootMargin: '80px' });
function frame(now) {
  var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now; clock += dt;
  var any = false;
  step(dt, clock);
  scenes.forEach(function (s) { if (s.shown) { any = true; s.draw(dt, clock); } });
  raf = any && playing && !doc.hidden ? requestAnimationFrame(frame) : 0;
  if (!raf) last = 0;
}
function run() { if (!raf && playing && !doc.hidden) raf = requestAnimationFrame(frame); }
function still() { scenes.forEach(function (s) { if (s.shown) s.draw(0, clock); }); }
doc.addEventListener('visibilitychange', run);

// A canvas as big as it shows, at most 1.5 device pixels a pixel.
function fit(c) {
  var k = Math.min(1.5, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight, g = c.getContext('2d');
  if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
  g.setTransform(k, 0, 0, k, 0, 0);
  return { g: g, w: w, h: h };
}

// The made-up PC: its load, and what follows it.
var pc = { load: 0.6, held: 0, cpu: 0.4, gpu: 0.7, cpuT: 55, gpuT: 63, fps: 144, rpm: 1100, boot: 0, frames: [] };
for (var i = 0; i < 64; i++) pc.frames.push(6.9 + Math.sin(i * 2.1) * 0.5);
var since = 0;
function step(dt, t) {
  pc.boot += dt;
  var goal = pc.held ? 1 : 0.6 + 0.09 * Math.sin(t * 0.7) + 0.05 * Math.sin(t * 2.3);
  pc.load += (goal - pc.load) * Math.min(1, dt * 2.6);
  pc.gpu = clamp(pc.load * 1.02 + 0.02 * Math.sin(t * 5.1), 0, 1);
  pc.cpu = clamp(pc.load * 0.78 - 0.06 + 0.05 * Math.sin(t * 3.7), 0, 1);
  pc.gpuT += (36 + pc.load * 46 - pc.gpuT) * Math.min(1, dt * 0.7);
  pc.cpuT += (38 + pc.load * 36 - pc.cpuT) * Math.min(1, dt * 0.8);
  pc.rpm += (520 + pc.load * pc.load * 1500 - pc.rpm) * Math.min(1, dt * 0.9);
  pc.fps = 172 - 84 * pc.load * pc.load * pc.load + 2.5 * Math.sin(t * 4.3);
  since += dt;
  if (since > 0.045) { since = 0; pc.frames.push(1000 / pc.fps * (1 + 0.09 * Math.sin(t * 61) + (pc.held && Math.sin(t * 9) > 0.93 ? 0.7 : 0))); pc.frames.shift(); }
}

// --- The road, at night. ---
function Road(canvas, o) {
  var stars = [], town = [], posts = 14, run = 0, turn = 0, wants = 0;
  var rnd = (function (s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(o.seed || 7);
  for (var i = 0; i < (o.stars || 80); i++) stars.push({ a: Math.PI * (1.02 + rnd() * 0.96), r: rnd(), v: 0.25 + rnd(), c: rnd() < 0.16 ? M : rnd() < 0.2 ? C : '#ffffff' });
  for (var x = -1.3; x < 1.3; ) { var w = 0.025 + rnd() * 0.06; town.push({ x: x, w: w, h: 0.05 + rnd() * rnd() * 0.24, s: rnd() }); x += w + rnd() * 0.012; }
  if (o.follow) o.follow.addEventListener('pointermove', function (e) { var r = o.follow.getBoundingClientRect(); wants = (e.clientX - r.left) / r.width - 0.5; });
  return function (dt, t, steer) {
    var f = fit(canvas), g = f.g, W = f.w, H = f.h, speed = o.speed ? o.speed() : 1;
    if (!W || !H) return;
    run += dt * speed * 5.5;
    turn += ((steer == null ? wants + 0.12 * Math.sin(t * 0.4) : steer) - turn) * Math.min(1, dt * 3.2 || (steer == null ? 0 : 1));
    var hy = H * (o.horizon || 0.56), cx = W / 2, vx = cx - turn * W * 0.34, half = o.half || 0.62;
    g.fillStyle = '#07080c'; g.fillRect(0, 0, W, H);
    [[vx - W * 0.3, '34,211,238'], [vx + W * 0.3, '255,46,147']].forEach(function (p) {
      var glow = g.createRadialGradient(p[0], hy, 0, p[0], hy, W * 0.42);
      glow.addColorStop(0, 'rgba(' + p[1] + ',0.20)'); glow.addColorStop(1, 'rgba(' + p[1] + ',0)');
      g.fillStyle = glow; g.fillRect(0, 0, W, hy);
    });
    // What the speed pulls out of the sky.
    g.lineCap = 'round';
    stars.forEach(function (s) {
      s.r += dt * s.v * speed * 0.16 * (0.25 + s.r); if (s.r > 1) s.r = 0.02;
      var R = Math.max(W, H) * 0.95, a = s.r * R, b = Math.max(0, s.r - 0.02 - 0.05 * speed * s.r) * R;
      g.globalAlpha = Math.min(0.85, s.r * 1.5); g.strokeStyle = s.c; g.lineWidth = 0.6 + s.r * 1.6;
      g.beginPath(); g.moveTo(vx + Math.cos(s.a) * b, hy + Math.sin(s.a) * b); g.lineTo(vx + Math.cos(s.a) * a, hy + Math.sin(s.a) * a); g.stroke();
    });
    g.globalAlpha = 1;
    // Quiet behind the words.
    if (o.words) { var dim = g.createLinearGradient(0, 0, W * 0.72, 0); dim.addColorStop(0, 'rgba(7,8,12,0.86)'); dim.addColorStop(0.6, 'rgba(7,8,12,0.7)'); dim.addColorStop(1, 'rgba(7,8,12,0)'); }
    // The town on the horizon.
    town.forEach(function (b) {
      var bx = vx + b.x * W * 0.62, bw = b.w * W * 0.62, bh = b.h * H * 0.62;
      g.fillStyle = b.s < 0.5 ? '#10141f' : '#0c1019'; g.fillRect(bx, hy - bh, bw + 1, bh);
      g.fillStyle = b.s < 0.24 ? M : b.s < 0.5 ? C : '#8f9ab3'; g.globalAlpha = 0.55;
      for (var y = hy - bh + 5; y < hy - 5; y += 8) for (var k = bx + 3; k < bx + bw - 3; k += 6) if ((Math.sin(k * 12.9 - bx * 12.9 + y * 78.2 + b.s * 99) * 43758.5) % 1 > 0.62) g.fillRect(k, y, 2, 2.6);
      g.globalAlpha = 1;
    });
    // The ground and the road: d is how far, 1 at the bottom of the screen.
    function py(d) { return hy + (H - hy) / d; }
    function px(side, d) { return mix(vx, cx + side * W * half, 1 / d) + turn * W * 0.5 * (1 / d - 1 / (d * d)); }
    g.fillStyle = '#090b11'; g.fillRect(0, hy, W, H - hy);
    function strip(side, wide, colour) {
      g.fillStyle = colour; g.beginPath();
      for (var i = 0; i <= 48; i++) { var d = Math.pow(1.11, i); g.lineTo(px(side - wide, d), py(d)); }
      for (i = 48; i >= 0; i--) { d = Math.pow(1.11, i); g.lineTo(px(side + wide, d), py(d)); }
      g.closePath(); g.fill();
    }
    strip(0, 1, '#11141d');
    strip(-1, 0.022, C); strip(1, 0.022, M);
    function dash(at, off, colour) {
      [-0.34, 0.34].forEach(function (lane) {
        for (var i = 0; i < 22; i++) {
          var z = i * 1.5 + 1 - (at % 1.5), a = Math.max(0.8, z), b = z + 0.62; if (b < 0.85) continue;
          g.fillStyle = colour; g.beginPath();
          g.moveTo(px(lane - 0.011 + off, a), py(a)); g.lineTo(px(lane + 0.011 + off, a), py(a)); g.lineTo(px(lane + 0.011 + off, b), py(b)); g.lineTo(px(lane - 0.011 + off, b), py(b));
          g.closePath(); g.fill();
        }
      });
    }
    var split = clamp((speed - 1.15) * 0.05, 0, 0.03);
    if (split > 0.002) { dash(run, -split, M); dash(run, split, C); }
    dash(run, 0, '#e9edf5');
    // Lamps along it.
    for (i = posts; i > 0; i--) {
      var z = i * 2.4 - (run % 2.4); if (z < 0.75) continue;
      [-1, 1].forEach(function (side) {
        var qx = px(side * 1.22, z), qy = py(z), tall = H * 0.62 / z;
        g.strokeStyle = '#2a3145'; g.lineWidth = Math.max(0.6, 5 / z); g.beginPath(); g.moveTo(qx, qy); g.lineTo(qx, qy - tall); g.lineTo(qx - side * tall * 0.24, qy - tall); g.stroke();
        g.strokeStyle = side < 0 ? C : M; g.lineWidth = Math.max(1, 7 / z); g.beginPath(); g.moveTo(qx - side * tall * 0.1, qy - tall); g.lineTo(qx - side * tall * 0.26, qy - tall); g.stroke();
      });
    }
    if (o.words) { g.fillStyle = dim; g.fillRect(0, 0, W * 0.72, hero ? hy : H); }
  };
}

// --- The first screen: the road and the dashboard. ---
var hero = $('.hero'), heroRoad = $('#road');
if (heroRoad) {
  var road = Road(heroRoad, { follow: hero || heroRoad.parentElement, speed: function () { return hero ? 0.55 + pc.load * 1.05 : 0.7; }, horizon: hero ? 0.6 : 0.66, seed: 11, words: true });
  scene(heroRoad, road);
}
if (hero) {
  var gauges = $$('.gauge').map(function (s) { return { el: s, val: $('.val', s), needle: $('.needle', s), pct: $('.big', s), temp: $('.sub', s) }; });
  var fpsText = $('.fps b'), ft = $('.fps canvas'), told = 0;
  var set = function (g, v, load, temp, slow) {
    g.val.setAttribute('stroke-dasharray', (v * 100).toFixed(1) + ' 200');
    g.needle.setAttribute('transform', 'rotate(' + (-135 + 270 * v).toFixed(1) + ' 110 110)');
    g.el.classList.toggle('hot', temp > 76);
    if (slow) { g.pct.textContent = Math.round(load * 100) + '%'; g.temp.textContent = Math.round(temp) + ' °C'; }
  };
  scene($('.cluster'), function (dt, t) {
    // Switched on: the needles go all the way round and back, as a car's do.
    var b = playing ? pc.boot : 9, sweep = b < 0.8 ? 1 - Math.pow(1 - b / 0.8, 3) : clamp(1 - (b - 0.8) / 0.8, 0, 1), live = clamp((b - 0.8) / 0.8, 0, 1);
    var slow = !dt || t - told > 0.12; if (slow) told = t;
    set(gauges[0], Math.max(sweep, pc.cpu * live), pc.cpu, pc.cpuT, slow);
    set(gauges[1], Math.max(sweep, pc.gpu * live), pc.gpu, pc.gpuT, slow);
    if (slow) fpsText.textContent = Math.round(pc.fps * (b < 1.6 ? Math.max(0.02, live) : 1));
    var f = fit(ft), n = pc.frames.length, w = f.w / n;
    f.g.clearRect(0, 0, f.w, f.h);
    pc.frames.forEach(function (ms, i) { var h = clamp(ms / 13, 0.05, 1) * f.h; f.g.fillStyle = ms > 14 ? '#ffb02e' : i === n - 1 ? '#ffffff' : '#8f9ab3'; f.g.fillRect(i * w, f.h - h, Math.max(1, w - 2), h); });
  });
  var hold = $('#load'), down = function (on) { pc.held = on; hold.classList.toggle('down', on); if (!playing) { for (var i = 0; i < 90; i++) step(1 / 30, clock); still(); } };
  hold.addEventListener('pointerdown', function (e) { if (e.button === 0) { hold.setPointerCapture(e.pointerId); down(true); } });
  ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(function (n) { hold.addEventListener(n, function () { if (pc.held) down(false); }); });
  hold.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); down(true); } });
  hold.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); down(false); } });
  hold.addEventListener('contextmenu', function (e) { e.preventDefault(); });
}

// --- The strip: the same readings, a few times a second. ---
var stripEl = $('.strip');
if (stripEl) {
  var next = 0;
  scene(stripEl, function (dt, t) {
    if (dt && t < next) return; next = t + 0.4;
    var v = { fps: Math.round(pc.fps), low: Math.round(pc.fps * 0.78), ft: (1000 / pc.fps).toFixed(1) + ' ms', cpu: Math.round(pc.cpuT) + ' °C', gpu: Math.round(pc.gpuT) + ' °C', hot: Math.round(pc.gpuT + 11) + ' °C', fan: Math.round(pc.rpm / 10) * 10 + ' rpm', w: Math.round(90 + pc.load * 230) + ' W' };
    $$('[data-v]', stripEl).forEach(function (b) { b.textContent = v[b.dataset.v]; });
  });
}

// --- Two lanes. ---
$$('.lane canvas').forEach(function (c) {
  var frames = JSON.parse(c.dataset.frames), at = 0, left = frames[0], pos = 0, shown = 0, past = [];
  for (var i = 0; i < 90; i++) past.push(frames[(i + 30) % frames.length]);
  scene(c, function (dt) {
    left -= dt * 1000; shown += dt;
    // A frame is drawn once its time has passed: until then the last one stays, however late.
    while (left <= 0) { at = (at + 1) % frames.length; left += frames[at]; pos = shown; past.push(frames[at]); past.shift(); }
    var f = fit(c), g = f.g, W = f.w, H = f.h, road = H * 0.58, w = W / past.length;
    g.fillStyle = '#0c0f16'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#1b2130'; for (var i = 0; i < 24; i++) { var dx = ((i * W / 16 - pos * 330) % (W * 1.5) + W * 1.5) % (W * 1.5); g.fillRect(dx - W * 0.1, road / 2 - 1.5, W / 34, 3); }
    // The runner: the logo's shape, its halves drawn out behind it by the speed.
    var x = (0.12 + 0.76 * (0.5 - 0.5 * Math.cos(pos * 0.9))) * W, y = road / 2, s = road * 0.27;
    [[M, -7, -3], [C, 7, 3], ['#ffffff', 0, 0]].forEach(function (p) { g.strokeStyle = p[0]; g.lineWidth = s * 0.5; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x - s + p[1], y - s + p[2]); g.lineTo(x + s + p[1], y + s + p[2]); g.moveTo(x + s + p[1], y - s + p[2]); g.lineTo(x - s + p[1], y + s + p[2]); g.stroke(); });
    past.forEach(function (ms, i) { var h = clamp(ms / 95, 0.02, 1) * (H - road - 6); g.fillStyle = ms > 40 ? '#ffb02e' : '#5d6880'; g.fillRect(i * w, H - h, Math.max(1, w - 1.5), h); });
  });
});

// --- The app's window: the step in the middle of the screen is the picture that shows. ---
var show = $('.show');
if (show && matchMedia('(min-width: 861px)').matches) {
  show.classList.add('staged');
  var win = $('.win', show), steps = $$('.steps li', show), pics = steps.map(function (li) { var p = $('img', li).cloneNode(); p.loading = 'eager'; win.appendChild(p); return p; }), now = -1;
  var pick = function (n) {
    if (n === now) return;
    pics.forEach(function (p, i) { p.classList.toggle('was', i === now); p.classList.toggle('on', i === n); });
    steps.forEach(function (li, i) { li.classList.toggle('on', i === n); });
    now = n;
  };
  pick(0);
  var mid = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) pick(steps.indexOf(e.target)); }); }, { rootMargin: '-49% 0px -49% 0px' });
  steps.forEach(function (li) { mid.observe(li); });
  var tx = 0, ty = 0, gx = 0, gy = 0;
  addEventListener('pointermove', function (e) { gx = e.clientX / innerWidth - 0.5; gy = e.clientY / innerHeight - 0.5; }, { passive: true });
  scene(win, function (dt, t) {
    if (!dt) { win.style.transform = 'rotateY(-9deg) rotateX(3deg)'; return; }
    tx += (gx - tx) * Math.min(1, dt * 4); ty += (gy - ty) * Math.min(1, dt * 4);
    win.style.transform = 'rotateY(' + (-9 + tx * 14 + Math.sin(t * 0.6)).toFixed(2) + 'deg) rotateX(' + (3 - ty * 10 + Math.cos(t * 0.5)).toFixed(2) + 'deg)';
  });
}
// Pictures on the other pages turn as they pass.
$$('.tilt').forEach(function (el) {
  var img = $('img', el);
  scene(el, function (dt) {
    var r = el.getBoundingClientRect(), k = clamp((r.top + r.height / 2) / innerHeight - 0.5, -1, 1), side = r.left > innerWidth / 3 ? -1 : 1;
    img.style.setProperty('--ry', (side * 9 * (dt ? 0.35 + Math.abs(k) : 0.6)).toFixed(2) + 'deg'); img.style.setProperty('--rx', (dt ? -k * 10 : 2).toFixed(2) + 'deg');
  });
});

// --- Fans that follow the heat. ---
var fans = $('#fans');
if (fans) {
  var heat = $('#heat'), out = $('#heat-out'), dot = $('.dot', fans), blades = $$('.blades', fans), turnAt = 0, spin = 700, touched = false;
  // The curve drawn in the picture: 30 to 90 degrees along, 30 to 100 % up.
  var curve = function (c) { var p = [[30, 30], [50, 38], [65, 60], [78, 92], [90, 100]]; for (var i = 1; i < p.length; i++) if (c <= p[i][0]) return mix(p[i - 1][1], p[i][1], (c - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return 100; };
  var fansAt = function (dt, t) {
    if (dt && !touched) heat.value = String(Math.round(58 + 20 * Math.sin(t * 0.5)));
    var c = Number(heat.value), pct = curve(c), goal = pct * 19;
    spin = dt ? spin + (goal - spin) * Math.min(1, dt * 1.6) : goal;
    turnAt += dt * spin * 0.7;
    blades.forEach(function (b, i) { b.setAttribute('transform', 'rotate(' + (turnAt * (i === 1 ? 0.92 : 1) + i * 23).toFixed(1) + ')'); });
    dot.setAttribute('cx', String(40 + (c - 30) / 60 * 520)); dot.setAttribute('cy', String(258 - (pct - 30) / 70 * 74));
    var word = c + ' °C, ' + Math.round(spin / 10) * 10 + ' rpm'; if (out.textContent !== word) out.textContent = word;
  };
  scene(fans, fansAt);
  heat.addEventListener('input', function () { touched = true; if (!playing) fansAt(0, clock); });
}

// --- Keys in the colour of the screen above them. ---
var keys = $('#keys');
if (keys) {
  var ripples = [], spot = null;
  keys.addEventListener('pointermove', function (e) { var r = keys.getBoundingClientRect(); spot = [e.clientX - r.left, e.clientY - r.top]; });
  keys.addEventListener('pointerleave', function () { spot = null; });
  keys.addEventListener('pointerdown', function (e) { var r = keys.getBoundingClientRect(); ripples.push({ x: e.clientX - r.left, y: e.clientY - r.top, t: clock }); if (ripples.length > 6) ripples.shift(); });
  var hue = function (u, t) { // The picture on the little screen: colours that drift across it.
    var a = 0.5 + 0.5 * Math.sin(u * 4.2 + t * 0.9), b = 0.5 + 0.5 * Math.sin(u * 2.6 - t * 0.6 + 2), k = 0.5 + 0.5 * Math.sin(u * 5 + t * 1.4 + 4);
    return [mix(34, 255, a), mix(46, 211, 1 - a) * mix(0.7, 1, b), mix(147, 238, 1 - a) * mix(0.75, 1, k)];
  };
  scene(keys, function (dt, t) {
    var f = fit(keys), g = f.g, W = f.w, H = f.h, sh = H * 0.3, cols = 15, rows = 5, pad = 14, kw = (W - pad * 2) / cols, top = sh + 26, kh = (H - top - 12) / rows;
    g.fillStyle = '#0a0c12'; g.fillRect(0, 0, W, H);
    for (var x = 0; x < W; x += 6) { var c = hue(x / W, t); g.fillStyle = 'rgb(' + c.map(Math.round).join(',') + ')'; g.fillRect(x, 0, 6.5, sh); }
    g.fillStyle = 'rgba(7,8,12,0.55)'; for (var m = 0; m < 3; m++) { g.beginPath(); g.moveTo(0, sh); for (x = 0; x <= W + 14; x += 14) g.lineTo(x, sh - (m + 1) * sh * 0.17 - Math.abs(Math.sin(x * 0.012 * (m + 1) + t * (0.3 + m * 0.2) + m)) * sh * 0.2); g.lineTo(W + 14, sh); g.fill(); }
    ripples = ripples.filter(function (r) { return t - r.t < 1.6; });
    for (var r = 0; r < rows; r++) {
      var off = [0, 0.4, 0.65, 0.95, 0][r];
      for (var k = 0; k < cols; k++) {
        var wide = 1; if (r === 4) { if (k > 3 && k < 9) { if (k > 4) continue; wide = 5; } }
        var kx = pad + (k + off) * kw, ky = top + r * kh, ww = kw * wide - 4; if (kx + ww > W - pad) ww = W - pad - kx; if (ww < 6) continue;
        var mx = kx + ww / 2, my = ky + kh / 2, q = hue(mx / W, t - r * 0.12), lit = 0.78 + 0.2 * Math.sin(k * 0.6 - t * 3 + r * 0.5);
        if (spot) lit += clamp(1 - Math.hypot(mx - spot[0], my - spot[1]) / 70, 0, 1) * 0.5;
        ripples.forEach(function (p) { var d = Math.hypot(mx - p.x, my - p.y) - (t - p.t) * 260; lit += clamp(1 - Math.abs(d) / 26, 0, 1) * (1.6 - (t - p.t)) * 0.7; });
        lit = clamp(lit, 0.2, 1.25);
        g.fillStyle = 'rgb(' + q.map(function (v) { return Math.round(clamp(v * lit, 0, 255)); }).join(',') + ')'; g.beginPath(); g.roundRect(kx, ky, ww, kh - 4, 4); g.fill();
        g.fillStyle = 'rgba(8,9,14,0.45)'; g.beginPath(); g.roundRect(kx + 2.5, ky + 2, ww - 5, kh - 10, 3); g.fill();
      }
    }
  });
}

// --- A phone for a steering wheel. ---
var drive = $('#drive');
if (drive) {
  var steer = $('#steer'), phone = $('#phone'), way = $('#steer-out'), mine = false, small = Road(drive, { speed: function () { return 1; }, horizon: 0.3, half: 0.5, stars: 30, seed: 5 });
  var driveAt = function (dt, t) {
    if (dt && !mine) steer.value = String(Math.round(34 * Math.sin(t * 0.8)));
    var v = Number(steer.value); small(dt, t, v / 80);
    phone.setAttribute('transform', 'translate(300 172) rotate(' + v + ') scale(0.86)');
    var word = v ? Math.abs(v) + '° ' + (v < 0 ? 'left' : 'right') : 'straight on'; if (way.textContent !== word) way.textContent = word;
  };
  scene(drive, driveAt);
  steer.addEventListener('input', function () { mine = true; if (!playing) driveAt(0, clock); });
}

// --- The overlay, in the corner you choose. ---
var game = $('#game');
if (game) {
  var osd = $('.osd'), cells = $$('[data-v]', osd), then = 0;
  var play = Road(game, { speed: function () { return 1.1; }, horizon: 0.5, stars: 40, seed: 23 });
  scene(game, function (dt, t) {
    play(dt, t);
    if (dt && t < then) return; then = t + 0.35;
    var v = { fps: String(Math.round(pc.fps)), low: String(Math.round(pc.fps * 0.78)), gpu: Math.round(pc.gpuT) + ' °C', cpu: Math.round(pc.cpuT) + ' °C' };
    cells.forEach(function (c) { c.textContent = v[c.dataset.v]; });
  });
  $$('.corners button').forEach(function (b) { b.addEventListener('click', function () { osd.dataset.at = b.value; $$('.corners button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }); });
}

// --- The last screen: the logo comes apart as it comes in, and locks. ---
var end = $('.last svg');
if (end) {
  var parts = { m: $('.m', end), c: $('.c', end) }, apart = 60;
  scene(end, function (dt) {
    var r = end.getBoundingClientRect(), goal = dt ? clamp((r.top + r.height / 2) / innerHeight - 0.55, 0, 0.5) * 260 : 0;
    apart = dt ? apart + (goal - apart) * Math.min(1, dt * 5) : 0;
    parts.m.setAttribute('transform', 'translate(' + (-apart).toFixed(1) + ' ' + (-apart * 0.16).toFixed(1) + ')'); parts.c.setAttribute('transform', 'translate(' + apart.toFixed(1) + ' ' + (apart * 0.16).toFixed(1) + ')');
  });
}

// Headings and parts come in once, as they are reached.
var come = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); come.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
$$('[data-rise], h2.lock').forEach(function (el) { come.observe(el); });

// Pause and Play, in the bar.
var bar = $('nav.site');
if (bar && (scenes.length || $('[data-rise]'))) {
  var b = doc.createElement('button'); b.type = 'button'; b.id = 'motion';
  var say = function () { b.textContent = playing ? 'Pause motion' : 'Play motion'; };
  b.addEventListener('click', function () {
    playing = !playing; root.dataset.motion = playing ? 'on' : 'off'; say();
    if (playing) run(); else { cancelAnimationFrame(raf); raf = 0; last = 0; }
  });
  say(); bar.appendChild(b);
}
addEventListener('resize', function () { if (!playing) still(); });
})();`;
