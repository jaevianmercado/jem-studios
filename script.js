{
const $ = id => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion:reduce)");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Runs step(seconds) every frame, only while the element is on screen.
const whileSeen = (el, step) => {
  let on = false, last = 0;
  const tick = now => { if (!on) return; step(clamp((now - last) / 1000, 0, .05)); // the first frame can be dated before `last`
    last = now; requestAnimationFrame(tick); };
  new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting; if (on && !was) { last = performance.now(); requestAnimationFrame(tick); } }).observe(el);
};

for (const s of document.querySelectorAll("main>section,footer")) new IntersectionObserver(([e]) => s.classList.toggle("away", !e.isIntersecting)).observe(s);

const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const through = el => clamp(-el.getBoundingClientRect().top / Math.max(1, el.offsetHeight - innerHeight), 0, 1); // how far you scrolled through a tall section, 0 to 1
const part = el => still.matches ? 0 : through(el);
const nearBy = (el, go) => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { o.disconnect(); go(); } }, { rootMargin: "150% 0px" }); o.observe(el); };
const picture = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };

// ---------- sound: off until you press the button. All of it was made for our own games ----------
const sound = (() => {
  const btn = $("sound"), clips = {}, loops = {}; let ctx = null, main = null, on = false, film = null;
  const clip = n => clips[n] ||= fetch(`media/sound/${n}.m4a`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b));
  const start = async (n, vol, rate, loop) => {
    const b = await clip(n), src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.loop = loop; src.playbackRate.value = rate; g.gain.value = loop ? 0 : vol; src.connect(g).connect(main); src.start(); return g;
  };
  const last = {}, level = () => { if (main) main.gain.setTargetAtTime(on && !film ? .8 : 0, ctx.currentTime, .15); };
  // one video at a time, and the page is quiet while it runs
  document.addEventListener("play", e => { const old = film; film = e.target; if (old && old !== film) old.pause(); level(); }, true);
  for (const n of ["pause", "ended"]) document.addEventListener(n, e => { if (e.target === film) { film = null; level(); } }, true);
  btn.onclick = () => {
    on = !on; btn.setAttribute("aria-pressed", on);
    if (!ctx) { ctx = new (window.AudioContext || webkitAudioContext)(); main = ctx.createGain(); main.connect(ctx.destination); }
    ctx.resume(); setTimeout(() => dispatchEvent(new Event("soundon"))); level(); if (on) play("click", .6);
  };
  document.addEventListener("visibilitychange", () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });
  const play = (n, vol = .5, rate = 1, gap = .12) => { if (!on || ctx.currentTime - (last[n] ?? -9) < gap) return; last[n] = ctx.currentTime; start(n, vol, rate, false).catch(() => {}); };
  const loop = (n, vol, rate = 1) => { // call it whenever you like: it glides to the new volume
    if (!on && !loops[n]) return; if (!loops[n]) { if (!vol) return; loops[n] = start(n, 0, rate, true).catch(() => null); }
    loops[n].then(g => g && g.gain.setTargetAtTime(vol, ctx.currentTime, .4));
  };
  return { play, loop, get on() { return on; } };
})();
addEventListener("pointerover", e => { if (e.pointerType === "mouse" && e.target.closest?.(".play,#dock a,.turns button") && !e.relatedTarget?.closest?.(".play,#dock a,.turns button")) sound.play("click", .22, 1.2); });

// ---------- a small WebGL kit ----------
const VERT = "attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }";
const paint = (canvas, frag, names) => {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false }); if (!gl) return null;
  const prog = gl.createProgram(), u = {};
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, "precision highp float;\n" + frag]]) { const q = gl.createShader(type); gl.shaderSource(q, src); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(q)); return null; } gl.attachShader(prog, q); }
  gl.linkProgram(prog); gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const spot = gl.getAttribLocation(prog, "a"); gl.enableVertexAttribArray(spot); gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
  for (const n of names) u[n] = gl.getUniformLocation(prog, n);
  const load = pic => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic); return t; };
  const use = (i, t, n) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[n], i); };
  const fit = (max = 1.5) => { const k = Math.min(devicePixelRatio, max, 1920 / canvas.clientWidth), w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.viewport(0, 0, w, h); return [w, h]; };
  return { gl, u, load, use, fit, show: () => gl.drawArrays(gl.TRIANGLES, 0, 3) };
};

// ---------- the cave: one photo for each light, mixed live, so the cursor is a real lamp ----------
const mouse = { x: .5, y: .4, seen: false }; // where the pointer is on the screen, 0 to 1
addEventListener("pointermove", e => { mouse.x = e.clientX / innerWidth; mouse.y = e.clientY / innerHeight; mouse.seen = e.pointerType === "mouse"; }, { passive: true });
{
  const hero = $("hero"), box = hero.firstElementChild, canvas = $("cave"), links = [...hero.querySelectorAll(".letters a")], intro = hero.querySelector(".intro");
  // Where things are in the pictures, 0 to 1 from the top left. The eyes: middle x, y and half their width, height, as tools/crystal.py prints them.
  const SETS = {
    wide: { ratio: 16 / 9, eyes: [.518, .1026, .5964, .1173, .0224, .042], letters: [[.137, .345], [.355, .546], [.556, .826]], tall: [.205, .735], floor: .69 },
    tall: { ratio: 3 / 4, eyes: [.524, .314, .6286, .3223, .0299, .024], letters: [[.02, .3], [.315, .565], [.58, .935]], tall: [.375, .665], floor: .64 },
  };
  const LAYERS = ["base", "j", "e", "m", "eyes", "left", "mid", "right", "depth"];
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" });
  const flat = () => hero.classList.add("flat"); // no graphics chip: show one still picture
  let set = null, set_ = "", u = {}, W = 1, H = 1, frame = [0, 0, 1, 1], t = 0, born = -1, ready = false, hot = null;
  const dead = {}, on = { j: 0, e: 0, m: 0 }, at = { x: .5, y: .4 }, look = { x: 0, y: 0 };
  let zap = { who: "", t: 0, next: 5 }, blink = 3;
  const FRAG = `precision highp float;
  uniform sampler2D ${LAYERS.map(l => "t_" + l).join()}, t_haze;
  uniform vec2 size, lamp, look, pupil; uniform vec4 frame, eyes, light; uniform vec3 eye, key, gem; uniform float time, ground, lid;
  vec3 lin(sampler2D s, vec2 p) { vec3 c = texture2D(s, p).rgb; return c * c; }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec2 px = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), p = (px - frame.xy) / frame.zw, q = p;
    float near = texture2D(t_depth, p).r;
    p += (near - .55) * look * vec2(.034, .02);
    float wet = smoothstep(ground, ground + .12, p.y);
    p.x += wet * .0028 * (sin(p.y * 210. - time * 1.7) + sin(p.y * 97. + p.x * 40. + time * 1.1));
    vec3 c = lin(t_base, p) * light.x + lin(t_j, p) * gem.x + lin(t_e, p) * gem.y + lin(t_m, p) * gem.z + lin(t_eyes, p) * light.y
      + (lin(t_left, p) * key.x + lin(t_mid, p) * key.y + lin(t_right, p) * key.z) * light.z;
    vec2 h = clamp(p, vec2(.02), vec2(.98)); // the glow round each letter: three tiny blurred pictures on top of each other
    c += (lin(t_haze, vec2(h.x, h.y / 3.)) * gem.x + lin(t_haze, vec2(h.x, (h.y + 1.) / 3.)) * gem.y + lin(t_haze, vec2(h.x, (h.y + 2.) / 3.)) * gem.z) * .85;
    for (int i = 0; i < 2; i++) { // pupils and eyelids
      vec2 d = (p - (i == 0 ? eyes.xy : eyes.zw)) / eye.xy;
      float in_ = 1. - smoothstep(.96, 1.04, length(d));
      float dot_ = 1. - smoothstep(eye.z, eye.z + .06, length((d - pupil) * vec2(1., .88)));
      float shut = smoothstep(-.04, .04, lid * 2.3 - 1.12 - d.y * .9);
      c = mix(c, vec3(.004), in_ * max(dot_, shut));
    }
    for (int i = 0; i < 3; i++) { // dust in the lamp
      float k = float(i), s = 9. + k * 7.; vec2 g = px / size.y * s + vec2(time * (.06 + .05 * k), sin(time * .2 + k) * .4 - time * .05), id = floor(g);
      vec2 o = vec2(hash(id + k), hash(id + 9. + k)) * .7 + .15; float tw = hash(id + 4.);
      c += (gem * mat3(.1, 1., .4, 1., .1, .5, .15, .5, 1.) * .12 + .3 * light.z) * step(.72, tw) * smoothstep(.05, 0., length(fract(g) - o)) * (.5 + .5 * sin(time * (1. + tw) + tw * 40.)) * smoothstep(.75, .1, length((px - lamp * size) / size.y));
    }
    vec2 e = smoothstep(vec2(0.), vec2(.10, .14), q) * smoothstep(vec2(0.), vec2(.10, .22), 1. - q);
    c *= mix(1., e.x, step(frame.z, size.x * 1.1)) * mix(1., e.y, step(frame.w, size.y * .98));
    c *= mix(1., smoothstep(0., .2, q.y), smoothstep(0., .02, frame.y / size.y)); // nothing above the picture
    c *= 1. - .5 * smoothstep(.72, 1., px.y / size.y);
    c = 1. - exp(-c * 1.7);
    c = max(vec3(0.), mix(vec3(dot(c, vec3(.3, .5, .2))), c, 1.4));
    gl_FragColor = vec4(sqrt(c) + (hash(px + fract(time)) - .5) * .018 + vec3(.012, .008, .024), 1.);
  }`;
  const build = () => {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, "attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }"], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const spot = gl.getAttribLocation(prog, "a"); gl.enableVertexAttribArray(spot); gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
    for (const n of ["size", "lamp", "look", "pupil", "frame", "eyes", "light", "eye", "key", "gem", "time", "ground", "lid"]) u[n] = gl.getUniformLocation(prog, n);
    [...LAYERS, "haze"].forEach((l, i) => { gl.uniform1i(gl.getUniformLocation(prog, "t_" + l), i); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); });
  };
  const load = async name => {
    set_ = name; set = SETS[name];
    const pics = await Promise.all(LAYERS.map(async l => { const i = new Image(); i.src = `media/cave/${name}-${l}.jpg`; await i.decode(); return i; }));
    if (set_ !== name) return; // the screen was turned while this was loading
    pics.forEach((p, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, p); });
    const small = document.createElement("canvas"), c = small.getContext("2d"), half = document.createElement("canvas"), d = half.getContext("2d");
    small.width = 40; small.height = 72; half.width = 160; half.height = 96; c.imageSmoothingQuality = d.imageSmoothingQuality = "high";
    [1, 2, 3].forEach((n, i) => { d.drawImage(pics[n], 0, 0, 160, 96); c.drawImage(half, 0, i * 24, 40, 24); });
    gl.activeTexture(gl.TEXTURE0 + LAYERS.length); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, small);
    ready = true; if (born < 0) born = t; if (still.matches) draw(0);
  };
  const size = () => {
    const w = box.clientWidth, h = box.clientHeight, name = w / h < 1 ? "tall" : "wide", k = Math.min(devicePixelRatio, 1.5, 2000 / w);
    canvas.width = W = Math.round(w * k); canvas.height = H = Math.round(h * k);
    if (gl && name !== set_) { ready = false; load(name).catch(flat); } else set = SETS[name];
    const fw = name === "tall" ? w * 1.04 : Math.max(w, h * set.ratio), fh = fw / set.ratio, fx = name === "tall" ? w / 2 - fw * .4775 : (w - fw) / 2, fy = name === "tall" ? Math.min(0, (h - fh) / 2) : (h - fh) * .3 + h * .03;
    frame = [fx * k, fy * k, fw * k, fh * k];
    links.forEach((a, i) => { const [l, r] = set.letters[i]; Object.assign(a.style, { left: fx + l * fw + "px", width: (r - l) * fw + "px", top: fy + set.tall[0] * fh + "px", height: (set.tall[1] - set.tall[0]) * fh + "px" }); });
    if (ready && still.matches) draw(0);
  };
  const flick = s => s < 0 ? 0 : s > .7 ? 1 : (Math.sin(s * 61) * Math.sin(s * 23 + 1) > -.12 ? .25 + s : .04); // a tube that starts badly
  const draw = dt => {
    t += dt;
    const calm = still.matches, age = calm ? 99 : t - born, gone = calm ? 0 : clamp(scrollY / Math.max(1, hero.offsetHeight - innerHeight), 0, 1);
    const want = mouse.seen ? mouse : { x: .5 + Math.sin(t * .5) * .42, y: .4 + Math.sin(t * .37) * .2 }, ease = Math.min(1, dt * 5);
    at.x += (want.x - at.x) * ease; at.y += (want.y - at.y) * ease;
    if (t > zap.next) { sound.play("flicker", .16, 1.3); } if (t > zap.next) zap = { who: "jem"[Math.random() * 3 | 0], t, next: t + 5 + Math.random() * 6 };
    ["j", "e", "m"].forEach((g, i) => {
      let v = flick(age - .25 - i * .42) * (1 + Math.sin(t * 1.3 + i * 2) * .07);
      if (!calm && zap.who === g && t - zap.t < .45) v *= flick((t - zap.t) * 1.4);
      if (hot) v *= hot === g ? 1.9 : .16;
      const cut = .14 + i * .17; if (gone > cut) v *= gone < cut + .07 ? .5 * flick((gone - cut) * 8) : 0; // scrolling kills the lights one by one
      if (gone > cut !== !!dead[g]) { dead[g] = gone > cut; if (dead[g]) sound.play("blackout", .4, 1 + i * .12); }
      on[g] += (v - on[g]) * (calm ? 1 : Math.min(1, dt * 22));
    });
    if (t > blink + .22) blink = t + 2 + Math.random() * 5;
    const shut = age < 1.7 || gone > .93 ? 1 : Math.max(0, 1 - Math.abs(t - blink - .11) / .1), wide = smooth(1.7, 2, age);
    const mx = (at.x * W - frame[0]) / frame[2], ey = set.eyes, dx = (mx - (ey[0] + ey[2]) / 2) * set.ratio * 1.6, dy = ((at.y * H - frame[1]) / frame[3] - ey[1]) * 1.6, d = Math.max(1, Math.hypot(dx, dy) / .5);
    gl.viewport(0, 0, W, H);
    gl.uniform2f(u.size, W, H); gl.uniform2f(u.lamp, at.x, at.y); gl.uniform2f(u.look, calm ? 0 : at.x - .5, calm ? 0 : at.y - .5); gl.uniform2f(u.pupil, dx / d, dy / d);
    const z = 1 + gone * .45, cx = (ey[0] + ey[2]) / 2, cy = ey[1]; // and the camera creeps up to the thing that is left
    gl.uniform4f(u.frame, frame[0] - (z - 1) * cx * frame[2] + gone * (.5 * W - frame[0] - cx * frame[2]), frame[1] - (z - 1) * cy * frame[3] + gone * (.42 * H - frame[1] - cy * frame[3]), frame[2] * z, frame[3] * z);
    gl.uniform4f(u.eyes, ...ey.slice(0, 4)); gl.uniform3f(u.eye, ey[4], ey[5], .30 - gone * .13);
    gl.uniform4f(u.light, (.75 - gone * .7) * Math.min(1, age), .12 + wide * .5 + gone * .5, (.42 - gone * .42) * Math.min(1, age), 0);
    const l = clamp(1 - mx * 2, 0, 1), r = clamp(mx * 2 - 1, 0, 1); gl.uniform3f(u.key, l, 1 - l - r, r);
    gl.uniform3f(u.gem, on.j * on.j, on.e * on.e, on.m * on.m); gl.uniform1f(u.time, calm ? 0 : t % 1000); gl.uniform1f(u.ground, set.floor); gl.uniform1f(u.lid, shut);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!calm) { intro.style.opacity = clamp(1 - gone * 3, 0, 1); hero.classList.toggle("gone", gone > .25); }
  };
  for (const a of links) { a.onpointerenter = a.onfocus = () => { hot = a.dataset.gem; sound.play("flicker", .3); if (still.matches && ready) draw(0); }; a.onpointerleave = a.onblur = () => { hot = null; if (still.matches && ready) draw(0); }; }
  try { if (!gl || gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) <= LAYERS.length) throw 0; build(); } catch (e) { if (e) console.warn(e); flat(); }
  canvas.addEventListener("webglcontextlost", flat);
  new ResizeObserver(size).observe(box);
  whileSeen(hero, dt => { if (ready && !still.matches && !hero.matches(".flat")) draw(dt); });
}

