// Builds the glass/night-sky SVGs used by the README.
//   cd scripts && npm install && npm run build
// To change the stack, edit STACKS below and rebuild.
// Look inspired by "GitHub Sky" by @senommu: https://21st.dev/@senommu/components/git-hub-sky
//
// Everything animates with CSS transforms and opacity only. There are no SVG blur filters:
// soft light is drawn with gradients, because a filter would be recomputed on every frame.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import opentype from "opentype.js";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const font = (p) => {
  const b = readFileSync(here(`node_modules/@fontsource/${p}`));
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const PIXEL = font("pixelify-sans/files/pixelify-sans-latin-600-normal.woff");
const SANS = font("hanken-grotesk/files/hanken-grotesk-latin-500-normal.woff");

const ROLES = ["Developer", "SysAdmin", "NetEngineer"];

// Each panel shows half its logos at a time: one card per two logos.
// Keep the number of logos even, or two cards can show the same logo at once.
const STACKS = [
  {
    title: "Development",
    items: [
      ["github", "GitHub", "#f2f4fa"],
      ["amazonwebservices", "AWS", "#ff9900"],
      ["cloudflare", "Cloudflare", "#f6821f"],
      ["go", "Go", "#22c3ea"],
      ["nodedotjs", "Node.js", "#6cc04a"],
      ["javascript", "JavaScript", "#f7df1e"],
      ["typescript", "TypeScript", "#4b95e0"],
      ["postgresql", "PostgreSQL", "#7f9bf0"],
      ["redis", "Redis", "#ff5a4d"],
      ["githubactions", "GitHub Actions", "#4ea3ff"],
    ],
  },
  {
    title: "SysAdmin & Network",
    items: [
      ["cisco", "Cisco", "#2fb8ea"],
      ["mikrotik", "MikroTik", "#f2f4fa"],
      ["linux", "Linux", "#fcc624"],
      ["docker", "Docker", "#3ea2f5"],
      ["kubernetes", "Kubernetes", "#6c98f5"],
      ["nginx", "NGINX", "#1fb85a"],
      ["wireguard", "WireGuard", "#ea5a5e"],
      ["opnsense", "OPNsense", "#e44a20"],
      ["proxmox", "Proxmox", "#f58220"],
      ["ansible", "Ansible", "#ff4b4b"],
      ["prometheus", "Prometheus", "#f0683c"],
      ["grafana", "Grafana", "#ff8b2b"],
    ],
  },
];
const LOGO_SECONDS = 3.4; // time each logo stays in a card, fades included

/* ---------- helpers ---------- */

const n = (x) => +x.toFixed(2);
const esc = (s) => s.replace(/&/g, "&amp;");
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const width = (f, s, size) => f.getAdvanceWidth(s, size);
const text = (f, s, x, y, size, fill) => `<path d="${f.getPath(s, x, y, size).toPathData(1)}" fill="${fill}"/>`;
const inside = ([x, y, w, h], px, py, m = 0) => px > x - m && px < x + w + m && py > y - m && py < y + h + m;

const STYLE = `
.t{animation:tw 5s ease-in-out infinite}.t1{animation-delay:-1.1s;animation-duration:4s}.t2{animation-delay:-2.3s;animation-duration:6.5s}.t3{animation-delay:-3.2s;animation-duration:7.5s}.t4{animation-delay:-.6s;animation-duration:3.4s}
@keyframes tw{0%,100%{opacity:1}50%{opacity:.25}}`;

const DEFS = `
<linearGradient id="base" x1=".1" y1="0" x2=".3" y2="1"><stop stop-color="#10131f"/><stop offset="1" stop-color="#07080e"/></linearGradient>
<radialGradient id="top" cx=".5" cy="-.1" r=".9"><stop stop-color="#4a5a94" stop-opacity=".62"/><stop offset=".75" stop-color="#303a5c" stop-opacity="0"/></radialGradient>
<radialGradient id="bot" cx=".5" cy="1.05" r=".75"><stop stop-color="#2c3d74" stop-opacity=".6"/><stop offset="1" stop-color="#1e2846" stop-opacity="0"/></radialGradient>
<linearGradient id="glass" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="#fff" stop-opacity=".17"/><stop offset=".5" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity=".09"/></linearGradient>
<linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".6"/><stop offset=".35" stop-color="#fff" stop-opacity=".12"/><stop offset=".7" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".34"/></linearGradient>`;

