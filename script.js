{
const $ = id => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion:reduce)");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Runs step(seconds) every frame, only while the element is on screen.
const whileSeen = (el, step) => {
  let on = false, last = 0;
  const tick = now => { if (!on) return; step(Math.min((now - last) / 1000, .05)); last = now; requestAnimationFrame(tick); };
  new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting; if (on && !was) { last = performance.now(); requestAnimationFrame(tick); } }).observe(el);
};

for (const s of document.querySelectorAll("main>section,footer")) new IntersectionObserver(([e]) => s.classList.toggle("away", !e.isIntersecting)).observe(s);

// ---------- the ruby: a cube with cut edges and corners ----------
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
  face([0, 0, -1], down, "#people-ball", "", pic("ball-run.jpg", "logo-ball.png"), true);
  face([-1, 0, 0], down, "#socials", "Our socials", `<span class="soc"><svg><use href="#yt"/></svg><svg><use href="#tt"/></svg>Follow us</span>`);
  face([0, -1, 0], [0, 0, 1], "#people-ball", "People Ball", `<span class="tip">${pic("ball-key.jpg", "logo-ball.png")}</span>`);
  face([0, 1, 0], [0, 0, -1], "#studio", "", `<span class="soc">JEM</span>`, true);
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
  const light = unit([-.5, -.75, .6]), stops = [[74, 3, 20], [150, 10, 38], [226, 36, 70], [255, 130, 152], [255, 240, 243]];
  let yaw = -45, tilt = -27, vy = 0, held = null, moved = 0, t = 0;
  const draw = () => {
    const bob = still.matches ? 0 : Math.sin(t * 1.4) * 9;
    root.style.transform = `translateY(${bob}px) rotateX(${tilt}deg) rotateY(${yaw}deg)`;
    const cy = Math.cos(yaw * Math.PI / 180), sy = Math.sin(yaw * Math.PI / 180), cx = Math.cos(tilt * Math.PI / 180), sx = Math.sin(tilt * Math.PI / 180);
    for (const { el, n } of sides) {
      const x = n[0] * cy + n[2] * sy, z = -n[0] * sy + n[2] * cy, y2 = n[1] * cx - z * sx, z2 = n[1] * sx + z * cx;
      if (z2 < -.05) continue;
      const s = clamp((x * light[0] + y2 * light[1] + z2 * light[2]) * .62 + .4, 0, 1);
      if (el.tagName === "A") { el.style.setProperty("--d", ((1 - s) * .5).toFixed(3)); continue; }
      const f = s * 3.999, i = f | 0, q = f - i;
      el.style.background = `rgb(${stops[i].map((c, j) => c + (stops[i + 1][j] - c) * q | 0).join()})`;
    }
  };
  size(); draw();
  new ResizeObserver(() => { size(); draw(); }).observe(root.parentElement);
  whileSeen(root.parentElement, dt => {
    if (still.matches && !held && Math.abs(vy) < 1) return;
    t += dt;
    if (!held) { const calm = still.matches || root.matches(":hover,:focus-within") ? 0 : 20; vy += (calm - vy) * Math.min(1, dt * 1.6); yaw += vy * dt; tilt += (-27 - tilt) * Math.min(1, dt * 1.5); }
    draw();
  });
  root.addEventListener("pointerdown", e => { held = { x: e.clientX, y: e.clientY, at: e.timeStamp }; moved = 0; vy = 0; });
  addEventListener("pointermove", e => {
    if (!held) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y; moved += Math.abs(dx) + Math.abs(dy);
    yaw += dx * .5; tilt = clamp(tilt - dy * .4, -70, 60); vy = dx * .5 / Math.max((e.timeStamp - held.at) / 1000, .008);
    vy = clamp(vy, -520, 520); held = { x: e.clientX, y: e.clientY, at: e.timeStamp }; draw();
  });
  for (const k of ["pointerup", "pointercancel"]) addEventListener(k, () => { held = null; });
  root.addEventListener("dragstart", e => e.preventDefault());
  root.addEventListener("click", e => { if (moved > 8) e.preventDefault(); }, true);
  root.addEventListener("focusin", e => { // turn the ruby so the chosen side can be seen
    if (!e.target.matches(":focus-visible")) return;
    const s = sides.find(q => q.el === e.target); vy = 0;
    if (s && !s.n[1]) yaw = -Math.atan2(s.n[0], s.n[2]) * 180 / Math.PI - 20;
    draw();
  });
}