// ---------- the block: a cube with cut edges and corners. It rests on a game, then turns to the next ----------
{
  const root = $("gem"), H = 1, A = .82;
  const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), mul = (a, k) => a.map(v => v * k);
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const unit = a => mul(a, 1 / Math.hypot(...a));
  const sides = [];
  // v points down on the piece, n points out of the ruby. y goes down, as on every page.
  const put = (el, c, v, n, w, h) => { root.append(el); sides.push({ el, c, u: cross(v, n), v, n, w, h }); };
  const face = (n, v, href, label, html, extra) => {
    const el = document.createElement("a"); el.href = href; el.draggable = false; el.innerHTML = html;
    if (extra) { el.tabIndex = -1; el.setAttribute("aria-hidden", "true"); } else el.setAttribute("aria-label", label);
    put(el, mul(n, H), v, n, 2 * A, 2 * A); return el;
  };
  const pic = (art, logo) => `<img class="art" src="media/${art}" alt=""><img class="name" src="media/${logo}" alt="">`;
  const down = [0, 1, 0];
  face([0, 0, 1], down, "#survive-the-bus", "Survive the Bus", pic("gem-bus.jpg", "logo-bus.png"));
  face([1, 0, 0], down, "#last-pump", "Last Pump", pic("gem-pump.jpg", "logo-pump.png"));
  face([0, 0, -1], down, "#people-ball", "People Ball", pic("ball-run.jpg", "logo-ball.png"));
  face([-1, 0, 0], down, "#socials", "Our socials", `<span class="soc"><svg><use href="#yt"/></svg><svg><use href="#tt"/></svg>Follow us</span>`);
  face([0, -1, 0], [0, 0, 1], "#studio", "", `<img class="art" src="media/top.jpg" alt="">`, true);
  face([0, 1, 0], [0, 0, -1], "#studio", "", `<img class="art" src="media/top.jpg" alt="">`, true);
  const ax = [[1,0,0],[0,1,0],[0,0,1]], cut = Math.SQRT2 * (H - A);
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) for (const t of [-1, 1]) {
    const a = mul(ax[(k+1)%3], s), b = mul(ax[(k+2)%3], t), n = unit(add(a, b));
    put(document.createElement("i"), mul(add(a, b), (H + A) / 2), cross(n, ax[k]), n, 2 * A, cut);
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const c = mul([x, y, z], (H + 2 * A) / 3), top = [x * A, y * H, z * A], v = unit(add(c, top, -1)), h = cut * .866, el = document.createElement("i");
    el.style.clipPath = "polygon(50% 0,100% 100%,0 100%)";
    put(el, add(c, v, -h / 6), v, unit([x, y, z]), cut, h);
  }
  const size = () => {
    const R = parseFloat(getComputedStyle(root.parentElement).getPropertyValue("height")) * .305;
    root.parentElement.style.setProperty("--g", R * 2 * A + "px");
    for (const { el, c, u, v, n, w, h } of sides) {
      const W = w * R + 1, T = h * R + 1;
      Object.assign(el.style, { width: W + "px", height: T + "px", left: -W / 2 + "px", top: -T / 2 + "px",
        transform: `matrix3d(${[...u, 0, ...v, 0, ...n, 0, ...mul(c, R), 1].map(q => +q.toFixed(5)).join()})` });
    }
  };
  // the stone changes colour with the game in front: green, blue, pink, violet. Dark to bright.
  const HUES = [[[2, 26, 14], [4, 92, 48], [16, 200, 104], [132, 255, 190]], [[4, 14, 44], [10, 50, 150], [40, 128, 255], [160, 214, 255]], [[44, 2, 28], [150, 8, 88], [255, 46, 150], [255, 172, 216]], [[20, 8, 50], [70, 30, 160], [146, 92, 255], [214, 194, 255]]];
  const light = unit([-.5, -.75, .6]), REST = -26, TILT = -20, stage = $("block"), panels = [...$("panels").children], turns = [...$("turns").children];
  let yaw = REST, tilt = TILT, vy = 0, goal = 0, wait = 4, held = null, moved = 0, t = 0, shown = -1;
  const drops = [...$("drops").children], order = [0, 1, 2];
  const show = i => { if (i === shown) return; if (shown >= 0) sound.play("whoosh", .3); shown = i; drops.forEach((d, k) => d.classList.toggle("on", order[k] === i)); panels.forEach((p, k) => p.classList.toggle("on", k === i)); turns.forEach((b, k) => b.setAttribute("aria-pressed", k === i)); };
  const draw = () => {
    const bob = still.matches ? 0 : Math.sin(t * 1.4) * 9;
    root.style.transform = `translateY(${bob}px) rotateX(${tilt}deg) rotateY(${yaw}deg)`;
    const spot = (((REST - yaw) / 90) % 4 + 4) % 4, i0 = spot | 0, k0 = spot - i0, A0 = HUES[i0 % 4], B0 = HUES[(i0 + 1) % 4];
    const stops = [...A0.map((c, i) => c.map((v, j) => v + (B0[i][j] - v) * k0)), [255, 255, 255]];
    stage.style.setProperty("--glow", `rgb(${stops[2].map(v => v | 0).join()})`); show(Math.round(spot) % 4);
    const cy = Math.cos(yaw * Math.PI / 180), sy = Math.sin(yaw * Math.PI / 180), cx = Math.cos(tilt * Math.PI / 180), sx = Math.sin(tilt * Math.PI / 180);
    for (const { el, n } of sides) {
      const x = n[0] * cy + n[2] * sy, z = -n[0] * sy + n[2] * cy, y2 = n[1] * cx - z * sx, z2 = n[1] * sx + z * cx;
      if (z2 < -.05) continue;
      const s = clamp((x * light[0] + y2 * light[1] + z2 * light[2]) * .62 + .4, 0, 1);
      if (el.tagName === "A") { el.style.setProperty("--d", ((1 - s) * .5).toFixed(3)); continue; }
      const tone = v => { const f = clamp(v, 0, 1) * 3.999, i = f | 0, q = f - i; return `rgb(${stops[i].map((c, j) => c + (stops[i + 1][j] - c) * q | 0).join()})`; };
      el.style.background = `linear-gradient(115deg,${tone(s - .16)},${tone(s + .1)} 38%,${tone(s + .3)} 47%,${tone(s - .04)} 52%,${tone(s - .22)})`;
    }
  };
  const turn = i => { const now = Math.round((REST - yaw) / 90); goal = now + ((i - now) % 4 + 6) % 4 - 2; wait = 9; if (still.matches) { yaw = REST - goal * 90; draw(); } };
  turns.forEach((b, i) => b.onclick = () => turn(i));
  size(); draw();
  new ResizeObserver(() => { size(); draw(); }).observe(root.parentElement);
  whileSeen(root.parentElement, dt => {
    if (still.matches && !held) return;
    t += dt;
    if (!held) {
      if (!stage.querySelector("#gem:hover,.side:hover,:focus-visible") && (wait -= dt) < 0) { goal++; wait = 4.6; }
      vy += ((REST - goal * 90 - yaw) * 26 - vy * 7) * dt; yaw += vy * dt; tilt += (TILT - tilt) * Math.min(1, dt * 2);
    }
    draw();
  });
  root.addEventListener("pointerdown", e => { held = { x: e.clientX, y: e.clientY, at: e.timeStamp }; moved = 0; vy = 0; });
  addEventListener("pointermove", e => {
    if (!held) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y; moved += Math.abs(dx) + Math.abs(dy);
    yaw += dx * .5; tilt = clamp(tilt - dy * .4, -70, 60); vy = dx * .5 / Math.max((e.timeStamp - held.at) / 1000, .008);
    vy = clamp(vy, -520, 520); held = { x: e.clientX, y: e.clientY, at: e.timeStamp }; draw();
  });
  for (const k of ["pointerup", "pointercancel"]) addEventListener(k, () => {
    if (!held) return; held = null; wait = 9; goal = Math.round((REST - yaw - vy * .28) / 90); // a throw carries on to the side it was heading for
    if (still.matches) { vy = 0; yaw = REST - goal * 90; draw(); }
  });
  root.addEventListener("dragstart", e => e.preventDefault());
  root.addEventListener("click", e => { if (moved > 8) e.preventDefault(); }, true);
  root.addEventListener("focusin", e => { // turn the ruby so the chosen side can be seen
    if (!e.target.matches(":focus-visible")) return;
    const i = [...root.querySelectorAll("a[aria-label]")].indexOf(e.target); if (i >= 0) turn(i);
  });
}