function stars(w, h, count, seed, k, avoid = []) {
  const R = rng(seed), g = [[], [], [], [], []];
  for (let i = 0; i < count; i++) {
    const rad = (R() > 0.93 ? 1.7 : 0.6 + R() * 0.6) * k, c = R() > 0.8 ? "#ffe6bd" : "#dfe6ff";
    const x = R() * w, y = R() * h, o = 0.3 + R() * 0.6;
    if (avoid.some((r) => inside(r, x, y, 2))) continue; // frosted glass hides the stars behind it
    g[i % 5].push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(rad)}" fill="${c}" opacity="${n(o)}"/>`);
  }
  return g.map((a, i) => `<g class="t t${i}">${a.join("")}</g>`).join("");
}

const base = (w, h) => ["base", "top", "bot"].map((id) => `<rect width="${w}" height="${h}" fill="url(#${id})"/>`).join("");
const rrect = ([x, y, w, h], r, attrs = "") => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}" ${attrs}/>`;
// Soft drop shadow from stacked translucent outlines instead of a blur filter.
const shadow = ([x, y, w, h], r, k) =>
  [14, 10, 6, 3, 0].map((d) => rrect([x - d * k, y - d * k + 9 * k, w + 2 * d * k, h + 2 * d * k], r + d * k, `fill="#000" opacity=".1"`)).join("");
const border = (w, h, r) => rrect([0.75, 0.75, w - 1.5, h - 1.5], r - 0.75, `fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="1.5"`);

