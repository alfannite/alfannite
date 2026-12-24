// Renders the GitHub contribution calendar as a 3D glass city with a jet flying through it.
//
//   node scripts/build-contributions.mjs [outDir]
//
// No dependencies, so the scheduled workflow can run it as is. Data comes from the GitHub GraphQL API
// when GITHUB_TOKEN is set, otherwise from the public contribution calendar on github.com.
// If every source fails, the last good data in outDir is used; if there is none, nothing is written.
// The token is only ever sent to api.github.com and never reaches the output.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const LOGIN = process.env.PROFILE_LOGIN || "alfannite";
const OUT = process.argv[2] || "dist";
// Outlines of Pixelify Sans and Hanken Grotesk (both OFL), so the SVG needs no web font.
const { pixel: PIXEL, sans: SANS } = JSON.parse(readFileSync(fileURLToPath(new URL("glyphs.json", import.meta.url)), "utf8"));

/* ---------- data ---------- */

async function retry(name, fn, tries = 3) {
  for (let i = 1; ; i++) {
    try { return await fn(); } catch (e) {
      console.warn(`${name}: attempt ${i} failed: ${e.message}`);
      if (i === tries) throw e;
      await new Promise((r) => setTimeout(r, 2000 * i));
    }
  }
}

async function fromApi(token) {
  const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount contributionLevel}}}}}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${token}`, "content-type": "application/json", "user-agent": "readme-contributions" },
    body: JSON.stringify({ query, variables: { login: LOGIN } }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(json.errors.map((e) => e.message).join("; "));
  const level = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
  return json.data.user.contributionsCollection.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays.map((d) => [d.date, d.contributionCount, level[d.contributionLevel]]));
}

async function fromCalendarPage() {
  const res = await fetch(`https://github.com/users/${LOGIN}/contributions`, { headers: { "user-agent": "readme-contributions" }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text(), counts = {};
  for (const m of html.matchAll(/<tool-tip[^>]*\bfor="([^"]+)"[^>]*>\s*(No|[\d,]+) contribution/g)) counts[m[1]] = m[2] === "No" ? 0 : +m[2].replace(/,/g, "");
  return [...html.matchAll(/data-date="([^"]+)"[^>]*?\bid="([^"]+)"[^>]*?data-level="(\d)"/g)].map(([, date, id, l]) => {
    if (!(id in counts)) throw new Error(`no count for ${date}`);
    return [date, counts[id], +l];
  });
}

function validate(days) {
  days.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const ok = days.length >= 357 && days.length <= 378 && days.every(([d, c, l]) => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isInteger(c) && c >= 0 && l >= 0 && l <= 4);
  if (!ok) throw new Error(`unexpected calendar (${days.length} days)`);
  return days;
}

async function load() {
  const token = process.env.GITHUB_TOKEN, cache = join(OUT, "contributions.json");
  const sources = [["GitHub calendar page", fromCalendarPage]];
  if (token) sources.unshift(["GitHub GraphQL API", () => fromApi(token)]);
  for (const [name, fn] of sources) {
    try {
      const days = await retry(name, async () => validate(await fn()));
      console.log(`source: ${name}`);
      return days;
    } catch { /* try the next source */ }
  }
  if (existsSync(cache)) {
    console.warn("source: cached data from the last successful run");
    return validate(JSON.parse(readFileSync(cache, "utf8")).days);
  }
  throw new Error("no contribution data available");
}

/* ---------- small helpers ---------- */