// ---------- the eyes on the bus buttons follow you ----------
addEventListener("pointermove", e => {
  for (const b of document.querySelectorAll(".eyes b,#lurk b,.beast b")) {
    const r = b.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, d = Math.hypot(x, y) || 1, k = Math.min(b.offsetWidth * (b.closest(".beast") ? .55 : .3) + 1, d / 12);
    b.style.setProperty("--ex", x / d * k + "px"); b.style.setProperty("--ey", y / d * k + "px");
  }
}, { passive: true });

// ---------- the walk down the bus: every step was photographed twice. Your light shows the second one ----------
{
  const walk = $("walk"), canvas = walk.querySelector("canvas"), words = [...walk.querySelectorAll(".words li")], STEPS = 54;
  const FRAG = `uniform sampler2D a0, a1, b0, b1; uniform vec2 size, lamp; uniform vec4 frame; uniform float mixer, all, time, beam, pace;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // between two photos the picture itself walks: in a corridor, things twice as far from the middle are twice as close, so they move four times as fast
  vec2 walk(vec2 p, float go) { vec2 v = (p - vec2(.5, .43)) * vec2(frame.z / frame.w, 1.) * 2.; return p - v * length(v) * go * pace * .5 * vec2(frame.w / frame.z, 1.); }
  void main() {
    vec2 s = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), p = (s - frame.xy) / frame.zw, d = (s - lamp * size) / min(size.y, size.x * 1.2);
    float r = length(d), w = sin(atan(d.y, d.x) * 3. + time) * .006, in_ = 1. - smoothstep(.255, .295, r + w);
    vec2 q = p + d * .10 * in_ * (1. - smoothstep(0., .3, r)) * -1.;
    float m = smoothstep(.3, .7, mixer);
    vec3 a = mix(texture2D(a0, walk(p, mixer)).rgb, texture2D(a1, walk(p, mixer - 1.)).rgb, m), b = mix(texture2D(b0, walk(q, mixer)).rgb, texture2D(b1, walk(q, mixer - 1.)).rgb, m);
    b = b * (1. + .55 * in_ * beam * (1. - smoothstep(.0, .3, r))) ;
    vec3 c = mix(a * 1.12, b * 1.15, max(in_ * beam, all));
    c += vec3(1., .35, .2) * smoothstep(.03, 0., abs(r + w - .278)) * .16 * beam * (1. - all);
    c *= 1. - .55 * smoothstep(.45, 1.05, length((s / size - .5) * vec2(1.15, 1.)));
    gl_FragColor = vec4(c + (hash(s + fract(time)) - .5) * .05, 1.);
  }`;
  let kit = null, kind = "wide", got = { a: [], b: [] }, pool = new Map(), t = 0, px = .5, py = .5, tx = null, last = 0, screamed = false, shake = 0, zap = 0, wasDark = false;
  walk.addEventListener("touchstart", e => { tx = e.touches[0]; }, { passive: true }); walk.addEventListener("touchmove", e => { tx = e.touches[0]; }, { passive: true });
  const wire = () => { pool.clear(); kit = paint(canvas, FRAG, ["a0", "a1", "b0", "b1", "size", "lamp", "frame", "mixer", "all", "time", "beam", "pace"]); };
  nearBy(walk, () => {
    wire(); if (!kit) return;
    kind = innerWidth / innerHeight < .9 ? "tall" : "wide";
    const load = async i => { const pair = await Promise.all(["a", "b"].map(k => picture(`media/walk/${kind}-${k}-${String(i).padStart(2, "0")}.webp`))); got.a[i] = pair[0]; got.b[i] = pair[1]; };
    const queue = [0, STEPS - 1, 48]; for (const gap of [9, 3, 1]) for (let i = 0; i < STEPS; i += gap) if (!queue.includes(i)) queue.push(i); // the start and the scare first, then roughly, then every step in between
    const run = async () => { while (queue.length) await load(queue.shift()).catch(() => {}); };
    for (let i = 0; i < 5; i++) run();
  });
  const have = i => { for (let k = 0; k < STEPS; k++) { if (got.a[i - k]) return i - k; if (got.a[i + k]) return i + k; } return -1; };
  const tex = (k, i) => { // the last few steps stay on the graphics chip
    const id = k + i; let v = pool.get(id); if (v) { pool.delete(id); pool.set(id, v); return v; }
    v = kit.load(got[k][i]); pool.set(id, v); if (pool.size > 14) { const [old, dead] = pool.entries().next().value; kit.gl.deleteTexture(dead); pool.delete(old); } return v;
  };
  const draw = dt => {
    if (!kit) return; t += dt;
    const calm = still.matches, k = through(walk), f = k * (STEPS - 1), // calm: the walk stays, because your own finger moves it. No flicker, no shake, no warp
       i0 = have(Math.floor(f)), i1 = have(Math.min(STEPS - 1, Math.floor(f) + 1)); if (i0 < 0) return;
    const [w, h] = kit.fit(1.25), { gl, u } = kit, ratio = kind === "tall" ? 9 / 16 : 16 / 9, rect = walk.firstElementChild.getBoundingClientRect();
    const T = tx ? { x: (tx.clientX - rect.left) / rect.width, y: (tx.clientY - rect.top) / rect.height } : mouse.seen ? { x: mouse.x, y: (mouse.y * innerHeight - rect.top) / rect.height } : calm ? { x: .3, y: .5 } : { x: .5 + Math.sin(t * .7) * .3, y: .5 + Math.sin(t * .47) * .1 };
    px += (T.x - px) * Math.min(1, dt * 8 || 1); py += (T.y - py) * Math.min(1, dt * 8 || 1);
    // the lights fail more and more, and at the end they stay off
    if (!calm && t > zap + 1.6 && Math.random() < dt * (.12 + k * .5)) { zap = t; sound.play("flicker", .35); }
    const z = t - zap, bad = +(z < .14 || z > .36 && z < .78), // two slow dips, never a strobe: flashing red light can make people ill
       all = Math.max(calm ? 0 : bad * (k > .06), +(k > .83));
    if (all && !wasDark && k > .83) sound.play("blackout", .6); wasDark = !!all;
    if (k > .955 && !screamed) { screamed = true; shake = calm ? 0 : 1; sound.play("scare", .8); } if (k < .8) screamed = false; shake = Math.max(0, shake - dt * 1.5);
    const zoom = 1.03 + shake * .05, fw = Math.max(w, h * ratio) * zoom, fh = fw / ratio, sx = shake * Math.sin(t * 90) * 14, sy = shake * Math.cos(t * 77) * 14;
    kit.use(0, tex("a", i0), "a0"); kit.use(1, tex("a", i1), "a1"); kit.use(2, tex("b", i0), "b0"); kit.use(3, tex("b", i1), "b1");
    gl.uniform2f(u.size, w, h); gl.uniform2f(u.lamp, px, py); gl.uniform4f(u.frame, (w - fw) / 2 + sx + (calm ? 0 : (.5 - px) * w * .02), (h - fh) / 2 + sy, fw, fh); gl.uniform1f(u.mixer, i1 > i0 ? clamp((f - i0) / (i1 - i0), 0, 1) : 0); gl.uniform1f(u.all, all); gl.uniform1f(u.time, t % 100); gl.uniform1f(u.beam, 1); gl.uniform1f(u.pace, calm ? 0 : (kind === "tall" ? .100 : .064) * Math.max(1, i1 - i0)); kit.show();
    for (const li of words) li.classList.toggle("on", k >= +li.dataset.from && k <= +li.dataset.to);
  };
  // phones take the graphics away when you open another app: ask for them back
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); kit = null; }); canvas.addEventListener("webglcontextrestored", wire);
  whileSeen(walk, draw);
}