const svg = (w, h, title, style, defs, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title><defs><style>${STYLE}${style}
</style>${DEFS}${defs}</defs>${body}</svg>\n`;

/* ---------- header ---------- */

// A T-rex constellation, wired like a network topology.
const P = {
  snout: [0, 56], brow: [34, 14], crown: [104, 0], nape: [148, 50], back: [198, 112], hip: [264, 128], tail: [326, 106], tip: [388, 48],
  rump: [284, 184], kneeA: [244, 214], footA: [272, 264], toeA: [228, 268], belly: [178, 206], kneeB: [148, 234], footB: [174, 276], toeB: [130, 280],
  chest: [116, 160], arm: [80, 172], hand: [66, 148], throat: [116, 104], jaw: [22, 102], mouth: [76, 74],
};
const LINES = [
  "snout brow crown nape back hip tail tip rump kneeA footA toeA", "rump belly chest throat jaw mouth snout",
  "belly kneeB footB toeB", "chest arm hand",
];
function constellation(x, y, s, k) {
  const pt = ([a, b]) => `${n(x + a * s)} ${n(y + b * s)}`;
  const d = LINES.map((l) => "M" + l.split(" ").map((i) => pt(P[i])).join("L"));
  const nodes = Object.entries(P).map(([id, p], i) => {
    const [cx, cy] = pt(p).split(" ");
    const r = ["brow", "nape", "hip", "tip", "chest", "rump"].includes(id) ? 4 : 2.6;
    return `<g class="t t${i % 5}"><circle cx="${cx}" cy="${cy}" r="${n(r * 2.6 * k)}" fill="#9db4ff" opacity=".16"/><circle cx="${cx}" cy="${cy}" r="${n(r * k)}" fill="#eef2ff"/></g>`;
  }).join("");
  const loop = "M" + "snout brow crown nape back hip tail tip rump belly chest throat jaw mouth snout".split(" ").map((i) => pt(P[i])).join("L");
  const pkt = [0, -4, -8].map((b) => `<circle class="pkt" r="${n(3.2 * k)}" fill="#ffd28c"><animateMotion dur="12s" begin="${b}s" repeatCount="indefinite" path="${loop}"/></circle>`).join("");
  const [ex, ey] = pt([72, 36]).split(" ");
  return `<path d="${loop}" fill="#8fa8ff" opacity=".08"/><path d="${d.join("")}" fill="none" stroke="#a9bbf5" stroke-opacity=".42" stroke-width="${n(1.4 * k)}" stroke-linejoin="round"/>${nodes}<circle cx="${ex}" cy="${ey}" r="${n(3 * k)}" fill="#ffd28c"/>${pkt}`;
}

function header({ w, h, r, pane, m, dino, size, sub, count, k, ty, speed }) {
  const [px, py, pw, ph] = pane, [mx, my, mr] = m, pr = 26 * Math.max(k, 0.75);
  // Dotless i, so the dot can be the one real star.
  if (!PIXEL.charToGlyph("ı").index) throw new Error("font has no dotless i");
  const full = "alfannıte", x = px + (pw - width(PIXEL, full, size)) / 2, y = py + ph * ty;
  const ix = x + width(PIXEL, "alfann", size) + width(PIXEL, "ı", size) / 2, iy = y - size * 0.68, S = size * 0.085;
  const star = `<path d="M${n(ix)} ${n(iy - S * 2)}Q${n(ix)} ${n(iy)} ${n(ix + S * 2)} ${n(iy)}Q${n(ix)} ${n(iy)} ${n(ix)} ${n(iy + S * 2)}Q${n(ix)} ${n(iy)} ${n(ix - S * 2)} ${n(iy)}Q${n(ix)} ${n(iy)} ${n(ix)} ${n(iy - S * 2)}Z" fill="#ffe2ae"/><circle cx="${n(ix)}" cy="${n(iy)}" r="${n(S * 0.62)}" fill="#fff6e2"/>`;

  // Role marquee: one strip of roles, repeated; it slides by exactly one strip, so the loop has no seam.
  const gap = sub * 1.5, base0 = py + ph * ty + sub * 2.05;
  let cx = 0, strip = "";
  for (const role of ROLES) {
    strip += text(SANS, role, cx, base0, sub, "#dbe2f8");
    cx += width(SANS, role, sub) + gap;
    const dx = cx - gap / 2, dy = base0 - sub * 0.34, q = sub * 0.17;
    strip += `<path${role === ROLES.at(-1) ? ' class="more"' : ""} d="M${n(dx)} ${n(dy - q)}l${n(q)} ${n(q)}l${n(-q)} ${n(q)}l${n(-q)} ${n(-q)}z" fill="#ffd28c"/>`;
  }
  const start = px + (pw - (cx - gap)) / 2, inset = 18 * k;
  const marquee = `<g class="mk" mask="url(#fade)"><g class="mq">${[0, -1, 1, 2].map((i) => `<use href="#roles" x="${n(start + i * cx)}"${i ? ' class="more"' : ""}/>`).join("")}</g></g>`;

  // The moon seen through frosted glass is a gaussian-blurred disc; these stops follow that falloff.
  const far = mr * 1.6, blurStops = Array.from({ length: 13 }, (_, i) => {
    const d = (i / 12) * far, t = (d - mr) / (mr * 0.27), o = 0.5 * (1 - Math.tanh(t * 0.85));
    return `<stop offset="${n(i / 12)}" stop-color="${i < 5 ? "#e4e6ee" : "#b9c4e6"}" stop-opacity="${n(o * 0.7)}"/>`;
  }).join("");
  const craters = [[-0.3, -0.35, 0.2], [0.35, -0.1, 0.13], [0.1, 0.42, 0.24], [0.5, 0.38, 0.09], [-0.5, 0.22, 0.1]]
    .map(([a, b, c]) => `<circle cx="${n(mx + a * mr)}" cy="${n(my + b * mr)}" r="${n(c * mr)}" fill="#7d8bb5" opacity=".32"/>`).join("");
  const drift = (cls, body) => `<g class="${cls}x"><g class="${cls}y">${body}</g></g>`;
  const beam = (a, b, o) => `<rect x="${n(mx - a * mr)}" y="${n(py - 10)}" width="${n(b * mr)}" height="${n(ph + 20)}" fill="url(#beam)" opacity="${o}" transform="translate(${n(mx - a * mr)} ${n(py)}) skewX(-42) translate(${n(-(mx - a * mr))} ${n(-py)})"/>`;

  const style = `
.halo{animation:halo 4s ease-in-out infinite}@keyframes halo{0%,100%{opacity:.65}50%{opacity:1}}
.mx{animation:mx 23s ease-in-out infinite alternate}@keyframes mx{from{transform:translateX(${n(-9 * k)}px)}to{transform:translateX(${n(11 * k)}px)}}
.my{animation:my 13s ease-in-out infinite alternate}@keyframes my{from{transform:translateY(${n(-7 * k)}px)}to{transform:translateY(${n(8 * k)}px)}}
.bx{animation:bx 23s ease-in-out infinite alternate}@keyframes bx{from{transform:translateX(${n(-26 * k)}px)}to{transform:translateX(${n(32 * k)}px)}}
.by{animation:by 9s ease-in-out infinite}@keyframes by{0%,100%{opacity:.6}50%{opacity:1}}
.mq{animation:mq ${n(cx / speed)}s linear infinite}@keyframes mq{to{transform:translateX(${n(-cx)}px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.pkt,.more{display:none}.mk{mask:none}}`;
  const defs = `
<radialGradient id="warm"><stop stop-color="#ffd28c" stop-opacity=".5"/><stop offset=".4" stop-color="#ffb45a" stop-opacity=".17"/><stop offset="1" stop-color="#ffb45a" stop-opacity="0"/></radialGradient>
<radialGradient id="cool"><stop stop-color="#7f9bea" stop-opacity=".5"/><stop offset="1" stop-color="#7f9bea" stop-opacity="0"/></radialGradient>
<linearGradient id="moon" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#f4f1e6"/><stop offset="1" stop-color="#98a6cf"/></linearGradient>
<radialGradient id="moonblur">${blurStops}</radialGradient>
<radialGradient id="spill" gradientUnits="userSpaceOnUse" cx="${mx}" cy="${my}" r="${n(pw * 0.82)}"><stop stop-color="#cfdcff" stop-opacity=".34"/><stop offset=".35" stop-color="#9db4f5" stop-opacity=".13"/><stop offset="1" stop-color="#9db4f5" stop-opacity="0"/></radialGradient>
<radialGradient id="rim" gradientUnits="userSpaceOnUse" cx="${mx}" cy="${my}" r="${n(pw * 0.6)}"><stop stop-color="#fff" stop-opacity=".95"/><stop offset=".4" stop-color="#dfe7ff" stop-opacity=".4"/><stop offset="1" stop-color="#dfe7ff" stop-opacity="0"/></radialGradient>
<linearGradient id="beam"><stop stop-color="#e8eeff" stop-opacity="0"/><stop offset=".5" stop-color="#e8eeff" stop-opacity=".13"/><stop offset="1" stop-color="#e8eeff" stop-opacity="0"/></linearGradient>
<linearGradient id="fadeg"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".16" stop-color="#fff"/><stop offset=".84" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<mask id="fade" maskUnits="userSpaceOnUse" x="${n(px + inset)}" y="${n(base0 - sub * 1.3)}" width="${n(pw - inset * 2)}" height="${n(sub * 2)}"><rect x="${n(px + inset)}" y="${n(base0 - sub * 1.3)}" width="${n(pw - inset * 2)}" height="${n(sub * 2)}" fill="url(#fadeg)"/></mask>
<clipPath id="card"><rect width="${w}" height="${h}" rx="${r}"/></clipPath><clipPath id="pane">${rrect(pane, pr)}</clipPath>
<g id="roles">${strip}</g>`;
  const disc = (id, rad) => `<circle cx="${mx}" cy="${my}" r="${n(rad)}" fill="url(#${id})"/>`;
  return svg(w, h, `alfannite: ${ROLES.join(", ")}`, style, defs, `<g clip-path="url(#card)">${base(w, h)}
<circle cx="${n(ix)}" cy="${n(iy)}" r="${n(size * 1.5)}" fill="url(#warm)"/>
${stars(w, h, count, 21, k, [pane])}
${drift("m", disc("cool", mr * 2.5) + disc("moon", mr) + craters)}
${constellation(...dino, k)}
${shadow(pane, pr, k * 1.4)}
<g clip-path="url(#pane)">${base(w, h)}<circle cx="${n(ix)}" cy="${n(iy)}" r="${n(size * 1.5)}" fill="url(#warm)"/>
${drift("m", disc("cool", mr * 2.5) + disc("moonblur", far) + `<rect x="${n(px - 40)}" y="${n(py - 40)}" width="${n(pw + 80)}" height="${n(ph + 80)}" fill="url(#spill)"/>`)}
${drift("b", beam(3.1, 1.1, 0.8) + beam(1.7, 1.7, 1) + beam(3.9, 0.5, 0.7))}</g>
${rrect(pane, pr, `fill="url(#glass)" stroke="url(#edge)" stroke-width="1.3"`)}
<g class="by">${rrect(pane, pr, `fill="none" stroke="url(#rim)" stroke-width="${n(1.8 * Math.max(k, 0.8))}"`)}</g>
<circle class="halo" cx="${n(ix)}" cy="${n(iy)}" r="${n(size * 0.62)}" fill="url(#warm)"/>
${text(PIXEL, full, x, y, size, "#fbfcff")}${star}
${marquee}</g>${border(w, h, r)}`);
}