const n1 = (x) => { const s = x.toFixed(1); return s.endsWith(".0") ? s.slice(0, -2).replace("-0", "0").replace(/^0(?=\d)/, "") : s; };
const n = (x) => +x.toFixed(2);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const rgb = (c) => "#" + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");
const tint = (c, to, t) => rgb(hex(c).map((v, i) => mix(v, hex(to)[i], t)));
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const pretty = (d) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`;
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const textWidth = (s, size, font = SANS) => [...s].reduce((w, c) => w + font[c][0], 0) * (size / 1000);
function text(s, x, y, size, fill, anchor = 0, font = SANS) {
  let cx = 0;
  const d = [...s].map((c) => { const g = font[c], p = g[1] && `<path transform="translate(${cx})" d="${g[1]}"/>`; cx += g[0]; return p; }).join("");
  return `<g fill="${fill}" transform="translate(${n(x - textWidth(s, size, font) * anchor)} ${n(y)}) scale(${n(size) / 1000})">${d}</g>`;
}

/* ---------- scene ---------- */

const LEVEL = [null, "#43569c", "#6482e0", "#9db4ff", "#ffd28c"];
const BOX = 0.4; // half width of a tower, in cells
const LIP = 1.7; // slab in front of the last row, where the months are written
const LIGHT = unit([-0.45, 0.85, 0.35]);

function makeCamera({ yaw, pitch, dist, target }) {
  const a = (yaw * Math.PI) / 180, b = (pitch * Math.PI) / 180;
  const pos = add(target, [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)], dist);
  const f = unit(add(target, pos, -1)), r = unit(cross(f, [0, 1, 0])), u = cross(r, f);
  return { pos, raw: (p) => { const q = add(p, pos, -1), z = dot(q, f); return [dot(q, r) / z, -dot(q, u) / z, z]; } };
}

// Aircraft in its own space: x forward, y up, z right. Listed in paint order, seen from above.
const JET = [
  ["#8ea2dc", [[0.5, 0, -0.14], [-0.7, 0.04, -1.75], [-1.02, 0.04, -1.75], [-0.8, 0, -0.14]]],
  ["#8ea2dc", [[0.5, 0, 0.14], [-0.7, 0.04, 1.75], [-1.02, 0.04, 1.75], [-0.8, 0, 0.14]]],
  ["#ffd28c", [[-0.52, 0.04, -1.5], [-0.7, 0.05, -1.75], [-1.02, 0.05, -1.75], [-0.98, 0.04, -1.5]]],
  ["#ffd28c", [[-0.52, 0.04, 1.5], [-0.7, 0.05, 1.75], [-1.02, 0.05, 1.75], [-0.98, 0.04, 1.5]]],
  ["#7f93d0", [[-0.95, 0.1, -0.1], [-1.42, 0.13, -0.78], [-1.62, 0.13, -0.78], [-1.45, 0.1, -0.1]]],
  ["#7f93d0", [[-0.95, 0.1, 0.1], [-1.42, 0.13, 0.78], [-1.62, 0.13, 0.78], [-1.45, 0.1, 0.1]]],
  ["#dfe6ff", [[1.75, 0.02, 0], [0.3, 0.34, 0], [-1.5, 0.2, 0], [-1.35, 0, -0.24], [0.4, -0.02, -0.26]]],
  ["#dfe6ff", [[1.75, 0.02, 0], [0.3, 0.34, 0], [-1.5, 0.2, 0], [-1.35, 0, 0.24], [0.4, -0.02, 0.26]]],
  ["#2b3a78", [[1.0, 0.2, 0], [0.45, 0.33, -0.13], [-0.1, 0.37, 0], [0.45, 0.33, 0.13]]],
  ["#ffd28c", [[-0.8, 0.27, 0], [-1.4, 0.98, 0], [-1.68, 0.98, 0], [-1.5, 0.2, 0]]],
];

function pickTargets(towers, weeks, want) {
  const by = new Map(towers.map((t) => [`${t.w},${t.r}`, t]));
  const peak = towers.filter((t) => { // local peaks only, so the jet clips one tower and clears its neighbours
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const o = by.get(`${t.w + a},${t.r + b}`); if ((a || b) && o && (o.h > t.h || (o.h === t.h && (a < 0 || (!a && b < 0))))) return false; }
    return t.w > 1 && t.w < weeks - 2;
  }).sort((a, b) => b.h - a.h || b.w - a.w);
  const laps = [[], []];
  for (const t of peak) {
    const lap = laps.map((l, i) => ({ l, i })).filter(({ l, i }) => l.length < want[i] && l.every((o) => Math.abs(o.w - t.w) >= 9)).sort((a, b) => a.l.length / want[a.i] - b.l.length / want[b.i])[0];
    if (lap) lap.l.push(t);
  }
  return laps.map((l) => l.sort((a, b) => a.w - b.w));
}

function spline(P, step) {
  const out = [], m = P.length;
  for (let i = 0; i < m; i++) {
    const p = [-1, 0, 1, 2].map((k) => P[(i + k + m) % m]);
    const T = [0]; for (let k = 0; k < 3; k++) T.push(T[k] + Math.hypot(...add(p[k + 1], p[k], -1)) ** 0.5);
    const lerp = (a, b, ta, tb, t) => a.map((v, k) => (v * (tb - t) + b[k] * (t - ta)) / (tb - ta));
    const cnt = Math.ceil(Math.hypot(...add(p[2], p[1], -1)) / step);
    for (let k = 0; k < cnt; k++) {
      const t = mix(T[1], T[2], k / cnt);
      const a1 = lerp(p[0], p[1], T[0], T[1], t), a2 = lerp(p[1], p[2], T[1], T[2], t), a3 = lerp(p[2], p[3], T[2], T[3], t);
      const pt = lerp(lerp(a1, a2, T[0], T[2], t), lerp(a2, a3, T[1], T[3], t), T[1], T[2], t);
      pt.hit = k === 0 ? P[i].hit : undefined;
      out.push(pt);
    }
  }
  return out;
}

// Two different laps: out through the city, home behind it, out again on another line, home in front.
function fly(towers, W, laps, hMax, fps, speed, turn) {
  const top = hMax + 1.5, hits = (l) => l.map((t) => Object.assign([t.w + 0.5, t.h + 0.12, t.r + 0.5], { hit: t }));
  const way = [
    [1, top * 0.56, 1.8], ...hits(laps[0]),
    [W + 0.6 - turn, top * 0.8, 2], [W + 1.6 - turn, top, -1.5], [W - 1.5 - turn, top * 1.05, -4.5], [W * 0.68, top * 0.26, -3.2], [W * 0.4, top * 0.16, -3], [W * 0.1, top * 0.42, -4.5], [-1.6, top * 0.46, -1.2],
    [1.5, top * 0.52, 3.4], ...hits(laps[1]),
    [W + 0.6 - turn, top * 0.8, 4], [W + 0.8 - turn, top * 0.9, 7.5], [W - 3 - turn, top * 0.75, 9.6], [W * 0.66, top * 0.42, 9.6], [W * 0.34, top * 0.62, 10.6], [W * 0.08, top * 0.5, 8.6], [-1.6, top * 0.5, 5.4],
  ];
  const path = spline(way, 0.12), N = path.length, at = (i) => path[(i + N) % N];
  // Lift the route over anything it would otherwise fly through, then smooth the lift.
  const need = path.map((p) => {
    let y = 0;
    for (const t of towers) if (Math.abs(t.w + 0.5 - p[0]) < 1.9 && Math.abs(t.r + 0.5 - p[2]) < 1.7) y = Math.max(y, t.h + 0.55);
    return Math.max(0, y - p[1]);
  });
  const strike = path.flatMap((p, i) => (p.hit ? [i] : []));
  const guard = path.map((_, i) => strike.reduce((g, s) => { const d = Math.min(Math.abs(i - s), N - Math.abs(i - s)) * 0.12; return Math.min(g, clamp((d - 0.5) / 2.2, 0, 1)); }, 1));
  const R = 14, wide = need.map((_, i) => { let m = 0; for (let k = -R; k <= R; k++) m = Math.max(m, need[(i + k + N) % N]); return m; });
  path.forEach((p, i) => { let s = 0; for (let k = -R; k <= R; k++) s += wide[(i + k + N) % N]; p[1] += (s / (2 * R + 1)) * guard[i]; });

  // Trade height for speed like a real aircraft, and slow down for a beat at each impact.
  let t = 0; const time = [];
  path.forEach((p, i) => {
    time.push(t);
    let v = speed * Math.sqrt(clamp(1 + (top * 0.8 - p[1]) * 0.09, 0.45, 1.8));
    for (const s of strike) { const d = (i - s) * 0.12; v *= 1 - 0.42 * Math.exp(-((d / 1.3) ** 2)); }
    t += Math.hypot(...add(at(i + 1), p, -1)) / v;
  });
  const T = t, count = Math.round(T * fps), frames = [];
  const events = strike.map((i) => ({ t: time[i], tower: path[i].hit }));
  let j = 0;
  for (let k = 0; k <= count; k++) {
    const now = (k / count) * T;
    while (j < N - 1 && time[j + 1] <= now) j++;
    const u = clamp((now - time[j]) / ((time[j + 1] ?? T) - time[j]), 0, 1);
    const pos = at(j).map((v, q) => mix(v, at(j + 1)[q], u));
    const f = unit(add(at(j + 7), at(j - 7), -1)), g0 = unit(add(at(j), at(j - 14), -1)), g1 = unit(add(at(j + 14), at(j), -1));
    const turn = g0[0] * g1[2] - g0[2] * g1[0]; // sine of the heading change
    let roll = clamp(turn * 3.4, -0.95, 0.95);
    for (const e of events) { const d = (now - e.t + T) % T; if (d < 1.6) { roll += 0.55 * Math.exp(-3 * d) * Math.sin(13 * d); pos[1] += 0.5 * Math.sin(Math.PI * Math.min(d / 1.3, 1)) ** 2; } }
    frames.push({ t: now, pos, f, roll });
  }
  // The bank jumps between path samples; average it over a quarter second.
  const w = Math.round(fps / 8), rolls = frames.map((q) => q.roll);
  frames.forEach((q, i) => { let s = 0; for (let k = -w; k <= w; k++) s += rolls[(i + k + count) % count]; q.roll = s / (2 * w + 1); });
  Object.assign(frames[count], { ...frames[0], t: T });
  return { T, frames, events, count };
}

function render(days, o) {
  const { w: VW, h: VH, r, k } = o;
  // Weeks run left to right and Sunday to Saturday back to front, as on the GitHub graph.
  const first = new Date(days[0][0] + "T00:00Z").getUTCDay();
  let cells = days.map(([date, count, level], i) => ({ date, count, level, w: Math.floor((i + first) / 7), r: (i + first) % 7 }));
  const all = cells.at(-1).w + 1, skip = o.weeks ? Math.max(0, all - o.weeks) : 0;
  cells = cells.filter((c) => c.w >= skip).map((c) => ({ ...c, w: c.w - skip }));
  const W = all - skip, max = Math.max(1, ...cells.map((c) => c.count));
  cells.forEach((c) => { c.h = c.count ? Math.max(0.16, (c.count / max) * o.tall) : 0; }); // height is linear in the day's count
  const towers = cells.filter((c) => c.count), total = cells.reduce((s, c) => s + c.count, 0);

  const cam = makeCamera(o.cam(W));
  const slab = [-0.7, W + 0.7, -0.7, 7 + LIP], corner = (y) => [[slab[0], y, slab[2]], [slab[1], y, slab[2]], [slab[1], y, slab[3]], [slab[0], y, slab[3]]];
  const laps = pickTargets(towers, W, o.hits), flight = fly(towers, W, laps, o.tall, 30, o.speed, o.turn);

  // Fit slab and towers into the stage. The flight is planned to stay close enough to remain on the card.
  const [sx, sy, sw, sh] = o.stage;
  const pts = [...corner(0), ...corner(-0.8), ...towers.map((t) => [t.w + 0.5, t.h, t.r + 0.5])].map(cam.raw), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const S = Math.min(sw / (x1 - x0), sh / (y1 - y0));
  const P = (p) => { const q = cam.raw(p); return [sx + sw / 2 + (q[0] - (x0 + x1) / 2) * S, sy + sh / 2 + (q[1] - (y0 + y1) / 2) * S]; };
  const pt = (p) => P(p).map(n1).join(" ");
  const poly = (ps) => "M" + ps.map(pt).join("L") + "Z";
  const pxAt = (p) => S / cam.raw(p)[2]; // pixels per cell at a point

  /* city */
  const [cx, , cz] = cam.pos, faces = (c, h = c.h, y = 0) => {
    const a = c.w + 0.5 - BOX, b = c.w + 0.5 + BOX, d = c.r + 0.5 - BOX, e = c.r + 0.5 + BOX, right = cx > b;
    const X = right ? b : a;
    return { front: [[a, h, e], [b, h, e], [b, y, e], [a, y, e]], side: cx > b || cx < a ? [[X, h, e], [X, h, d], [X, y, d], [X, y, e]] : null, top: [[a, h, d], [b, h, d], [b, h, e], [a, h, e]] };
  };
  const box = (c) => { const f = faces(c); return `${f.side ? `<path d="${poly(f.side)}" fill="url(#s${c.level})"/>` : ""}<path d="${poly(f.front)}" fill="url(#f${c.level})"/><path d="${poly(f.top)}" fill="url(#t${c.level})" stroke="#fff" stroke-opacity=".5" stroke-width="${n(0.7 * k)}"/>`; };
  const tiles = cells.filter((c) => !c.count).map((c) => poly(faces(c, 0).top)).join("");
  const pads = towers.map((c) => poly(faces(c, 0).top)).join("");
  const mirror = towers.map((c) => `<path d="${poly(faces(c, 0, -Math.min(c.h, 3.2) * 0.75).front)}" fill="url(#m${c.level})"/>`).join("");
  const cast = towers.map((c) => {
    const a = c.w + 0.5 - BOX, b = a + 2 * BOX, d = c.r + 0.5 - BOX, e = d + 2 * BOX, u = c.h * 0.34, v = c.h * 0.16;
    return poly([[a, 0, d], [b, 0, d], [b + u, 0, d + v], [b + u, 0, e + v], [a + u, 0, e + v], [a, 0, e]]);
  }).join("");

  /* months along the front lip, written in perspective */
  const months = [];
  cells.forEach((c) => { if (c.date.endsWith("-01") || (c === cells[0] && +c.date.slice(8) < 15)) months.push([c.w, MONTHS[+c.date.slice(5, 7) - 1]]); });
  const lettering = months.filter(([w], i) => w < W - 1.5 && !(months[i + 1]?.[0] - w < 3)).map(([w, m]) => {
    const p0 = [w + 0.1, 0, 7 + LIP - 0.42], O = P(p0), A = P(add(p0, [1, 0, 0])), B = P(add(p0, [0, 0, 1])), q = o.month;
    const M = [(A[0] - O[0]) * q, (A[1] - O[1]) * q, (B[0] - O[0]) * q, (B[1] - O[1]) * q, ...O].map((v, i) => +(i < 4 ? v / 1000 : v).toFixed(i < 4 ? 5 : 1));
    let x = 0; const g = [...m].map((ch) => { const s = `<path transform="translate(${x})" d="${SANS[ch][1]}"/>`; x += SANS[ch][0]; return s; }).join("");
    return `<g transform="matrix(${M.join(" ")})">${g}</g>`;
  }).join("");

  /* jet: every vertex is projected from 3D for each frame, then keyframes are thinned to within half a pixel */
  const basis = (q) => { const side = unit(cross(q.f, [0, 1, 0])), up = cross(side, q.f), c = Math.cos(q.roll), s = Math.sin(q.roll); return { x: q.f, z: add(side.map((v) => v * c), up, -s), y: add(up.map((v) => v * c), side, s) }; };
  const F = flight.count, frameAt = (i) => flight.frames[((i % F) + F) % F];
  const TRAIL = 12, GAP = 4; // samples and frames between them
  const poses = flight.frames.map((q, i) => {
    const b = basis(q), world = (v) => add(add(add(q.pos, b.x, v[0] * o.jet), b.y, v[1] * o.jet), b.z, v[2] * o.jet);
    const parts = JET.map(([, vs]) => vs.map((v) => P(world(v))));
    const shade = JET.map(([c, vs]) => { const a = vs.map(world); let nn = unit(cross(add(a[1], a[0], -1), add(a[2], a[0], -1))); if (nn[1] < 0) nn = nn.map((v) => -v); const l = clamp(0.5 + 0.62 * dot(nn, LIGHT), 0.38, 1.08); return rgb(hex(c).map((v) => v * l)); });
    const tail = Array.from({ length: TRAIL + 2 }, (_, s) => { const e = frameAt(i - s * GAP), eb = basis(e); return P(add(add(e.pos, eb.x, -1.45 * o.jet), eb.y, 0.1 * o.jet)); });
    const size = pxAt(q.pos) * o.jet;
    // Four strokes of falling width, curved through the midpoints between samples.
    const half = (a, z) => [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2];
    const trail = [0, 1, 2, 3].map((g) => { const c = tail.slice(g * 3, g * 3 + 5), out = [g ? half(c[0], c[1]) : c[0]]; for (let q = 1; q < 4; q++) out.push(c[q], half(c[q], c[q + 1])); return out; });
    const ground = (v) => { const a = world(v); return P([a[0] + a[1] * 0.34, 0, a[2] + a[1] * 0.16]); };
    const shadow = [[1.7, 0, 0], [0.3, 0, -0.2], [-0.9, 0, -1.7], [-0.9, 0, -0.2], [-1.6, 0, -0.6], [-1.6, 0, 0.6], [-0.9, 0, 0.2], [-0.9, 0, 1.7], [0.3, 0, 0.2]].map(ground);
    const row = q.pos[2] < -0.6 ? -1 : q.pos[2] > 7.4 ? 7 : clamp(Math.floor(q.pos[2] + 1.1 * o.jet), 0, 6);
    return { t: q.t, polys: [...parts, ...trail, shadow], shade, tail: tail[0], size, row };
  });
  const J = JET.length;
  const kt = (list) => list.map((v) => +clamp(v / flight.T, 0, 1).toFixed(4)).join(";");
  const thin = (get, tol) => {
    const flat = poses.map((q) => get(q).flat(3)), keep = [0];
    while (keep.at(-1) < F) {
      const a = keep.at(-1); let best = a + 1;
      for (let b = a + 2; b <= Math.min(F, a + 30); b++) {
        let ok = true;
        for (let m = a + 1; m < b && ok; m++) { const u = (m - a) / (b - a); for (let c = 0; c < flat[m].length; c++) if (Math.abs(mix(flat[a][c], flat[b][c], u) - flat[m][c]) > tol) { ok = false; break; } }
        if (!ok) break; best = b;
      }
      keep.push(best);
    }
    return { keep, keys: kt(keep.map((i) => poses[i].t)) };
  };
  const T = flight.T, dur = `dur="${n(T)}s" repeatCount="indefinite"`;
  // Only the aircraft needs tight keyframes; its trail and shadow can be looser.
  const body = thin((q) => [q.polys.slice(0, J), q.tail], o.tolerance), wake = thin((q) => q.polys.slice(J, J + 4), o.tolerance * 1.7), under = thin((q) => q.polys[J + 4], o.tolerance * 2.6);
  const track = (attr, get, set = body) => `<animate attributeName="${attr}" ${dur} keyTimes="${set.keys}" values="${set.keep.map((i) => get(poses[i])).join(";")}"/>`;
  const curve = (ps) => `M${ps[0].map(n1).join(" ")}Q${ps.slice(1).map((q) => q.map(n1).join(" ")).join(" ")}`;
  const pstr = (ps) => ps.map((p) => p.map(n1).join(",")).join(" ");
  // Fixed frames for the still version: the jet on its way to the first impact.
  const hero = poses[Math.round((((flight.events[0]?.t ?? 2) - 0.55 + T) % T) / T * F)];
  const moving = (idx, attrs, set, fill) => `<polygon points="${pstr((o.still ? hero : poses[0]).polys[idx])}" ${attrs}>${o.still ? "" : track("points", (q) => pstr(q.polys[idx]), set) + (fill ?? "")}</polygon>`;
  const coarse = body.keep.filter((_, i) => i % 3 === 0 || i === body.keep.length - 1), ck = kt(coarse.map((i) => poses[i].t));
  const still = o.still ? hero : poses[0];
  const jet = `<g id="jet">${[0.14, 0.28, 0.5, 0.9].map((op, g) => `<path d="${curve(still.polys[J + 3 - g])}" fill="none" stroke="#ffcf8a" stroke-width="${n(still.size * [0.05, 0.1, 0.17, 0.24][g])}" opacity="${op}">${o.still ? "" : track("d", (q) => curve(q.polys[J + 3 - g]), wake)}</path>`).join("")}