// ---------- the giant ball rolls over the page and leaves the pink city behind ----------
{
  const roll = $("roll"), city = roll.querySelector(".city"), ball = roll.querySelector(".big1"), spin = ball.firstElementChild, herd = [...roll.querySelectorAll(".herd img")], shout = roll.querySelector(".run");
  const crew = ["stuck-a", "stuck-b", "stuck-c", "stuck-d"]; let at = 0, t = 0, rolled = false;
  spin.insertAdjacentHTML("beforeend", Array.from({ length: 8 }, (_, i) => `<img class="rider" src="media/${crew[i % 4]}.webp" alt="" loading="lazy" style="transform:translate(-50%,-50%) rotate(${i * 45 + (i % 2) * 9}deg) translateY(${i % 2 ? -88 : -100}%)">`).join(""));
  whileSeen(roll, dt => {
    if (still.matches) { roll.classList.add("calm"); return; }
    t += dt; const k = part(roll); at += (k - at) * Math.min(1, dt * 9);
    const W = roll.clientWidth, H = innerHeight, G = W < 760 ? .8 : .88, D = Math.min(H * .58, W * .78), e = clamp(at / .82, 0, 1), x = -D * .75 + (W + D * 1.7) * e, y = H * G - D - Math.abs(Math.sin(x / D * 5)) * D * .025;
    ball.style.width = ball.style.height = D + "px"; ball.style.transform = `translate(${x - D / 2}px,${y}px)`; spin.style.transform = `rotate(${x / (D / 2)}rad)`;
    city.style.clipPath = `inset(0 ${clamp(W - x, 0, W)}px 0 0)`; city.style.transform = `scale(${1.18 - .18 * at})`;
    roll.style.setProperty('--r', smooth(.7, 1, at)); herd.forEach((q, i) => { const s = D * (i ? .34 : .4); q.style.height = s + "px"; q.style.transform = `translate(${x + D * (.62 + i * .3) + Math.sin(t * 3 + i * 2) * D * .03}px,${H * G - s - Math.abs(Math.sin(t * 9 + i)) * s * .1}px) rotate(${Math.sin(t * 16 + i) * 4}deg)`; q.style.opacity = e < 1 ? 1 : 0; });
    shout.style.opacity = smooth(.02, .1, at) * (1 - smooth(.42, .55, at)); shout.style.transform = `translate(${(1 - at) * 6}vw,0) rotate(-4deg) scale(${1 + Math.sin(t * 14) * .02})`;
    const going = Math.abs(k - at) > .004 && e > .02 && e < .98; if (going && !rolled) sound.play("whoosh", .5, .6, .5); rolled = going;
  });
}

// ---------- photos with depth: they turn a little when you move ----------
for (const [img, map] of [...document.querySelectorAll(".pick>img")].map((q, i) => [q, ["teacher", "cart"][i]])) nearBy(img, async () => {
  const c = document.createElement("canvas"); c.className = "deep"; c.setAttribute("aria-hidden", "true"); img.after(c);
  const kit = paint(c, `uniform sampler2D pic, map; uniform vec2 size, look; uniform vec4 frame;
  void main() { vec2 p = (vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) - frame.xy) / frame.zw, q = p; for (int i = 0; i < 4; i++) q = p + (texture2D(map, q).r - .45) * look; gl_FragColor = vec4(texture2D(pic, q).rgb, 1.); }`, ["pic", "map", "size", "look", "frame"]);
  if (!kit || still.matches) return c.remove();
  try { kit.use(0, kit.load(await picture(img.src)), "pic"); kit.use(1, kit.load(await picture(`media/${map}-depth.jpg`)), "map"); } catch { return c.remove(); }
  let lx = 0, ly = 0, t = 0; const pick = img.parentElement;
  whileSeen(pick, dt => {
    t += dt; const r = pick.getBoundingClientRect(), hot = pick.matches(":hover"), gx = mouse.seen ? (mouse.x * innerWidth - r.left) / r.width - .5 : Math.sin(t * .8) * .5, gy = mouse.seen ? (mouse.y * innerHeight - r.top) / r.height - .5 : Math.cos(t * .6) * .3;
    lx += (clamp(gx, -.7, .7) * (hot ? .075 : .045) - lx) * Math.min(1, dt * 5); ly += (clamp(gy, -.7, .7) * (hot ? .04 : .024) - ly) * Math.min(1, dt * 5);
    const [w, h] = kit.fit(1.25), [ox, oy] = getComputedStyle(img).objectPosition.split(" ").map(parseFloat), k = Math.max(w / 1240, h / 1120) * 1.05, fw = 1240 * k, fh = 1120 * k;
    kit.gl.uniform2f(kit.u.size, w, h); kit.gl.uniform2f(kit.u.look, lx, ly); kit.gl.uniform4f(kit.u.frame, (w - fw) * ox / 100, (h - fh) * oy / 100, fw, fh); kit.show();
  });
});

// ---------- wire on one side, finished on the other ----------
{
  const crew = $("crew"), range = crew.querySelector("input"); let t = 0, mine = false;
  const set = v => { crew.style.setProperty("--x", v + "%"); range.value = v; };
  range.addEventListener("input", () => { mine = true; set(range.value); });
  crew.addEventListener("pointermove", e => { if (e.pointerType !== "mouse") return; mine = true; const r = crew.getBoundingClientRect(); set(clamp((e.clientX - r.left) / r.width * 100, 0, 100)); });
  whileSeen(crew, dt => { if (mine || still.matches) return; t += dt; set(50 + Math.sin(t * .8) * 34); });
}

// ---------- the ending: it climbs up while you scroll to the last bit ----------
{
  const grab = $("grab"), beast = grab.querySelector(".beast"); let was = false;
  whileSeen(grab, () => { const r = grab.getBoundingClientRect(), k = still.matches ? 1 : 1 - smooth(.42, 1, r.top / innerHeight) ; beast.style.transform = `translateY(${(1 - k) * 78}%)`; const up = k > .6; if (up && !was) sound.play("knocks", .5); was = up; });
}

// ---------- the game box leans toward you ----------
{
  const cover = $("cover");
  if (!still.matches) whileSeen(cover, () => { if (!mouse.seen) return; const r = cover.getBoundingClientRect(); cover.style.setProperty("--ry", clamp((mouse.x * innerWidth - r.left - r.width / 2) / innerWidth, -.6, .6) * 44 + "deg"); cover.style.setProperty("--rx", -clamp((mouse.y * innerHeight - r.top - r.height / 2) / innerHeight, -.6, .6) * 30 + "deg"); });
}

// ---------- the road with five stops ----------
{
  // the rules as the game prints them, shortened. go and stop: [icon column, icon row, when, do this]
  const list = [
    ["Grandma", "The old woman hums. Rock the baby while she hums. When she stops, you stop.", [6, 1, "She hums", "Rock the baby"], [0, 1, "She stops", "Let go"], "An old woman with a grey ponytail sits by the window"],
    ["The man in the back", "He counts the lamps. When the lights go out, look out your window and count on for him.", [3, 1, "Lights out", "Count in the window"], [0, 2, "Lights on", "Watch the dark shape"], "A bearded man in a green hat stares at you from the back seat"],
    ["The delivery rider", "If his suit is empty, keep looking at it. It only walks when you don't.", [5, 0, "You look at it", "It stops"], [5, 2, "You look away", "It comes closer"], "A rider in an orange suit and a white helmet sits very still"],
    ["The wet woman", "While she drips, you may walk. When the dripping stops, do not move.", [4, 0, "Drip, drip, drip", "You can walk"], [0, 1, "No dripping", "Freeze"], "A woman with long dark hair looks straight at you"],
    ["The driver", "Leave by the back door. Only walk while he watches the road.", [1, 2, "He watches the road", "Walk"], [5, 0, "He looks at you", "Freeze"], "The driver, in a black cap, smiles a little"],
  ];
  const line = ([c, r, when, then], k) => `<div class="${k}"><i style="--c:${c};--r:${r}"></i><dt>${when}</dt><dd>${then}</dd></div>`;
  $("route").innerHTML = list.map(([who, rule, go, stop, alt], i) => {
    const shot = `<span><img src="media/stop-${i + 1}.jpg" alt="${alt}">${i ? `<img class="real" src="media/real-${i + 1}.jpg" alt="">` : ""}</span>`;
    const card = i ? `<button type="button" class="face" aria-pressed="false">${shot}Look again</button>` : `<div class="face">${shot}She is lovely</div>`; // Grandma is never scary
    return `<li>${card}<div class="rule"><small>Stop ${i + 1}</small><h3>${who}</h3><p>${rule}</p><dl>${line(go, "go")}${line(stop, "stop")}</dl></div></li>`;
  }).join("");
  for (const b of document.querySelectorAll("button.face")) b.onclick = () => {
    const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); sound.play(on ? "stretch" : "exhale", .5); b.lastChild.textContent = on ? "Look away" : "Look again";
  };
  const road = $("road"), paths = $("lane").querySelectorAll("path"), lane = paths[1], bus = $("bus"), stops = [...$("route").children];
  let total = 0, at = null, h = 0;
  const lay = () => {
    const w = road.clientWidth, narrow = innerWidth < 760; h = road.clientHeight;
    const pts = [[narrow ? 30 : w * .5, -10], ...stops.map((li, i) => [narrow ? (i % 2 ? 40 : 22) : w * (i % 2 ? .2 : .8), li.offsetTop + li.offsetHeight / 2]), [narrow ? 30 : w * .5, h + 10]];
    let d = `M${pts[0]}`;
    for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], m = (y1 - y0) * .5; d += `C${x0} ${y0 + m} ${x1} ${y1 - m} ${x1} ${y1}`; }
    for (const p of paths) p.setAttribute("d", d);
    total = lane.getTotalLength(); drive(1);
  };
  const lengthAt = y => { let a = 0, b = total; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (lane.getPointAtLength(m).y < y) a = m; else b = m; } return a; };
  const drive = k => {
    const want = clamp(innerHeight * .5 - road.getBoundingClientRect().top, 60, h - 40);
    if (k < 1 && Math.abs(want - at) < .4) return; // parked
    at = at === null ? want : at + (want - at) * k;
    const s = lengthAt(at), p = lane.getPointAtLength(s), q = lane.getPointAtLength(Math.min(s + 6, total)), o = lane.getPointAtLength(Math.max(s - 6, 0));
    bus.style.transform = `translate(${p.x}px,${p.y}px) rotate(${Math.atan2(q.y - o.y, q.x - o.x) * 180 / Math.PI + 90}deg)`;
    for (const li of stops) li.classList.toggle("here", at > li.offsetTop - 60);
  };
  new ResizeObserver(lay).observe(road);
  whileSeen(road, dt => drive(still.matches ? 1 : Math.min(1, dt * 5)));
}