/* ---------- chase: a T-rex hopping across the cards with a bug behind it ---------- */

const COLORS = { G: "#7ed08a", D: "#3e8d60", B: "#f3e3b8", W: "#fff", K: "#0c0e18", S: "#ffd28c", R: "#ff6b5e", r: "#ff9a8c", M: "#b83a3c" };
// Same T-rex as build-dino.py, spines included.
const TREX = `
..............GGGGGGGGG...
............SGGGGGGGGGGG..
.............GGWKGGGGGGG..
.............GGKKGGGGGGG..
............SGGGGGGGGGGG..
.............GGGGGGGGGGG..
.............GGGGGGKKKK...
...........S.GGGGGGGGG....
D...........GGGGGB........
D........S.GGGGGGB........
DG....S..GGGGGGGBB........
DGG.S..GGGGGGGGGBBGG......
DGGG.GGGGGGGGGGBBB.G......
DGGGGGGGGGGGGGGBBB........
.DGGGGGGGGGGGGGBBB........
..DGGGGGGGGGGGGBB.........
...DGGGGGGGGGGGBB.........
....DDGGGGGGGGGB..........
......DGGGGGGGG...........
.......DGGGGGD............`;
const TREX_LEGS = {
  a: ".......GGG.DDD\n.......GG...DD\n........GG..DD\n............D.\n............DD",
  b: ".......GGG.DDD\n.......GG...DDD\n.......GG.....\n.......G......\n.......GG.....",
  air: ".......GGG.DDD\n......GG....DDD\n......GG.....DD\n.....GG.......D\n..............",
};
const BUG = `
............r..r
.....RRRRR..r.r.
..RRRRRRRRR.rr..
.RRRKRRRKRRMMM..
RRRRRRRRRRRMWKM.
RRKRRRKRRRRMMMM.
RRRRRRRRRRRMMMM.
.MMMMMMMMMMMMM..`;
const BUG_LEGS = { a: ".r..r..r..r\nr..r..r..r.", b: "..r..r..r..r\n..r..r..r..r", air: "r..r....r..r\n............" };