// ---------- the eyes on the bus buttons follow you ----------
addEventListener("pointermove", e => {
  for (const b of document.querySelectorAll(".eyes b")) {
    const r = b.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, d = Math.hypot(x, y) || 1, k = Math.min(7, d / 12);
    b.style.setProperty("--ex", x / d * k + "px"); b.style.setProperty("--ey", y / d * k + "px");
  }
}, { passive: true });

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
    const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); b.lastChild.textContent = on ? "Look away" : "Look again";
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
    if (caught) say("Break free!", "#5cf06c"); else { streak++; say(`You freed ${crew.length} people!`, "#5cf06c"); }
  };
  const go = () => { asked = true; if (phase === "roll" && !caught && jump < 0) { jump = 0; me.src = "media/dash.webp"; } };
  measure(); start(); place();
  new ResizeObserver(() => { measure(); place(); }).observe(arena);
  whileSeen(arena, dt => {
    if (still.matches && !asked) { x = spot() - D * 1.4; place(); return; } // nothing moves until you press Dash
    clock += dt;
    if (jump >= 0) { jump += dt; if (jump >= JUMP) { jump = -1; if (!caught) me.src = "media/run-a.webp"; } }
    if (phase === "roll") {
      const v = D * 2.1 * (1 + Math.min(streak, 6) * .09); x += v * dt; turn += v * dt / (D / 2);
      const near = Math.abs(x - spot()) < D * .3, high = jump >= 0 && Math.sin(Math.PI * jump / JUMP) > .36;
      if (near && !high && !caught) { caught = true; streak = 0; jump = -1; me.style.opacity = 0; seat([...crew, "stuck-d"]); beat(1); say("Stuck!", "#ff7ad1"); }
      else if (!caught && x - v * dt <= spot() + D * .3 && x > spot() + D * .3) say(streak ? `Close call! ${streak + 1} in a row` : "Close call!", "#ffd23e");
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

// ---------- the flashlight: what you look at stands still, what you don't comes closer ----------
{
  const woods = $("woods"), dark = woods.querySelector(".dark"), beast = $("beast"), near = [30, 42, 58, 78];
  let step = 0, away = 0, t = 0, mine = false, x = .5, y = .4;
  const aim = () => { dark.style.setProperty("--x", x * 100 + "%"); dark.style.setProperty("--y", y * 100 + "%"); };
  for (const k of ["pointermove", "pointerdown"]) woods.addEventListener(k, e => { const r = woods.getBoundingClientRect(); x = (e.clientX - r.left) / r.width; y = (e.clientY - r.top) / r.height; mine = true; aim(); });
  whileSeen(woods, dt => {
    t += dt;
    if (!mine && !still.matches) { x = .5 + Math.sin(t * .55) * .38; y = .5 + Math.sin(t * .9) * .1; aim(); }
    const r = woods.getBoundingClientRect(), seen = Math.hypot((x - .15) * r.width, (y - .62) * r.height) < clamp(innerWidth * .17, 120, 240) * .9;
    away = seen ? 0 : away + dt;
    if (away > 2.2 && step < near.length - 1) { away = 0; step++; beast.style.setProperty("--h", near[step] + "%"); }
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
    right += ok; $("shift").classList.toggle("wrong", !ok);
    $("say").textContent = (ok ? "Right. " : "Wrong. ") + c.why + (ok ? "" : " It comes closer.") + (last ? ` You got ${right} of ${cars.length}.` : "");
    $("serve").hidden = $("refuse").hidden = true;
    $("next").textContent = last ? "Start again" : "Next car"; $("next").hidden = false; $("next").focus({ preventScroll: true });
  };
  $("serve").onclick = () => choose(true);
  $("refuse").onclick = () => choose(false);
  $("next").onclick = () => { at = (at + 1) % cars.length; if (!at) right = 0; show(); $("serve").focus({ preventScroll: true }); };
  show();
}

// ---------- the vote ----------
{
  // The Google Form that counts the votes. It only takes the two names in data-game. New games? New form, and a new KEY so everybody can vote again.
  const URL = "https://docs.google.com/forms/d/e/1FAIpQLSf4KK1Ed6HWpxomedTyGhY0lFPlapJBnt0bapCE0EtyljFVHA/formResponse", FIELD = "entry.759976231", KEY = "jem-vote-1";
  const ballot = $("ballot"), picks = [...ballot.querySelectorAll(".pick")], say = $("votesay");
  const done = game => {
    const mine = picks.find(p => p.dataset.game === game); if (!mine) return;
    mine.classList.add("mine"); ballot.classList.add("done"); ballot.style.setProperty("--m", mine === picks[0] ? "62%" : "38%");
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
      $("stubcode").textContent = code; form.hidden = true; $("stub").hidden = false; $("stub").focus({ preventScroll: true }); $("stub").scrollIntoView({ block: "center" });
    } catch { $("ideasay").textContent = "That didn't send. Check your internet and try again."; }
    send.disabled = false;
  });
  $("again").onclick = () => { form.reset(); draw(); $("stub").hidden = true; form.hidden = false; form.title.focus({ preventScroll: true }); };
  draw();
}
}