// ---------- 58 balls ----------
const pick = i => {
  for (const b of document.querySelectorAll(".picked")) { b.style.setProperty("--c", i % 10); b.style.setProperty("--r", i / 10 | 0); }
};
{
  const names = ["Plain Ball", "Beach Ball", "Blue Marble", "Tin Ball", "Street Basketball", "Bowling Ball", "Tape Ball", "Giant Meatball", "Snowball", "Hay Ball", "Wood Ball", "Yarn Ball", "Slime Drop", "Space Pebble", "Candy Ball", "Cactus Ball", "Neon Ball", "Chain Ball", "Bone Ball", "Soccer Ball", "Ice Cream Scoop", "Sushi Ball", "Wrecking Ball", "Pinecone", "Watermelon", "Slime Blob", "Moon Rock", "Lava Ball", "Ice Ball", "Toxic Ball", "Shadow Ball", "Ruby Ball", "Disco Ball", "Full Moon", "Crystal Ball", "Snow Globe", "Day and Night Ball", "Lucky Eight", "Fire Slime", "Fire Comet", "Golden Ball", "Storm Ball", "Dragon Egg", "Phoenix Egg", "Knight Ball", "Ocean Ball", "Dragon Eye", "Crown Ball", "Ghost Ball", "Shadow Slime", "Storm Planet", "Galaxy Ball", "Eclipse Ball", "Black Hole", "Skull Ball", "Royal Planet", "Slime King", "The Sun"];
  $("picker").innerHTML = names.map((n, i) => `<label title="${n}"><input type="radio" name="ball" id="ball-${i}" value="${i}" aria-label="${n}"${i === 1 ? " checked" : ""}><i class="ball" style="--c:${i % 10};--r:${i / 10 | 0}"></i></label>`).join("");
  const box = document.querySelector(".chosen");
  $("picker").onchange = e => { const i = +e.target.value; pick(i); $("ballname").textContent = names[i]; box.classList.remove("new"); void box.offsetWidth; box.classList.add("new"); };
  box.addEventListener("animationend", () => box.classList.remove("new"));
  pick(1);
}

// ---------- one round of People Ball ----------
{
  const arena = $("arena"), me = $("me"), ball = $("roller"), spin = ball.firstElementChild, flyers = $("flyers"), shout = $("shout"), dash = $("dash");
  const crew = ["stuck-a", "stuck-b", "stuck-c"], beats = ["run", "stuck", "free"].map(k => $("beat-" + k));
  let W, H, D, x, turn = 0, jump = -1, caught = false, phase = "roll", clock = 0, streak = 0, asked = false, fly = [], tries = 0;
  const JUMP = .9;
  const beat = i => beats.forEach((b, j) => b.classList.toggle("on", i === j));
  const say = (text, color) => { shout.textContent = text; shout.style.color = color; shout.classList.remove("on"); void shout.offsetWidth; shout.classList.add("on"); if (asked) $("told").textContent = text; };
  const rider = (n, i, all) => `<img class="rider" src="media/${n}.webp" alt="" style="transform:translate(-50%,-50%) rotate(${i * 360 / all}deg) translateY(-74%)">`;
  const seat = names => { spin.querySelectorAll(".rider").forEach(r => r.remove()); spin.insertAdjacentHTML("beforeend", names.map((n, i) => rider(n, i, names.length)).join("")); };
  const spot = () => W * (W < 700 ? .5 : .52);
  const start = () => { x = -D; phase = "roll"; caught = false; jump = -1; tries++; me.style.opacity = 1; me.src = "media/run-a.webp"; seat(crew); beat(0); ball.style.opacity = 1; };
  const measure = () => { W = arena.clientWidth; H = arena.clientHeight; D = Math.min(H * .4, W * .36); ball.style.width = ball.style.height = D + "px"; me.style.height = D * .92 + "px"; };
  const place = () => {
    const floor = H * .8, up = jump < 0 ? 0 : Math.sin(Math.PI * clamp(jump / JUMP, 0, 1)) * D * 1.25;
    const sink = phase === "drop" ? clock / .45 : 0;
    ball.style.transform = `translate(${x - D / 2}px,${floor - D + sink * D * .55}px) scale(${1 - sink * .75})`; ball.style.opacity = phase === "fly" ? 0 : 1 - Math.max(0, sink - .6) * 2.4;
    spin.style.transform = `rotate(${turn}rad)`;
    const lean = jump < 0 ? Math.sin(clock * 16) * 4 : 0;
    me.style.transform = `translate(${spot() - D * .3}px,${floor - D * .92 - up + (jump < 0 ? -Math.abs(Math.sin(clock * 9)) * 8 : 0)}px) rotate(${lean}deg)`;
  };
  const free = () => {
    const names = caught ? [...crew, "stuck-d"] : crew, T = 1.25, G = H * 3.4, x0 = W * .84, y0 = H * .78;
    fly = names.map((n, i) => {
      const el = new Image(); el.src = `media/${n}.webp`; el.alt = ""; el.className = "fly"; el.style.height = D * .7 + "px"; flyers.append(el);
      const to = n === "stuck-d" ? spot() : W * (.1 + i * .13), y1 = H * .8;
      return { el, x: x0, y: y0, vx: (to - x0) / T, vy: (y1 - y0) / T - G * T / 2, G, a: 0, va: (i % 2 ? 1 : -1) * 6.283 / T };
    });
    beat(2);
    sound.play("cheer", .5); if (caught) say("Break free!", "#5cf06c"); else { streak++; say(`You freed ${crew.length} people!`, "#5cf06c"); }
  };
  const go = () => { asked = true; if (phase === "roll" && !caught && jump < 0) { jump = 0; sound.play("boing", .4); me.src = "media/dash.webp"; } };
  measure(); start(); place();
  new ResizeObserver(() => { measure(); place(); }).observe(arena);
  whileSeen(arena, dt => {
    if (still.matches && !asked) { x = spot() - D * 1.4; place(); return; } // nothing moves until you press Dash
    clock += dt;
    if (jump >= 0) { jump += dt; if (jump >= JUMP) { jump = -1; if (!caught) me.src = "media/run-a.webp"; } }
    if (phase === "roll") {
      const v = D * 2.1 * (1 + Math.min(streak, 6) * .09); x += v * dt; turn += v * dt / (D / 2);
      const near = Math.abs(x - spot()) < D * .3, high = jump >= 0 && Math.sin(Math.PI * jump / JUMP) > .36;
      if (near && !high && !caught) { caught = true; streak = 0; jump = -1; me.style.opacity = 0; seat([...crew, "stuck-d"]); beat(1); sound.play("thump", .7); say("Stuck!", "#ff7ad1"); }
      else if (!caught && x - v * dt <= spot() + D * .3 && x > spot() + D * .3) say(streak ? `Close call! ${streak + 1} in a row` : "Close call!", "#35e6ff");
      if (x >= W * .84) { phase = "drop"; clock = 0; }
    } else if (phase === "drop") { turn += dt * 5; if (clock >= .45) { phase = "fly"; clock = 0; free(); } }
    else {
      for (const f of fly) { f.vy += f.G * dt; f.x += f.vx * dt; f.y = Math.min(f.y + f.vy * dt, H * .81); f.a += f.va * dt; const down = clock > 1.25; if (down) f.vx = f.va = 0; f.el.style.transform = `translate(${f.x}px,${f.y}px) translate(-50%,-100%) rotate(${down ? 0 : f.a}rad)`; f.el.style.opacity = clamp((1.9 - clock) * 4, 0, 1); }
      if (clock > 2) { for (const f of fly) f.el.remove(); fly = []; start(); if (still.matches) asked = false; }
    }
    place();
  });
  arena.addEventListener("pointerdown", go);
  dash.addEventListener("click", e => { if (!e.detail) go(); }); // keyboard and screen readers; a finger or mouse already went through pointerdown
}

// ---------- the flashlight: a real one. Every pixel of the photo knows its colour, which way it faces and how far away it is ----------
{
  const woods = $("woods"), dark = woods.querySelector(".dark"), beast = $("beast"), canvas = $("torch"), near = [30, 42, 58, 78];
  // where it stands each time it has come closer: middle, feet (0 to 1 of the photo), height, how far away in studs
  const PLACES = [[.765, .662, .11, 100], [.725, .70, .20, 60], [.70, .78, .38, 34], [.64, 1.04, .90, 14]];
  let step = 0, away = 0, t = 0, mine = false, x = .5, y = .4, kit = null, tex = null, px = .5, py = .5, lampOn = 1, outage = -9;
  const aim = () => { dark.style.setProperty("--x", x * 100 + "%"); dark.style.setProperty("--y", y * 100 + "%"); };
  for (const k of ["pointermove", "pointerdown"]) woods.addEventListener(k, e => { const r = woods.getBoundingClientRect(); x = (e.clientX - r.left) / r.width; y = (e.clientY - r.top) / r.height; mine = true; aim(); });
  const FRAG = `uniform sampler2D t_colour, t_normal, t_depth, t_lamps, t_moon, t_beast; uniform vec2 size, aim; uniform vec4 frame, who; uniform float far, lamps, time, beam;
  const float TX = .72654; // tan of half the 72 degree view
  vec3 lin(vec3 c) { return c * c; }
  float depth(vec2 p) { return exp2(8.5 - 5.5 * texture2D(t_depth, p).r); }
  vec3 place(vec2 p, float d) { return vec3((p.x * 2. - 1.) * TX, (1. - p.y * 2.) * TX * .5625, -1.) * d; }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec2 s = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), p = (s - frame.xy) / frame.zw;
    float d = depth(p), sky = step(330., d); vec3 col = lin(texture2D(t_colour, p).rgb) * (1. - sky), n = normalize(texture2D(t_normal, p).rgb * 2. - 1.);
    vec3 glow = lin(texture2D(t_moon, p).rgb) * .5 + lin(texture2D(t_lamps, p).rgb) * lamps * .6;
    vec2 b = vec2((p.x - who.x) / (who.w * .27) + .5, (p.y - who.y) / who.w + 1.); // the thing: a cut-out that stands at its own distance
    vec4 it = b.x > 0. && b.x < 1. && b.y > 0. && b.y < 1. && far < d + 4. ? texture2D(t_beast, b) : vec4(0.);
    if (it.a > .02) { it.rgb /= it.a; col = mix(col, lin(it.rgb) * 1.6, it.a); glow = mix(glow, lin(it.rgb) * (.05 + .25 * lamps), it.a); d = mix(d, far, step(.5, it.a)); n = normalize(mix(n, vec3((b.x - .5) * 1.4, .1, 1.), step(.5, it.a))); sky *= 1. - it.a; }
    vec3 P = place(p, d), L = vec3(1.6, -1.5, 0.), dir = normalize(place(aim, 60.) - L), l = P - L; float r = length(l); l /= r;
    float a = dot(l, dir), cone = smoothstep(.945, .992, a) * .55 + smoothstep(.978, .997, a) * .9; cone *= .92 + .08 * sin(acos(min(a, 1.)) * 190.);
    float lit = max(dot(n, -l), 0.) * .85 + .15, shade = 1.;
    if (cone > .003 && sky < .5) { // walk back to the flashlight: is anything in the way?
      float j = hash(s + fract(time)); vec3 stepv = (L - P) / 30.;
      for (int i = 0; i < 26; i++) { vec3 q = P + stepv * (float(i) + .6 + j); if (q.z > -4.) break; vec2 c = vec2(q.x / (-q.z * TX), q.y / (-q.z * TX * .5625)); c = vec2(c.x + 1., 1. - c.y) * .5; float w = depth(c), gap = -q.z - w; if (gap > .9 + w * .02 && gap < 5. + w * .12) { shade = .06; break; } }
    }
    vec3 torch = vec3(1., .93, .78) * cone * beam * lit * shade * 60000. / (r * r + 1400.);
    vec3 c = glow + col * torch * (1. - sky);
    float shaft = smoothstep(.93, 1., dot(normalize(place(p, 1.)), normalize(place(aim, 1.)))); // light in the damp air
    c += vec3(.75, .85, 1.) * shaft * shaft * .018 * beam * (1. + .5 * sin(p.x * 30. + time * .4) * sin(p.y * 22. - time * .3));
    c *= 1. - .85 * smoothstep(.86, 1., s.y / size.y);
    c = 1. - exp(-c * 1.9); gl_FragColor = vec4(sqrt(c) + (hash(s + time) - .5) * .022, 1.);
  }`;
  nearBy(woods, async () => {
    const names = ["colour", "normal", "depth", "lamps", "moon"];
    kit = paint(canvas, FRAG, ["size", "aim", "frame", "who", "far", "lamps", "time", "beam", ...names.map(n => "t_" + n), "t_beast"]); if (!kit) return;
    try { const pics = await Promise.all([...names.map(n => picture(`media/pump/${n}.${n === "depth" ? "png" : "jpg"}`)), picture("media/beast-stand.webp")]); tex = pics.map(kit.load); [...names, "beast"].forEach((n, i) => kit.use(i, tex[i], "t_" + n)); woods.classList.add("live"); if (still.matches) draw(); } catch { kit = null; }
  });
  canvas.addEventListener("webglcontextlost", () => { tex = null; woods.classList.remove("live"); });
  let box = [0, 0, 1, 1];
  const draw = () => {
    if (!tex) return; const [w, h] = kit.fit(1.25), { gl, u } = kit, fw = Math.max(w, h * 16 / 9), fh = fw * 9 / 16; box = [(w - fw) * (w < h * 1.2 ? .72 : .5), (h - fh) * .6, fw, fh]; const q = PLACES[step];
    gl.uniform2f(u.size, w, h); gl.uniform4f(u.frame, ...box); gl.uniform2f(u.aim, (px * w - box[0]) / fw, (py * h - box[1]) / fh); gl.uniform4f(u.who, q[0], q[1], 0, t - outage < 2.6 && t - outage > .3 ? 0 : q[2]); gl.uniform1f(u.far, q[3]); gl.uniform1f(u.lamps, lampOn); gl.uniform1f(u.time, t % 100); gl.uniform1f(u.beam, 1 - .5 * (Math.random() < .012));
    kit.show();
  };
  whileSeen(woods, dt => {
    t += dt;
    if (!mine && !still.matches) { x = .5 + Math.sin(t * .55) * .38; y = .5 + Math.sin(t * .9) * .1; aim(); }
    px += (x - px) * Math.min(1, dt * 9); py += (y - py) * Math.min(1, dt * 9);
    const r = woods.getBoundingClientRect(); let seen;
    if (tex) { const q = PLACES[step], k = canvas.width / r.width, bx = (box[0] + q[0] * box[2]) / k, by = (box[1] + (q[1] - q[2] / 2) * box[3]) / k; seen = Math.hypot(x * r.width - bx, y * r.height - by) < Math.max(110, r.width * .12); }
    else seen = Math.hypot((x - .15) * r.width, (y - .62) * r.height) < clamp(innerWidth * .17, 120, 240) * .9;
    if (still.matches) { draw(); return; }
    const out = t - outage; lampOn = out < 0 ? 1 : out < .3 ? .4 : out < 3 ? 0 : out < 3.4 ? .5 : 1 - .1 * (Math.sin(t * 13) * Math.sin(t * 3.1) > .8);
    away = seen ? 0 : away + dt;
    if (away > 2.4 && out > 4) {
      away = 0;
      if (step < PLACES.length - 1) { step++; beast.style.setProperty("--h", near[step] + "%"); sound.play(step < 3 ? "twig" : "step", .6); if (step === 2) sound.play("whisper", .4); if (step === 3) lampOn = 0; }
      else { outage = t; sound.play("powercut", .5); setTimeout(() => { step = 0; beast.style.setProperty("--h", near[0] + "%"); sound.play("vanish", .5); }, 1500); } // the lights go, and it is back between the trees
    }
    draw();
  });
}