// Pixel rows to one path per colour. Origin is the point between the feet.
function pixels(src, ox, oy, px) {
  const by = {};
  src.replace(/^\n/, "").split("\n").forEach((row, j) => {
    for (const m of row.matchAll(/([A-Za-z])\1*/g))
      (by[m[1]] ??= []).push(`M${n((m.index - ox) * px)} ${n((j - oy) * px)}h${n(m[0].length * px)}v${n(px)}h${n(-m[0].length * px)}z`);
  });
  return Object.entries(by).map(([c, d]) => `<path fill="${COLORS[c]}" d="${d.join("")}"/>`).join("");
}

const G = 1217, RUN = 180, HOP = 42; // gravity, running speed and hop height, in desktop units
const EASE = { up: "cubic-bezier(.333,.667,.667,1)", down: "cubic-bezier(.333,0,.667,.333)", lin: "linear", hold: "step-end", out: "cubic-bezier(.2,.7,.4,1)", in: "cubic-bezier(.6,0,.8,.5)" };

// Walks the route once and records keyframes. Vertical easing is an exact parabola, so every jump obeys the same gravity.
function route({ k, lanes, left, right }) {
  const g = G * k, v = RUN * k, h0 = HOP * k, hopT = 2 * Math.sqrt((2 * h0) / g), reach = v * hopT;
  const X = [], Y = [], face = [], air = [], squash = [], visits = [];
  let t = 0, x = left + reach, y = lanes[0].y;
  const key = (tr, at, val, ease = "lin") => tr.push([at, val, ease]);
  const run = (to) => { key(X, t, x); t += Math.abs(to - x) / v; x = to; key(X, t, x); };
  const land = () => { key(squash, t - 0.001, 1); key(squash, t + 0.05, 0.84); key(squash, t + 0.17, 1); };
  const hop = (toX, toY = y, h = h0, xk) => {
    const up = Math.sqrt((2 * h) / g), down = Math.sqrt((2 * (h + toY - y)) / g);
    key(Y, t, y, "up"); key(Y, t + up, y - h, "down"); key(Y, t + up + down, toY, "hold");
    key(air, t, 1, "hold"); key(air, t + up + down, 0, "hold");
    if (xk) xk(t, up + down); else { key(X, t, x); key(X, t + up + down, toX); }
    t += up + down; x = toX; y = toY; land();
  };
  const turn = (dir, wait) => { key(X, t, x); t += wait; key(X, t, x); key(face, t - wait / 2, dir, "hold"); };
  const cross = (cards, dir, li) => cards.forEach((c, i) => {
    const next = cards[i + 1], from = t;
    if (next) {
      const mid = dir > 0 ? (c[0] + c[2] + next[0]) / 2 : (next[0] + next[2] + c[0]) / 2;
      run(mid - (dir * reach) / 2); visits.push([li, c, from, t]); hop(mid + (dir * reach) / 2);
    } else visits.push([li, c, from, null]);
  });
  key(face, 0, 1, "hold"); key(air, 0, 0, "hold"); key(Y, 0, y, "hold");

  cross(lanes[0].cards, 1, 0);
  const last = lanes[0].cards.at(-1);
  run(last[0] + last[2] - 26 * k); visits.at(-1)[3] = t;
  hop(right, lanes[1].y, h0, (a, d) => { key(X, a, x, "out"); key(X, a + 0.5, right); key(X, a + d, right); });
  turn(-1, 0.3);
  hop(right - reach);
  cross([...lanes[1].cards].reverse(), -1, 1);
  run(left + reach); visits.at(-1)[3] = t;
  hop(left); const pad = t;
  turn(1, 0.34);
  const D = lanes[1].y - lanes[0].y;
  hop(left + reach, lanes[0].y, D + h0, (a, d) => { key(X, a, left); key(X, a + d - 0.56, left, "in"); key(X, a + d, left + reach); });
  return { T: t, X, Y, face, air, squash, visits, pad };
}