<circle r="${n(still.size * 0.9)}" cx="${n1(still.tail[0])}" cy="${n1(still.tail[1])}" fill="url(#warm)">${o.still ? "" : track("cx", (q) => n1(q.tail[0])) + track("cy", (q) => n1(q.tail[1]))}</circle>
${JET.map((_, i) => moving(i, `fill="${still.shade[i]}" stroke="#0a0d18" stroke-opacity=".35" stroke-width="${n(0.5 * k)}" stroke-linejoin="round"`, body, `<animate attributeName="fill" ${dur} keyTimes="${ck}" values="${coarse.map((q) => poses[q].shade[i]).join(";")}"/>`)).join("\n")}</g>`;
  const shadowPoly = moving(J + 4, `fill="#02030a" opacity=".5"`, under);
  // The jet is painted between rows, so towers in front of it really hide it.
  const rows = [...new Set(poses.map((q) => q.row))];
  const layer = (row) => {
    if (o.still) return hero.row === row ? `<use href="#jet"/>` : "";
    if (!rows.includes(row)) return "";
    const ks = [0], vs = [poses[0].row === row];
    poses.forEach((q) => { if ((q.row === row) !== vs.at(-1)) { ks.push(q.t); vs.push(q.row === row); } });
    return `<use href="#jet" visibility="${vs[0] ? "visible" : "hidden"}"><animate attributeName="visibility" calcMode="discrete" ${dur} keyTimes="${kt(ks)}" values="${vs.map((v) => (v ? "visible" : "hidden")).join(";")}"/></use>`;
  };

  /* impacts */
  const R = rng(7), pulse = (attr, t0, list, tag = "animate", extra = "") => { // list of [seconds after impact, value], resting before and after
    const rest = list.at(-1)[1], pre = [[0, rest], [Math.max(0.001, t0 - 0.001), rest]];
    const ks = [...pre, ...list.map(([d, v]) => [Math.min(T - 0.001, t0 + d), v]), [T, rest]];
    return `<${tag} attributeName="${attr}" ${extra} ${dur} keyTimes="${kt(ks.map((q) => q[0]))}" values="${ks.map((q) => q[1]).join(";")}"/>`;
  };
  const fx = new Map(), over = [];
  if (!o.still) for (const { t, tower: c } of flight.events) {
    const tip = [c.w + 0.5, c.h, c.r + 0.5], [px, py] = P(tip), u = pxAt(tip);
    const flatY = Math.abs(P(add(tip, [0, 0, 1]))[1] - P(add(tip, [0, 0, -1]))[1]) / 2 / u; // how flat a ground circle looks from here
    const ring = (size, delay, op) => `<g transform="translate(${n1(px)} ${n1(py)}) scale(1 ${n(flatY + 0.12)})"><circle r="0" fill="none" stroke="#ffe2ae" stroke-width="${n(2.4 * k)}" opacity="0">${pulse("r", t, [[delay, 0], [delay + 0.2, n(u * size * 0.55)], [delay + 0.75, n(u * size)], [delay + 0.76, 0]])}${pulse("opacity", t, [[delay, op], [delay + 0.2, op * 0.7], [delay + 0.75, 0]])}</circle></g>`;
    const bits = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 + R() * 0.5, v = 2.2 + R() * 2.6, up = 5 + R() * 4.5, s = n(u * (0.16 + R() * 0.14)), life = 0.95 + R() * 0.25;
      const pos = Array.from({ length: 8 }, (_, q) => { const d = (q / 7) * life, p = P(add(tip, [Math.cos(a) * v * d + 1.6 * d, up * d - 9.5 * d * d, Math.sin(a) * v * d])); return [d, p.map(n1).join(" ")]; });
      return `<rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" fill="${["#ffd28c", "#fff3da", LEVEL[c.level], "#9db4ff"][i % 4]}" opacity="0">${pulse("transform", t, pos, "animateTransform", 'type="translate"')}${pulse("opacity", t, [[0, 1], [life * 0.6, 1], [life, 0]])}</rect>`;
    }).join("");
    const flash = `<circle cx="${n1(px)}" cy="${n1(py)}" r="${n(u * 3.4)}" fill="url(#flash)" opacity="0">${pulse("opacity", t, [[0, 1], [0.1, 0.8], [0.45, 0]])}</circle>`;
    const f = faces(c), glow = `<path d="${poly(f.front)}${f.side ? poly(f.side) : ""}${poly(f.top)}" fill="#fff" opacity="0">${pulse("opacity", t, [[0, 0.75], [0.12, 0.5], [0.3, 0.12], [0.42, 0.3], [0.9, 0]])}</path>`;
    const [bx, by] = P([c.w + 0.5, 0, c.r + 0.5]);
    // Squash and spring back. The tower always ends at its true height.
    const spring = pulse("transform", t, [[0, "1 1"], [0.09, "1.16 .8"], [0.24, ".94 1.1"], [0.4, "1.05 .95"], [0.58, ".985 1.025"], [0.8, "1 1"]], "animateTransform", 'type="scale"');
    fx.set(c, { body: `<g transform="translate(${n1(bx)} ${n1(by)})"><g>${spring}<g transform="translate(${n1(-bx)} ${n1(-by)})">${box(c)}${glow}</g></g></g>`, after: flash + ring(4.2, 0, 0.95) + ring(6.2, 0.12, 0.5) + bits });
    const label = `${c.count} on ${pretty(c.date)}`, fs = o.tag, lw = textWidth(label, fs) + fs * 1.3, lh = fs * 1.75;
    const lx = clamp(px, lw / 2 + 12 * k, VW - lw / 2 - 12 * k), ly = Math.max(py - u * 2.6 - lh, o.stage[1] - lh * 0.2);
    over.push(`<g opacity="0">${pulse("opacity", t, [[0.12, 0], [0.35, 1], [1.9, 1], [2.4, 0]])}<g>${pulse("transform", t, [[0.12, `0 ${n(10 * k)}`], [0.45, "0 0"], [2.4, `0 ${n(-4 * k)}`], [2.41, "0 0"]], "animateTransform", 'type="translate"')}<rect x="${n(lx - lw / 2)}" y="${n(ly)}" width="${n(lw)}" height="${n(lh)}" rx="${n(fs * 0.5)}" fill="#141a2e" fill-opacity=".86" stroke="#ffd28c" stroke-opacity=".6"/>${text(label, lx, ly + lh * 0.68, fs, "#ffe9c4", 0.5)}</g></g>`);
  }

  const order = (a, b) => Math.abs(b.w + 0.5 - cx) - Math.abs(a.w + 0.5 - cx);
  const city = [layer(-1)];
  for (let row = 0; row < 7; row++) {
    const line = towers.filter((c) => c.r === row).sort(order);
    city.push(line.map((c) => fx.get(c)?.body ?? box(c)).join(""), line.map((c) => fx.get(c)?.after ?? "").join(""), layer(row));
  }
  city.push(layer(7));

  /* sky, frame and taskbar */
  const Q = rng(31), groups = [[], [], [], []];
  for (let i = 0; i < o.stars; i++) groups[i % 4].push(`<circle cx="${n1(Q() * VW)}" cy="${n1(Q() * VH * 0.8)}" r="${n((Q() > 0.93 ? 1.6 : 0.5 + Q() * 0.6) * Math.max(k, 0.8))}" fill="${Q() > 0.8 ? "#ffe6bd" : "#dfe6ff"}" opacity="${n(0.25 + Q() * 0.55)}"/>`);
  const [bw, bh] = [VW - o.pad * 2, o.bar], by = VH - o.pad * 0.75 - bh, mid = by + bh / 2, fs = o.font;
  const head = ["RRRRRRR.", "RRKRRRRR", "RRRRRRRR", "RRRR....", "RRRRRR..", "RRR....."], pu = (bh * 0.5) / 6;
  const icon = head.map((row, j) => [...row].map((c, i) => (c === "." ? "" : `<rect x="${n(o.pad + bh * 0.36 + i * pu)}" y="${n(mid - pu * 3 + j * pu)}" width="${n(pu * 1.04)}" height="${n(pu * 1.04)}" fill="${c === "K" ? "#0c0e18" : "#7ed08a"}"/>`)).join("")).join("");
  const last = days.at(-1)[0], date = `${pretty(last)} ${last.slice(0, 4)}`, dw = textWidth(date, fs), rx = VW - o.pad - bh * 0.45;
  const osx = o.pad + bh * 0.36 + pu * 8 + fs * 0.55;
  const sq = fs * 0.72, legendW = textWidth("Less", fs) + textWidth("More", fs) + sq * 4 + fs * 0.35 * 5, lx = rx - dw - fs * 1.6 - legendW;
  let gx = lx + textWidth("Less", fs) + fs * 0.35;
  const legend = o.legend ? text("Less", lx, mid + fs * 0.32, fs, "#8b97bd") + [1, 2, 3, 4].map((l) => { const s = `<rect x="${n(gx)}" y="${n(mid - sq / 2)}" width="${n(sq)}" height="${n(sq)}" rx="${n(sq * 0.2)}" fill="${LEVEL[l]}"/>`; gx += sq + fs * 0.35; return s; }).join("") + text("More", gx, mid + fs * 0.32, fs, "#8b97bd") + `<path d="M${n(rx - dw - fs * 0.8)} ${n(by + bh * 0.25)}v${n(bh * 0.5)}" stroke="#fff" stroke-opacity=".18"/>` : "";
  const bar = `<rect x="${o.pad}" y="${n(by)}" width="${bw}" height="${bh}" rx="${n(bh * 0.32)}" fill="#0d1120" fill-opacity=".7"/><rect x="${o.pad}" y="${n(by)}" width="${bw}" height="${bh}" rx="${n(bh * 0.32)}" fill="url(#glass)" stroke="url(#edge)" stroke-width="1.2"/>${icon}${text("DUDE OS", osx, mid + fs * 0.36, fs * 1.1, "#fbfcff", 0, PIXEL)}${legend}${text(date, rx, mid + fs * 0.32, fs, "#c6cfea", 1)}`;
  const sub = `${total.toLocaleString("en-US")} in the last ${o.weeks ? `${W} weeks` : "year"}`;
  const title = text("Contributions", o.pad + 4 * k, o.titleY, o.title, "#fbfcff", 0, PIXEL) + (o.weeks ? text(sub, o.pad + 4 * k, o.titleY + o.sub * 1.5, o.sub, "#c6cfea") : text(sub, VW - o.pad - 4 * k, o.titleY, o.sub, "#c6cfea", 1));

  const top = corner(0), low = corner(-0.8), rim = poly([top[3], top[2], low[2], low[3]]), end = cx > slab[1] ? poly([top[2], top[1], low[1], low[2]]) : "";
  const mids = P([W / 2, -0.8, 5]), half = (P(top[2])[0] - P(top[3])[0]) / 2;
  const grad = (id, stops, dir = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${dir}>${stops.map(([a, c, op = 1]) => `<stop offset="${a}" stop-color="${c}" stop-opacity="${op}"/>`).join("")}</linearGradient>`;
  const radial = (id, stops) => `<radialGradient id="${id}">${stops.map(([a, c, op]) => `<stop offset="${a}" stop-color="${c}" stop-opacity="${op}"/>`).join("")}</radialGradient>`;
  const defs = [1, 2, 3, 4].map((l) => {
    const c = LEVEL[l];
    return grad(`f${l}`, [[0, tint(c, "#ffffff", 0.12), 0.97], [0.5, tint(c, "#0a0e20", 0.22), 0.93], [1, tint(c, "#0a0e20", 0.58), 0.88]]) + grad(`s${l}`, [[0, tint(c, "#0a0e20", 0.32), 0.97], [1, tint(c, "#070a18", 0.76), 0.92]]) + grad(`t${l}`, [[0, tint(c, "#ffffff", 0.62)], [1, tint(c, "#ffffff", 0.26)]], 'x1="0" y1="0" x2="1" y2="1"') + grad(`m${l}`, [[0, c, 0.34], [1, c, 0]]);
  }).join("") + grad("base", [[0, "#10131f"], [1, "#07080e"]]) + grad("glass", [[0, "#fff", 0.17], [0.5, "#fff", 0.06], [1, "#fff", 0.09]], 'x1="0" y1="0" x2=".5" y2="1"') + grad("edge", [[0, "#fff", 0.6], [0.35, "#fff", 0.12], [0.7, "#fff", 0.08], [1, "#fff", 0.34]], 'x1="0" y1="0" x2="1" y2="1"') +
    grad("slab", [[0, "#2a3768", 0.5], [1, "#6d86dc", 0.3]], 'x1="0" y1="0" x2="1" y2="1"') + grad("rim", [[0, "#b9c8ff", 0.62], [0.2, "#6d86dc", 0.36], [1, "#26346c", 0.35]]) +
    radial("top", [[0, "#4a5a94", 0.6], [1, "#303a5c", 0]]) + radial("under", [[0, "#6f8cf0", 0.42], [1, "#3d55b0", 0]]) + radial("warm", [[0, "#fff0d2", 0.95], [0.3, "#ffc877", 0.5], [1, "#ffb45a", 0]]) + radial("flash", [[0, "#fff", 1], [0.25, "#ffe9c4", 0.75], [1, "#ffb45a", 0]]) +
    `<clipPath id="card"><rect width="${VW}" height="${VH}" rx="${r}"/></clipPath><clipPath id="floor"><path d="${poly(top)}"/></clipPath>${jet}`;
  const style = `.t{animation:tw 5s ease-in-out infinite}.t1{animation-delay:-1.1s;animation-duration:4s}.t2{animation-delay:-2.3s;animation-duration:6.5s}.t3{animation-delay:-3.2s;animation-duration:7.5s}@keyframes tw{0%,100%{opacity:1}50%{opacity:.25}}@media (prefers-reduced-motion:reduce){.t{animation:none}}`;
  const best = towers.reduce((a, c) => (c.count > (a?.count ?? 0) ? c : a), null);
  const label = `3D view of ${LOGIN}'s GitHub contributions: ${sub}${best ? `, most on ${pretty(best.date)} with ${best.count}` : ""}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VW} ${VH}" width="${VW}" height="${VH}" role="img" aria-label="${label}">
<title>${label}</title><defs><style>${o.still ? "" : style}</style>${defs}</defs><g clip-path="url(#card)">
<rect width="${VW}" height="${VH}" fill="url(#base)"/><ellipse cx="${VW / 2}" cy="${-VH * 0.1}" rx="${VW * 0.75}" ry="${VH * 0.8}" fill="url(#top)"/>
${groups.map((g, i) => `<g class="t t${i}">${g.join("")}</g>`).join("")}
<ellipse cx="${n1(mids[0])}" cy="${n1(mids[1] + 26 * k)}" rx="${n1(half * 1.15)}" ry="${n1(VH * 0.22)}" fill="url(#under)"/>
<path d="${end}" fill="#1c2750" fill-opacity=".85"/><path d="${rim}" fill="url(#rim)"/><path d="${poly(top)}" fill="#0b1022" fill-opacity=".82"/><path d="${poly(top)}" fill="url(#slab)" stroke="#c9d6ff" stroke-opacity=".5" stroke-width="${n(1.1 * k)}"/>
<path d="${tiles}" fill="#c9d6ff" fill-opacity=".07" stroke="#c9d6ff" stroke-opacity=".2" stroke-width="${n(0.6 * k)}"/><path d="${pads}" fill="#05070f" fill-opacity=".5"/>
<g clip-path="url(#floor)">${mirror}<path d="${cast}" fill="#02030a" opacity=".42"/>${shadowPoly}</g><g fill="#aebbe6">${lettering}</g>
${city.join("\n")}
${title}${bar}${over.join("")}</g><rect x=".75" y=".75" width="${VW - 1.5}" height="${VH - 1.5}" rx="${r - 0.75}" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="1.5"/></svg>\n`;
  return { svg, info: `${(svg.length / 1024).toFixed(0)} KB, lap ${T.toFixed(1)}s, ${body.keep.length}/${wake.keep.length} keyframes, impacts ${flight.events.map((e) => `${e.tower.count}@${e.t.toFixed(1)}s`).join(" ")}` };
}

const DESKTOP = { w: 1200, h: 600, r: 24, k: 1, stage: [70, 150, 1060, 360], tall: 8.5, cam: (W) => ({ yaw: 19, pitch: 27, dist: 72, target: [W / 2, 0, 3.5] }), jet: 1.3, speed: 8.6, turn: 2.2, hits: [3, 2], tolerance: 0.85, month: 1.3, stars: 170, pad: 40, title: 38, titleY: 62, sub: 24, tag: 21, bar: 44, font: 19, legend: true };
const MOBILE = { w: 400, h: 380, r: 18, k: 0.6, weeks: 24, stage: [16, 84, 368, 232], tall: 6.5, cam: (W) => ({ yaw: 30, pitch: 30, dist: 44, target: [W / 2, 0, 3.5] }), jet: 1.05, speed: 5.6, turn: 3.2, hits: [2, 2], tolerance: 0.5, month: 1.3, stars: 80, pad: 16, title: 24, titleY: 36, sub: 14, tag: 13, bar: 30, font: 13, legend: false };

const days = await load();
const files = { "contributions.svg": render(days, DESKTOP), "contributions-mobile.svg": render(days, MOBILE), "contributions-still.svg": render(days, { ...DESKTOP, still: true }) };
mkdirSync(OUT, { recursive: true });
for (const [f, { svg, info }] of Object.entries(files)) { writeFileSync(join(OUT, f), svg); console.log(`${f}: ${info}`); }
writeFileSync(join(OUT, "contributions.json"), JSON.stringify({ login: LOGIN, days }) + "\n");