// ---------- serve or refuse ----------
{
  const cars = [
    { pic: "car-woman", person: true, alt: "A tired woman with long black hair. Her mouth is closed. Her hand on the door has five fingers.", why: "Long day, five fingers, no smile. She is a person." },
    { pic: "car-grin", person: false, alt: "A driver in an orange sweater with a huge smile that shows every tooth.", why: "People don't smile like that." },
    { pic: "car-man", person: true, alt: "An old man with grey hair and tired eyes. He is not smiling.", why: "He only looks scary. He is a person." },
  ];
  let at = 0, right = 0;
  const show = () => {
    $("car").src = `media/${cars[at].pic}.jpg`; $("car").alt = cars[at].alt;
    $("count").textContent = `Car ${at + 1} of ${cars.length}.`; $("say").textContent = "Look closely, then decide.";
    $("serve").hidden = $("refuse").hidden = false; $("next").hidden = true; $("shift").classList.remove("wrong");
  };
  const choose = serve => {
    const c = cars[at], ok = serve === c.person, last = at === cars.length - 1;
    right += ok; sound.play(ok ? "register" : "wrong", .5); $("shift").classList.toggle("wrong", !ok);
    $("say").textContent = (ok ? "Right. " : "Wrong. ") + c.why + (ok ? "" : " It comes closer.") + (last ? ` You got ${right} of ${cars.length}.` : "");
    $("serve").hidden = $("refuse").hidden = true;
    $("next").textContent = last ? "Start again" : "Next car"; $("next").hidden = false; $("next").focus({ preventScroll: true });
  };
  $("serve").onclick = () => choose(true);
  $("refuse").onclick = () => choose(false);
  $("next").onclick = () => { at = (at + 1) % cars.length; if (!at) right = 0; show(); $("serve").focus({ preventScroll: true }); };
  show();
}

// ---------- coming soon: where tools/soon.py cut each piece out, left, top and width in % ----------
const PLATES = {"plate-burger": [37.0, 30.48, 26.1], "plate-pancakes": [37.0, 30.32, 26.0], "plate-lobster": [37.0, 31.13, 27.4], "plate-soup": [36.2, 29.03, 26.9], "plate-spaghetti": [37.0, 31.13, 26.1], "plate-eggs": [36.9, 33.23, 26.1], "plate-steak": [37.0, 30.32, 26.1], "plate-cake": [37.0, 31.29, 26.1], "tray": [17.5, 30.48, 65.0]};
const CAR = {"car-wheel-fr": [19.07, 56.5, 13.73], "car-wheel-br": [42.27, 43.6, 12.2], "car-rocket": [53.33, 26.2, 16.53], "car-board": [51.6, 15.1, 27.0], "car-body": [19.07, 35.7, 51.73], "car-door": [51.93, 41.2, 13.53], "car-wheel-bl": [63.47, 49.2, 12.87], "car-wheel-fl": [40.33, 66.9, 14.93], "car-duck": [30.73, 37.5, 11.2]};

// ---------- Walk the Giant Dog: he pulls, you pull back ----------
{
  const DOG = /*DOG*/{"collar": [[63.62, 31.89], [63.62, 31.36], [63.62, 31.6], [63.62, 32.46], [63.62, 31.89], [63.62, 31.36], [63.62, 31.6], [63.62, 32.46]], "foot": [50.38, 82.18]}/*END*/, KID = /*KID*/{"kid-walk": [36.14, 16.07, 33.57, [58.8, 51.02]], "kid-pull": [19.57, 21.43, 40.57, [43.95, 33.0]], "kid-fly": [24.71, 33.75, 52.0, [74.22, 43.78]], "foot": [50.0, 78.74]}/*END*/, WIDE = { dog: 11.4, kid: 11.15 }, GROUND = .8537, HIGH = 33, TILE = 72; // from tools/soon2.py; the street is 33 game studs high and comes round after 72
  const road = $("dogwalk"), strip = road.querySelector("i"), rope = road.querySelector("path"), kid = road.querySelector(".kid"), dog = road.querySelector(".dog"), say = $("leash"), hold = $("hold"), route = $("trip");
  let phase = "walk", pull = .2, way = 0, size = 0, want = 0, t = 0, since = 0, far = 0, step = 0, run = 0, next = 3, squirrel = 0, pose = "", frames = [];
  nearBy(road, () => { frames = DOG.collar.map((_, i) => { const p = new Image(); p.src = `media/soon/dog-${i}.webp`; return p; }); for (const k in KID) if (k !== "foot") new Image().src = `media/soon/${k}.webp`; strip.style.visibility = ""; place(); });
  const tell = (words, button = "Pull him back") => { if (say.textContent !== words) say.textContent = words; if (hold.textContent !== button) hold.textContent = button; };
  const go = p => { phase = p; since = 0; };
  const fresh = () => { pull = .15; way = run = squirrel = 0; next = t + 2.5; go("walk"); };
  const tug = () => {
    say.setAttribute("aria-live", "polite");
    if (phase !== "walk") { fresh(); tell("Hold on tight!"); return still.matches && place(); }
    sound.play("stretch", .35, 1.3); pull = Math.max(0, pull - .17);
    if (still.matches) { way += .25; if (way >= 1) { size = want = Math.min(1, want + .34); way = 1; go("home"); tell("You made it! He got bigger.", "Walk him again"); } else tell("Good boy. Keep going!"); place(); }
  };
  hold.onclick = tug; road.onclick = tug;
  const place = () => {
    if (!frames.length) return; const W = road.offsetWidth, H = road.offsetHeight, u = H / HIGH, slim = W < 760, y = GROUND * H;
    const top = Math.min(3.1, W * (slim ? .8 : .52) / u / 9), k = top * (.66 + .34 * size), i = Math.floor(step) % frames.length, tile = TILE * u;
    strip.style.width = W + tile + "px"; strip.style.transform = `translateX(${-(far * u % tile)}px)`;
    const shake = still.matches ? 0 : Math.sin(t * 50) * pull ** 3 * .12, dw = WIDE.dog * k * u, dh = dw * 760 / 900, mid = W * (slim ? .6 : .72), dx = mid + (pull * 1.6 + run) * u - dw * DOG.foot[0] / 100, dy = y - dh * DOG.foot[1] / 100;
    if (dog.src !== frames[i].src) dog.src = frames[i].src; dog.style.width = dw + "px"; dog.style.transform = `translate(${dx}px,${dy}px)`;
    const now = phase === "loose" || pull > .72 ? "kid-fly" : pull > .34 ? "kid-pull" : "kid-walk"; if (now !== pose) { pose = now; kid.src = `media/soon/${now}.webp`; }
    const [l, tp, w, hand] = KID[now], kw = WIDE.kid * u, kh = kw * 560 / 700, lie = phase === "loose", hop = still.matches ? 0 : now === "kid-walk" ? Math.abs(Math.sin(t * 7)) * .25 : now === "kid-fly" && !lie ? .5 + Math.sin(t * 13) * .35 : 0;
    const kx = Math.max(W * .12, mid - (4.6 * k + 2.5) * u) - kw * KID.foot[0] / 100 + (now === "kid-fly" ? 1.2 * u : 0), ky = y - kh * KID.foot[1] / 100 + ((lie ? 1.35 : 0) - hop + shake) * u;
    kid.style.width = kw * w / 100 + "px"; kid.style.transform = `translate(${kx + kw * l / 100}px,${ky + kh * tp / 100}px)`;
    const a = [kx + kw * hand[0] / 100, ky + kh * hand[1] / 100], c = DOG.collar[i], b = [dx + dw * c[0] / 100, dy + dh * c[1] / 100], sag = (1 - Math.min(1, pull * 1.5)) * 3.2 * u;
    rope.setAttribute("d", lie ? `M${b[0] - 9 * u} ${y - Math.sin(t * 20) * .3 * u}Q${b[0] - 4 * u} ${y} ${b[0]} ${b[1]}` : `M${a[0]} ${a[1]}Q${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2 + sag} ${b[0]} ${b[1]}`);
    route.style.width = `calc((100% - 6px) * ${Math.max(.03, way)})`; hold.classList.toggle("hard", phase === "walk" && pull > .72);
  };
  tell("Don't let go!");
  whileSeen(road, dt => {
    if (still.matches || !frames.length) return; t += dt; since += dt; size += (want - size) * Math.min(1, dt * 2.5);
    if (phase === "walk") {
      if (t > next) { squirrel = 1.1; next = t + 3.5 + Math.random() * 2; sound.play("boing", .3, 1.4); } squirrel = Math.max(0, squirrel - dt);
      pull += (.1 + want * .1 + (squirrel ? .24 : 0)) * dt; way = Math.min(1, way + dt / 13); const v = 5 + pull * 15; far += v * dt; step += v * dt * .85;
      tell(pull > .72 ? "He is too strong!" : squirrel ? "He saw a squirrel!" : way > .7 ? "Almost at the park!" : "Don't let go!");
      if (pull >= 1) { go("loose"); tell("He got loose!", "Catch him"); sound.play("whoosh", .6); sound.play("thump", .6); }
      else if (way >= 1) { go("home"); want = Math.min(1, want + .34); tell(want < 1 ? "You made it! He got bigger." : "You made it! He is huge now.", "Walk him again"); sound.play("cheer", .5); }
    } else if (phase === "loose") { run += (14 + since * 26) * dt; step += dt * 22; if (since > 5) fresh(); }
    else { pull = Math.max(0, pull - dt); if (since > 5) fresh(); }
    place();
  });
  new ResizeObserver(place).observe(road);
}