const pc = (t, T) => +Math.min(100, Math.max(0, (t / T) * 100)).toFixed(3);
function frames(name, keys, T, css) {
  const seen = new Map();
  for (const [t, v, e] of keys) seen.set(pc(t, T), [v, e]); // a later key at the same moment wins
  return `@keyframes ${name}{${[...seen].sort((a, b) => a[0] - b[0]).map(([p, [v, e]]) => `${p}%{${css(v)};animation-timing-function:${EASE[e]}}`).join("")}}`;
}

/* ---------- stack ---------- */

// Logos that simple-icons lacks or has in an old version, on the same 24x24 grid.
const CUSTOM = {
  // Current OPNsense mark (since 25.1), from icon-logo.svg in github.com/opnsense/core.
  opnsense: "M5.812 1.000L5.812 5.812L18.188 5.812L18.188 18.188L23.000 18.188L23.000 7.875L16.125 1.000L5.812 1.000ZM18.188 23.000L18.188 18.188L5.812 18.188L5.812 5.812L1.000 5.812L1.000 16.125L7.875 23.000L18.188 23.000Z",
};
const icon = (slug) => CUSTOM[slug] ?? readFileSync(here(`node_modules/simple-icons/icons/${slug}.svg`), "utf8").match(/ d="([^"]+)"/)[1];

// Logo life inside one slot: fade in, two soft beats, fade out.
function logoFrames(count) {
  const at = (f) => +((f * 100) / count).toFixed(3);
  const step = (f, o, s) => `${at(f)}%{opacity:${o};transform:scale(${s});animation-timing-function:ease-in-out}`;
  return `@keyframes logo${count}{${step(0, 0, 0.84)}${step(0.22, 1, 1)}${step(0.35, 1, 1.08)}${step(0.5, 1, 1)}${step(0.65, 1, 1.08)}${step(0.82, 1, 1)}${step(1.05, 0, 0.9)}100%{opacity:0;transform:scale(.84)}}`;
}