// ---------- Mom Can't Know: hide every pet before the door opens ----------
{
  const ROOM = /*ROOM*/{"room": [0.0, 14.1, 88.5], "crack": [[36.29, 55.12], [47.2, 56.31]], "mom": [29.83, 20.9, 21.0], "bed": [48.17, 53.2, 37.83], "curtain": [59.83, 21.9, 24.33], "hamster": [29.83, 65.1, 10.5], "puppy": [25.75, 47.8, 14.58], "penguin": [51.0, 46.9, 10.67], "giraffe": [46.42, 25.0, 15.25], "giraffe-lamp": [46.42, 24.5, 17.08]}/*END*/, room = $("room"), say = $("mom"), hide = $("hide"), cash = $("cash");
  // where each pet goes to hide, in % of the room, how many tries it takes, and what it pays
  const PETS = { penguin: { to: [9.5, 0], tries: 1, pays: 5 }, giraffe: { to: [0, 0], tries: 3, pays: 50, late: true }, puppy: { to: [30, 8], tries: 2, pays: 10 }, hamster: { to: [26, -4], tries: 1, pays: 1 } };
  const layer = (name, cls) => { const el = new Image(), [l, t, w] = ROOM[name]; el.alt = ""; el.loading = "lazy"; el.src = `media/soon/${name}.webp`; el.className = cls || ""; Object.assign(el.style, { left: l + "%", top: t + "%", width: w + "%" }); room.append(el); return el; };
  layer("room"); const crack = document.createElement("i"), [c0, c1] = ROOM.crack; crack.className = "crack"; room.append(crack); const door = layer("mom", "door");
  Object.assign(crack.style, { left: c0[0] + "%", top: c0[1] - .5 + "%", width: c1[0] - c0[0] + "%", transform: `rotate(${Math.atan2((c1[1] - c0[1]) * 10, (c1[0] - c0[0]) * 12)}rad)` });
  const pets = Object.entries(PETS).map(([name, p]) => ({ ...p, name, left: p.tries, out: !p.late, gone: false }));
  for (const p of pets) { p.el = layer(p.name, "pet"); if (p.name === "giraffe") { p.lamp = layer("giraffe-lamp", "pet"); p.lamp.onclick = () => tuck(p); } p.el.onclick = () => tuck(p); if (p.name === "penguin") layer("curtain").style.pointerEvents = "none"; }
  layer("bed").style.pointerEvents = "none"; room.append(pets.find(p => p.name === "hamster").el, cash);
  let phase = "calm", t = 0, wait = 6, money = 0, paid = 0, grown = 1, steps = 0;
  const bed = room.querySelector('img[src*="bed"]'), here = () => pets.filter(p => p.out && !p.gone), bare = () => here().filter(p => p.left);
  const show = () => {
    for (const p of pets) {
      const hid = !p.left, w = room.offsetWidth / 100, lamp = p.lamp && hid; p.el.classList.toggle("gone", !p.out || p.gone || !!lamp); p.lamp?.classList.toggle("gone", !p.out || p.gone || !lamp);
      const big = hid && !p.lamp ? 1 : grown, squeeze = !hid && p.left < p.tries ? .9 : 1; (lamp ? p.lamp : p.el).style.transform = `translate(${hid ? p.to[0] * w : 0}px,${hid ? p.to[1] * w : 0}px) scale(${big * (2 - squeeze)},${big * squeeze})`;
      if (p.name === "hamster") hid ? bed.before(p.el) : bed.after(p.el);
    }
    room.classList.toggle("near", phase === "steps" || phase === "look"); door.classList.toggle("open", phase === "look"); cash.textContent = "$" + money;
  };
  const tell = w => { say.textContent = w; }, to = (p, secs) => { phase = p; t = 0; wait = secs; };
  const tuck = p => {
    say.setAttribute("aria-live", "polite"); if (phase === "look" || !p || !p.left) return; p.left--; sound.play(p.left ? "stretch" : "whoosh", .5);
    if (p.left) tell(p.name === "giraffe" ? "The neck won't fit! Push again!" : "Push harder!"); else tell(p.name === "giraffe" ? "He is a lamp now." : bare().length ? `The ${p.name} is hidden.` : "Act normal!");
    if (!bare().length) { if (phase === "calm") to("steps", 1.6); else wait = Math.min(wait, t + 1); } show();
  };
  hide.onclick = () => tuck(bare().sort((a, b) => a.tries - b.tries)[0]);
  tell("Mom is away. Easy money!"); show(); new ResizeObserver(show).observe(room);
  whileSeen(room, dt => {
    t += dt;
    if (phase === "calm" && (paid += dt) > 1) { paid = 0; for (const p of bare()) { const won = p.pays * Math.round(grown * 10 - 9); money += won; if (still.matches) continue; const [l, top, w] = ROOM[p.name], e = document.createElement("em"); e.textContent = "+$" + won; e.style.left = l + w / 2 + "%"; e.style.top = top - 3 + "%"; e.onanimationend = () => e.remove(); room.append(e); } cash.textContent = "$" + money; }
    if (phase === "steps" && t > steps) { steps = t + .55; sound.play("step", .3 + .5 * t / wait); }
    if (t < wait) return;
    if (phase === "calm") { steps = 0; to("steps", 4 + here().length * 1.1); tell("Mom is coming! Hide them!"); }
    else if (phase === "steps") { const seen = bare().sort((a, b) => b.pays - a.pays)[0]; to("look", 3); sound.play("creak", .6); if (seen) { seen.caught = true; tell(`Why is there a ${seen.name.toUpperCase()}?!`); sound.play("wrong", .5); } else tell("Hmm. It is very quiet in here."); }
    else {
      const lost = pets.find(p => p.caught), new_ = pets.find(p => !p.out); for (const p of pets) { p.left = p.tries; p.gone = false; p.caught = false; }
      if (lost) { lost.gone = true; tell(`Mom took the ${lost.name}. You will get it back.`); } else if (new_) { new_.out = true; tell("Phew! Your new pet is here. It is a giraffe."); } else { grown = Math.min(1.2, grown + .1); tell("Phew! Your pets got bigger."); }
      sound.play(lost ? "exhale" : "register", .5); to("calm", 6);
    }
    show();
  });
}

// ---------- Don't Drop the Plates: a tower that leans when you move the tray ----------
{
  const tower = $("tower"), tray = tower.querySelector("img"), tally = $("tally"), add = $("plate"), FOOD = Object.keys(PLATES).filter(k => k !== "tray"), STEP = 6.6;
  let stack = [], x = 0, want = 0, lean = 0, spin = 0, t = 0, down = 0, best = 0;
  const sit = (i, [l, top, w]) => Object.assign(i.style, { left: l + "%", top: top + "%", width: w + "%" });
  sit(tray, PLATES.tray);
  const count = () => { best = Math.max(best, stack.length); tally.textContent = `${stack.length} plates` + (best > stack.length ? `, your best is ${best}` : ""); };
  const more = () => {
    const food = FOOD[(Math.random() * FOOD.length) | 0], el = new Image(); el.src = `media/soon/${food}.webp`; el.alt = ""; sit(el, PLATES[food]); tower.append(el);
    stack.push({ el, turn: Math.random() * 6 - 3, vx: 0, vy: 0, x: 0, y: 0, r: 0, drop: 1 });
  };
  const fresh = () => { for (const p of stack) p.el.remove(); stack = []; lean = spin = down = 0; for (let i = 0; i < 5; i++) more(); count(); place(); };
  const place = () => {
    const w = tower.offsetWidth / 100, a = still.matches ? 0 : x; tray.style.transform = `translateX(${a * w}px)`;
    stack.forEach((p, i) => { const k = (i + 1) / 6; p.el.style.transform = down ? `translate(${p.x * w}px,${p.y * w}px) rotate(${p.r}deg)` : `translate(${(a + lean * k ** 1.6 * 9) * w}px,${(-i * STEP * .62 - p.drop ** 2 * 20) * w}px) rotate(${lean * k * 20 + p.turn}deg)`; });
  };
  const fall = () => {
    sound.play("wrong", .5); sound.play("thump", .6); tally.textContent = `You dropped ${stack.length} plates!`; const s = Math.sign(lean) || 1;
    stack.forEach((p, i) => { const k = (i + 1) / 6; p.x = x + lean * k ** 1.6 * 9; p.y = -i * STEP * .62; p.r = lean * k * 20; p.vx = s * (8 + i * 5 + Math.random() * 12); p.vy = -20 - Math.random() * 25; p.spin = s * (90 + Math.random() * 260); });
    down = .001;
  };
  add.onclick = () => {
    if (down) return fresh();
    more(); sound.play("click", .5); count(); spin += (Math.random() - .5) * .9;
    if (still.matches) { if (stack.length > 12) return fresh(); stack.forEach(p => p.drop = 0); place(); }
  };
  const aim = e => { const r = tower.parentElement.getBoundingClientRect(), c = tower.getBoundingClientRect(); want = clamp((e.clientX - c.left - c.width / 2) / r.width * 60, -17, 17); };
  $("diner").addEventListener("pointermove", aim); $("diner").addEventListener("pointerdown", e => { if (!e.target.closest("button")) aim(e); });
  fresh(); if (still.matches) { stack.forEach(p => p.drop = 0); place(); }
  whileSeen(tower, dt => {
    if (still.matches) return; t += dt;
    if (down) { down += dt; for (const p of stack) { p.vy += 190 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.spin * dt; } if (down > 2) fresh(); return place(); }
    const old = x; x += (want - x) * Math.min(1, dt * 5); const push = (x - old) / Math.max(dt, .001), n = stack.length;
    // a stick standing on your hand: it falls faster the further it leans, and a tall one is harder to hold
    spin += (lean * (n * .7 - 9) - push * .17 * (.6 + n * .07) + Math.sin(t * 1.7) * .5 + Math.sin(t * 2.9) * .3) * dt; spin *= 1 - 1.1 * dt; lean += spin * dt;
    for (const p of stack) p.drop = Math.max(0, p.drop - dt * 4);
    if (Math.abs(lean) * (n / 6) ** .8 > 1.05) fall(); place();
  });
}

// ---------- Drive It Till It Breaks: every bump takes a part ----------
{
  const junk = $("junk"), say = $("parts"), bump = $("bump"), NAMES = { "car-wheel-fl": "a wheel", "car-wheel-fr": "a wheel", "car-wheel-bl": "a tractor wheel", "car-wheel-br": "a tractor wheel", "car-rocket": "the rocket", "car-board": "the ironing board", "car-door": "the door", "car-duck": "the duck" };
  const parts = Object.entries(CAR).map(([name, [l, top, w]]) => { const el = new Image(); el.src = `media/soon/${name}.webp`; el.alt = ""; Object.assign(el.style, { left: l + "%", top: top + "%", width: w + "%" }); junk.append(el); return { el, name, x: 0, y: 0, r: 0, vx: 0, vy: 0, spin: 0, off: false, back: 0, mid: l + w / 2 - 50 }; });
  const loose = parts.filter(p => NAMES[p.name]), on = () => loose.filter(p => !p.off); let hop = 0, up = 0, t = 0, tilt = 0;
  const place = () => {
    const w = junk.offsetWidth / 100, rattle = still.matches ? 0 : Math.sin(t * 47) * .12; 
    for (const p of parts) { p.el.style.transform = p.off ? `translate(${p.x * w}px,${p.y * w}px) rotate(${p.r}deg)` : `translate(${p.x * p.back * w}px,${(p.y * p.back - up + rattle) * w}px) rotate(${p.r * p.back}deg)`; p.el.style.visibility = p.off && (p.y > 90 || still.matches) ? "hidden" : ""; }
    junk.style.transform = `rotate(${tilt}deg)`;
  };
  const words = first => { const n = on().length; say.textContent = first ? `${n} parts left` : n ? `You lost ${lost}! ${n} ${n === 1 ? "part" : "parts"} left` : "Nothing left. Keep driving!"; bump.textContent = n ? "Hit a bump" : "Build it again"; };
  let lost = "";
  const hit = p => {
    if (!on().length) { for (const q of loose) { q.off = false; q.back = still.matches ? 0 : 1; q.y = Math.min(q.y, 90); } sound.play("stretch", .5); words(true); return place(); }
    p = p && !p.off && NAMES[p.name] ? p : on()[(Math.random() * on().length) | 0]; lost = NAMES[p.name];
    p.off = true; p.x = 0; p.y = -up; p.r = 0; p.vx = (p.mid < 0 ? -1 : 1) * (22 + Math.random() * 30); p.vy = -75 - Math.random() * 30; p.spin = (Math.random() < .5 ? -1 : 1) * (160 + Math.random() * 300);
    hop = 34; sound.play(p.name === "car-duck" ? "boing" : "thump", .6); words(false); place();
  };
  bump.onclick = () => hit();
  junk.onclick = e => { const p = parts.find(q => q.el === e.target); if (p) hit(p); };
  words(true); place();
  whileSeen(junk, dt => {
    if (still.matches) return; t += dt; hop -= 150 * dt; up += hop * dt; if (up < 0) { up = 0; hop = hop < -14 ? -hop * .3 : 0; } tilt += ((on().some(p => p.name.includes("wheel-f")) ? 0 : -2.5) + Math.sin(t * 9) * .15 - up * .3 - tilt) * Math.min(1, dt * 9);
    for (const p of parts) { if (p.off && p.y < 120) { p.vy += 170 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.spin * dt; } else if (!p.off && p.back) p.back = Math.max(0, p.back - dt * 2.4); }
    place();
  });
}

// ---------- the vote ----------
{
  // The Google Form that counts the votes. It only takes the two names in data-game. New games? New form, and a new KEY so everybody can vote again.
  const URL = "https://docs.google.com/forms/d/e/1FAIpQLSf4KK1Ed6HWpxomedTyGhY0lFPlapJBnt0bapCE0EtyljFVHA/formResponse", FIELD = "entry.759976231", KEY = "jem-vote-1";
  const ballot = $("ballot"), picks = [...ballot.querySelectorAll(".pick")], say = $("votesay");
  const done = game => {
    const mine = picks.find(p => p.dataset.game === game); if (!mine) return;
    sound.play("thump", .7); mine.classList.add("mine"); ballot.classList.add("done"); ballot.style.setProperty("--m", mine === picks[0] ? "62%" : "38%");
    say.textContent = `You voted for ${game}. Tell your friends to vote too.`;
  };
  for (const p of picks) p.querySelector("button").onclick = async () => {
    const buttons = ballot.querySelectorAll("button");
    buttons.forEach(b => b.disabled = true);
    try {
      await fetch(URL, { method: "POST", mode: "no-cors", body: new URLSearchParams({ [FIELD]: p.dataset.game }) });
      // shortcut: one vote for each browser, so a cheater can clear it and vote again. Vote inside a Roblox game if that ever matters.
      try { localStorage.setItem(KEY, p.dataset.game); } catch {}
      done(p.dataset.game);
    } catch { say.textContent = "That didn't send. Check your internet and vote again."; buttons.forEach(b => b.disabled = false); }
  };
  try { done(localStorage.getItem(KEY)); } catch {}
}

// ---------- your idea ----------
{
  // The Google Form that keeps the ideas, and the number of each question in it.
  const FORM = { url: "https://docs.google.com/forms/d/e/1FAIpQLSeS6jpQCX2qPKw3pEyN_fW-H91oChaP6jgqnv5m-nAsG5RICA/formResponse", kind: "entry.1302865744", title: "entry.967971785", text: "entry.494487370", ticket: "entry.713957336" };
  const kinds = { scary: ["pump-station", "beast-crawl", "run-b"], chase: ["map-street", "dash", "run-b"], funny: ["map-park", "stuck-b", "cheer"], adventure: ["map-castle", "stuck-d", "stuck-c"], survival: ["map-snow", "stuck-c", "stuck-a"] };
  const form = $("idea"), cover = $("cover"), title = $("covername"), send = form.querySelector("button");
  const draw = () => {
    const name = form.title.value.trim() || "Your Game", kind = form.kind.value;
    title.textContent = name; title.classList.toggle("long", name.length > 14);
    if (cover.dataset.kind === kind) return;
    cover.dataset.kind = kind;
    cover.querySelectorAll("img").forEach((img, i) => img.src = `media/${kinds[kind][i]}.${i ? "webp" : "jpg"}`);
    cover.classList.remove("new"); void cover.offsetWidth; cover.classList.add("new");
  };
  // Links, emails, @names and phone numbers stay out: many players are kids.
  const personal = s => /https?:|www\.|\w\.(com|net|org|gg|io)\b|@\w|(\d[\s().-]*){7,}/i.test(s);
  const ticket = () => "JEM-" + [...crypto.getRandomValues(new Uint8Array(6))].map(n => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32]).join("");
  form.addEventListener("input", () => { $("ideasay").textContent = ""; draw(); });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const name = form.title.value.trim(), text = form.text.value.trim();
    if (!name || text.length < 15) return void ($("ideasay").textContent = "Tell us a bit more about your game.");
    if (personal(name + " " + text)) return void ($("ideasay").textContent = "Take out links, @names and phone numbers, then send it again.");
    const code = ticket();
    send.disabled = true;
    try {
      // shortcut: Google never lets us read its answer, so only a lost connection shows as an error. Use our own server if ideas go missing.
      await fetch(FORM.url, { method: "POST", mode: "no-cors", body: new URLSearchParams({ [FORM.kind]: form.kind.value, [FORM.title]: name, [FORM.text]: text, [FORM.ticket]: code }) });
      $("stubcode").textContent = code; sound.play("ticket", .6); form.hidden = true; $("stub").hidden = false; $("stub").focus({ preventScroll: true }); $("stub").scrollIntoView({ block: "center" });
    } catch { $("ideasay").textContent = "That didn't send. Check your internet and try again."; }
    send.disabled = false;
  });
  $("again").onclick = () => { form.reset(); draw(); $("stub").hidden = true; form.hidden = false; form.title.focus({ preventScroll: true }); };
  draw();
}

// ---------- the top bar: the letter of the game you are looking at lights up ----------
{
  const bar = $("bar"), links = [...bar.querySelectorAll("nav a")];
  for (const s of document.querySelectorAll("main>section,footer")) new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return; here(s);
  }, { rootMargin: "-45% 0px -54% 0px" }).observe(s);
  const here = s => {
    bar.dataset.at = document.body.dataset.at = s.id;
    sound.loop("engine", s.id === "survive-the-bus" ? .16 : 0, .8); sound.loop("crickets", s.id === "last-pump" ? .3 : 0); sound.loop("generator", s.id === "last-pump" || s.id === "hero" ? .07 : 0, .7); links.forEach(a => a.hash === "#" + s.id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
  };
  addEventListener("soundon", () => here($(bar.dataset.at || "hero") || $("hero")));
}

// ---------- the play bar steps aside when a big play button is already on screen ----------
{
  const seen = new Set(), watch = new IntersectionObserver(es => { for (const e of es) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); document.body.classList.toggle("canplay", seen.size > 0); }, { threshold: .9 });
  document.querySelectorAll(".stack :is(.busplay,.ballplay),.board .play").forEach(b => watch.observe(b));
}

// ---------- stop moving for a while and something looks over the edge ----------
if (!still.matches) {
  const lurk = $("lurk"); let timer;
  const calm = () => { lurk.classList.remove("up"); clearTimeout(timer); timer = setTimeout(() => {
    const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName), film = [...document.querySelectorAll("video")].some(v => !v.paused);
    if (typing || film || /^(hero|block|last-pump|soon|socials)?$/.test($("bar").dataset.at || "")) return calm();
    lurk.style.left = 12 + Math.random() * 66 + "%"; lurk.classList.add("up"); sound.play("creak", .4);
  }, 7000); };
  for (const k of ["pointermove", "pointerdown", "scroll", "keydown"]) addEventListener(k, calm, { passive: true });
  calm();
}
}