function stack({ w, r, k, side, head, th, pad, gap, gaps, size, titleY, iconSize, tileR, count, tempo }) {
  const ph = head + th + pad, h = ph * 2 + gap;
  const panels = STACKS.map((s, p) => {
    if (s.items.length % 2) throw new Error(`${s.title}: keep an even number of logos`);
    const c = s.items.length / 2, tw = (w - side * 2 - gaps[p] * (c - 1)) / c, top = p * (ph + gap);
    return { ...s, p, top, cards: Array.from({ length: c }, (_, i) => [side + i * (tw + gaps[p]), top + head, tw, th]) };
  });
  const lx = side / 2, ledgeW = side * 0.68;
  const R = route({ k, lanes: panels.map((q) => ({ y: q.top + head, cards: q.cards })), left: lx, right: w - lx });
  const px = 2.4 * k, T = n(R.T * tempo);

  const colors = [...new Set(STACKS.flatMap((s) => s.items.map((i) => i[2])))];
  const defs = colors.map((c, i) => `<radialGradient id="g${i}"><stop stop-color="${c}" stop-opacity=".34"/><stop offset=".5" stop-color="${c}" stop-opacity=".13"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join("") +
    STACKS.flatMap((s) => s.items).map(([slug, , c]) => `<path id="i-${slug}" d="${icon(slug)}" fill="${c}"/>`).join("") +
    `<radialGradient id="padg"><stop stop-color="#ffd28c" stop-opacity=".7"/><stop offset="1" stop-color="#ffd28c" stop-opacity="0"/></radialGradient>` +
    `<clipPath id="tiles">${panels.flatMap((q) => q.cards).map((c) => rrect(c, tileR)).join("")}</clipPath>` +
    panels.map((q) => `<clipPath id="p${q.p}">${rrect([0, q.top, w, ph], r)}</clipPath>`).join("");

  const logo = ([slug, , c], s, glow) =>
    `<circle r="${n(glow)}" fill="url(#g${colors.indexOf(c)})"/><use href="#i-${slug}" transform="scale(${n(s / 24)}) translate(-12 -12)"/>`;

  let delays = "", lights = "";
  const body = panels.map((q) => {
    const N = q.items.length, c = q.cards.length, period = N * LOGO_SECONDS;
    const ledges = q.p === 1 ? [[lx - ledgeW / 2, q.top + head, ledgeW, 12 * k], [w - lx - ledgeW / 2, q.top + head, ledgeW, 12 * k]] : [];
    const panes = [...q.cards.map((x) => [x, tileR]), ...ledges.map((x) => [x, 5 * k])];
    const logos = q.cards.map(([x, y, tw], i) => {
      const spin = q.items.map((_, s) => {
        // Card i starts on logo 2i and steps through the whole list. Cards change one after another,
        // less than one slot apart, so two cards never show the same logo.
        const d = s * LOGO_SECONDS + (i * LOGO_SECONDS) / c - period;
        return `<g class="l${q.p}" style="animation-delay:${n(d)}s">${logo(q.items[(2 * i + s) % N], iconSize, th * 0.62)}</g>`;
      }).join("");
      const still = [0, 1].map((j) => `<g transform="translate(${n((j - 0.5) * tw * 0.44)} 0)">${logo(q.items[2 * i + j], Math.min(iconSize, tw * 0.34), th * 0.4)}</g>`).join("");
      return `<g transform="translate(${n(x + tw / 2)} ${n(y + th / 2)})">${spin}<g class="still">${still}</g></g>`;
    }).join("\n");
    delays += `.l${q.p}{opacity:0;animation:logo${N} ${n(period)}s infinite}${logoFrames(N)}\n`;
    return `<g clip-path="url(#p${q.p})"><g transform="translate(0 ${q.top})">${base(w, ph)}${stars(w, ph, count, 5 + q.p * 4, k > 0.7 ? 1 : 0.8, panes.map(([[a, b, c2, d]]) => [a, b - q.top, c2, d]))}</g>
${text(PIXEL, q.title, side, q.top + titleY, size, "#fbfcff")}
${panes.map(([a, rad]) => shadow(a, rad, k)).join("")}
${panes.map(([a, rad]) => rrect(a, rad, `fill="#141826"`) + rrect(a, rad, `fill="url(#glass)" stroke="url(#edge)" stroke-width="1.3"`)).join("")}</g>
<g clip-path="url(#tiles)">${logos}</g><g transform="translate(0 ${q.top})">${border(w, ph, r)}</g>`;
  }).join("\n");

  // The top edge of a card lights up while the T-rex is on it.
  const steps = R.visits.map(([, [x, y, tw], a, b], i) => {
    const first = a < 0.1 ? 1 : 0; // the lap ends as the T-rex lands on the first card
    const keys = [[0, first], ...(first ? [] : [[a - 0.02, 0]]), [a + 0.08, 1], [b, 1], [b + 0.6, 0], [R.T - 0.06, 0], [R.T, first]];
    lights += frames(`e${i}`, keys.map((q) => [...q, "lin"]), R.T, (v) => `opacity:${v}`) + `.e${i}{animation-name:e${i}}\n`;
    return `<path class="e e${i}" d="M${n(x + tileR)} ${n(y)}h${n(tw - tileR * 2)}"/>`;
  }).join("");
  const padGlow = `<ellipse class="pad" cx="${n(lx)}" cy="${n(R.Y[0][1] + ph + gap + 2 * k)}" rx="${n(ledgeW * 0.62)}" ry="${n(13 * k)}" fill="url(#padg)"/>`;

  const runner = (cls, art, legs, ox, oy, late) => {
    const legY = art.replace(/^\n/, "").split("\n").length;
    const leg = (l) => pixels(l, ox, oy - legY, px);
    return `<g class="${cls} rx"${late}><g class="ry"${late}><g class="rf"${late}><g class="rs"${late}>${pixels(art, ox, oy, px)}<g class="ground"${late}><g class="la">${leg(legs.a)}</g><g class="lb">${leg(legs.b)}</g></g><g class="flight"${late}>${leg(legs.air)}</g></g></g></g></g>`;
  };
  const chase = n(0.95 * tempo - T);
  const style = `
${delays}.still{display:none}
.rx,.ry,.rf,.rs,.ground,.flight,.e,.pad{animation-duration:${T}s;animation-iteration-count:infinite}
.rx{animation-name:rx}.ry{animation-name:ry}.rf{animation-name:rf}.rs{animation-name:rs}.ground{animation-name:gr}.flight{animation-name:fl}.pad{animation-name:pad}
.la{animation:step .3s step-end infinite}.lb{animation:step .3s step-end -.15s infinite}@keyframes step{0%{opacity:1}50%{opacity:0}}
.e{fill:none;stroke:#ffd28c;stroke-width:${n(2.4 * Math.max(k, 0.6))};stroke-linecap:round;opacity:0}
.trex path,.bug path{shape-rendering:crispEdges}
${frames("rx", R.X, R.T, (v) => `transform:translateX(${n(v)}px)`)}
${frames("ry", [...R.Y, [R.T, R.Y[0][1], "hold"]], R.T, (v) => `transform:translateY(${n(v)}px)`)}
${frames("rf", [...R.face, [R.T, 1, "hold"]], R.T, (v) => `transform:scaleX(${v})`)}
${frames("rs", [[0, 0.9, "lin"], [0.1, 1, "lin"], ...R.squash.filter(([t]) => t < R.T - 0.01), [R.T, 0.9, "lin"]], R.T, (v) => `transform:scaleY(${v})`)}
${frames("gr", [...R.air, [R.T, 0, "hold"]], R.T, (v) => `opacity:${1 - v}`)}
${frames("fl", [...R.air, [R.T, 0, "hold"]], R.T, (v) => `opacity:${v}`)}
${frames("pad", [[0, 0.25, "lin"], [R.pad, 0.35, "lin"], [R.pad + 0.34, 1, "lin"], [R.pad + 1.1, 0.25, "lin"], [R.T, 0.25, "lin"]], R.T, (v) => `opacity:${v}`)}
${lights}@media (prefers-reduced-motion:reduce){*{animation:none!important}.l0,.l1,.lb,.flight,.bug{display:none}.still{display:inline}.trex.rx{transform:translate(${n(R.X[0][1])}px,${n(R.Y[0][1])}px)}}`;
  const late = ` style="animation-delay:${chase}s"`;
  const all = STACKS.map((s) => `${s.title}: ${s.items.map((i) => i[1]).join(", ")}`).join(". ");
  console.log(`  lap ${T}s, logos ${STACKS.map((s) => n(s.items.length * LOGO_SECONDS) + "s").join(" / ")}`);
  return svg(w, h, all, style, defs, `${body}${steps}${padGlow}
${runner("bug", BUG, BUG_LEGS, 7.5, 10, late)}${runner("trex", TREX, TREX_LEGS, 11, 25, "")}`);
}

const out = (f, s) => { writeFileSync(here(`../assets/${f}`), s); console.log(f, (s.length / 1024).toFixed(0) + " KB"); };
out("header.svg", header({ w: 1200, h: 420, r: 24, pane: [56, 92, 640, 236], m: [668, 104, 74], dino: [764, 74, 1], size: 118, sub: 29, count: 230, k: 1, ty: 0.6, speed: 38 }));
out("header-mobile.svg", header({ w: 400, h: 330, r: 18, pane: [20, 180, 360, 128], m: [70, 164, 40], dino: [150, 18, 0.56], size: 64, sub: 18, count: 120, k: 0.7, ty: 0.6, speed: 24 }));
out("stack.svg", stack({ w: 1200, r: 24, k: 1, side: 92, head: 176, th: 136, pad: 40, gap: 24, gaps: [36, 36], size: 38, titleY: 58, iconSize: 66, tileR: 20, count: 190, tempo: 1.1 }));
out("stack-mobile.svg", stack({ w: 400, r: 18, k: 0.48, side: 38, head: 94, th: 64, pad: 22, gap: 12, gaps: [14, 12], size: 24, titleY: 37, iconSize: 30, tileR: 12, count: 80, tempo: 1.3 }));
