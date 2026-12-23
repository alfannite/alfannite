// Builds the glass/night-sky SVGs used by the README.
//   cd scripts && npm install && npm run build
// To change the stack, edit STACKS below and rebuild.
// Look inspired by "GitHub Sky" by @senommu: https://21st.dev/@senommu/components/git-hub-sky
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

const STACKS = {
  dev: {
    title: "Development",
    cols: 5,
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
      ["githubactions", "Actions", "#4ea3ff"],
    ],
  },
  ops: {
    title: "SysAdmin & Network",
    cols: 6,
    items: [
      ["cisco", "Cisco", "#2fb8ea"],
      ["mikrotik", "MikroTik", "#f2f4fa"],
      ["linux", "Linux", "#fcc624"],
      ["docker", "Docker", "#3ea2f5"],
      ["kubernetes", "Kubernetes", "#6c98f5"],
      ["nginx", "NGINX", "#1fb85a"],
      ["wireguard", "WireGuard", "#ea5a5e"],
      ["pfsense", "pfSense", "#f2f4fa"],
      ["proxmox", "Proxmox", "#f58220"],
      ["ansible", "Ansible", "#ff4b4b"],
      ["prometheus", "Prometheus", "#f0683c"],
      ["grafana", "Grafana", "#ff8b2b"],
    ],
  },
};

const n = (x) => +x.toFixed(2);
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const width = (f, s, size) => f.getAdvanceWidth(s, size);
const text = (f, s, x, y, size, fill, extra = "") =>
  `<path d="${f.getPath(s, x, y, size).toPathData(1)}" fill="${fill}" ${extra}/>`;

const STYLE = `<style>
.t{animation:tw 5s ease-in-out infinite}.t1{animation-delay:-1.1s;animation-duration:4s}.t2{animation-delay:-2.3s;animation-duration:6.5s}.t3{animation-delay:-3.2s;animation-duration:7.5s}.t4{animation-delay:-.6s;animation-duration:3.4s}
@keyframes tw{0%,100%{opacity:1}50%{opacity:.25}}
.halo{animation:halo 4s ease-in-out infinite}@keyframes halo{0%,100%{opacity:.65}50%{opacity:1}}
.sheen{animation:sheen 9s cubic-bezier(.4,0,.3,1) infinite}@keyframes sheen{0%,35%{transform:translateX(-60%)}85%,100%{transform:translateX(130%)}}
@media (prefers-reduced-motion:reduce){.t,.halo,.sheen{animation:none}.sheen,.pkt{display:none}}
</style>`;

function defs(w, h, r) {
  return `<defs>${STYLE}
<linearGradient id="base" x1=".1" y1="0" x2=".3" y2="1"><stop stop-color="#10131f"/><stop offset="1" stop-color="#07080e"/></linearGradient>
<radialGradient id="top" cx=".5" cy="-.1" r=".9"><stop stop-color="#4a5a94" stop-opacity=".62"/><stop offset=".75" stop-color="#303a5c" stop-opacity="0"/></radialGradient>
<radialGradient id="bot" cx=".5" cy="1.05" r=".75"><stop stop-color="#2c3d74" stop-opacity=".6"/><stop offset="1" stop-color="#1e2846" stop-opacity="0"/></radialGradient>
<radialGradient id="warm"><stop stop-color="#ffd28c" stop-opacity=".5"/><stop offset=".4" stop-color="#ffb45a" stop-opacity=".17"/><stop offset="1" stop-color="#ffb45a" stop-opacity="0"/></radialGradient>
<radialGradient id="cool"><stop stop-color="#7f9bea" stop-opacity=".5"/><stop offset="1" stop-color="#7f9bea" stop-opacity="0"/></radialGradient>
<linearGradient id="moon" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#f4f1e6"/><stop offset="1" stop-color="#98a6cf"/></linearGradient>
<linearGradient id="glass" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="#fff" stop-opacity=".17"/><stop offset=".5" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity=".09"/></linearGradient>
<linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".6"/><stop offset=".35" stop-color="#fff" stop-opacity=".12"/><stop offset=".7" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".34"/></linearGradient>
<linearGradient id="shine"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".13"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<filter id="frost" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="16"/></filter>
<filter id="shadow" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="14"/></filter>
<clipPath id="card"><rect width="${w}" height="${h}" rx="${r}"/></clipPath>
</defs>`;
}

function stars(w, h, count, seed, k = 1) {
  const R = rng(seed), g = [[], [], [], [], []];
  for (let i = 0; i < count; i++) {
    const big = R() > 0.93, rad = (big ? 1.7 : 0.6 + R() * 0.6) * k;
    const c = R() > 0.8 ? "#ffe6bd" : "#dfe6ff";
    g[i % 5].push(`<circle cx="${n(R() * w)}" cy="${n(R() * h)}" r="${n(rad)}" fill="${c}" opacity="${n(0.3 + R() * 0.6)}"/>`);
  }
  return g.map((a, i) => `<g class="t t${i}">${a.join("")}</g>`).join("");
}

const moon = (x, y, r) =>
  `<circle cx="${x}" cy="${y}" r="${r * 2.5}" fill="url(#cool)"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#moon)"/>` +
  [[-0.3, -0.35, 0.2], [0.35, -0.1, 0.13], [0.1, 0.42, 0.24], [0.5, 0.38, 0.09], [-0.5, 0.22, 0.1]]
    .map(([a, b, c]) => `<circle cx="${n(x + a * r)}" cy="${n(y + b * r)}" r="${n(c * r)}" fill="#7d8bb5" opacity=".32"/>`).join("");

const base = (w, h) =>
  `<rect width="${w}" height="${h}" fill="url(#base)"/><rect width="${w}" height="${h}" fill="url(#top)"/><rect width="${w}" height="${h}" fill="url(#bot)"/>`;

// Every pane shows a blurred copy of the scene behind it, which is what makes it read as frosted glass.
function panes(rects, r, w, h, sheen = true) {
  const rr = rects.map(([x, y, a, b]) => `<rect x="${n(x)}" y="${n(y)}" width="${n(a)}" height="${n(b)}" rx="${r}"/>`).join("");
  return `<clipPath id="panes">${rr}</clipPath>
<g fill="#000" opacity=".5" filter="url(#shadow)" transform="translate(0 12)">${rr}</g>
<g clip-path="url(#panes)"><use href="#scene" filter="url(#frost)"/>
${sheen ? `<g class="sheen"><rect x="0" y="${-h}" width="${n(w * 0.3)}" height="${h * 3}" fill="url(#shine)" transform="rotate(18 ${w / 2} ${h / 2})"/></g>` : ""}</g>
<g fill="url(#glass)" stroke="url(#edge)" stroke-width="1.3">${rr}</g>`;
}

const wrap = (w, h, r, title, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${title}">
<title>${title}</title>${defs(w, h, r)}<g clip-path="url(#card)">${body}</g>
<rect x=".75" y=".75" width="${w - 1.5}" height="${h - 1.5}" rx="${r - 0.75}" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="1.5"/></svg>\n`;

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

function header({ w, h, r, pane, m, dino, size, sub, count, k, ty }) {
  const [px, py, pw, ph] = pane;
  // Dotless i, so the dot can be the one real star.
  const a = "alfann", dotless = PIXEL.charToGlyph("ı").index ? "ı" : null;
  if (!dotless) throw new Error("font has no dotless i");
  const full = a + dotless + "te", W = width(PIXEL, full, size);
  const x = px + (pw - W) / 2, y = py + ph * ty;
  const ix = x + width(PIXEL, a, size) + width(PIXEL, dotless, size) / 2;
  const iy = y - size * 0.68;
  const S = size * 0.085;
  const star = `<path d="M${n(ix)} ${n(iy - S * 2)}Q${n(ix)} ${n(iy)} ${n(ix + S * 2)} ${n(iy)}Q${n(ix)} ${n(iy)} ${n(ix)} ${n(iy + S * 2)}Q${n(ix)} ${n(iy)} ${n(ix - S * 2)} ${n(iy)}Q${n(ix)} ${n(iy)} ${n(ix)} ${n(iy - S * 2)}Z" fill="#ffe2ae"/><circle cx="${n(ix)}" cy="${n(iy)}" r="${n(S * 0.62)}" fill="#fff6e2"/>`;
  const role = "Dev  •  SysAdmin  •  NetEng";
  const sw = width(SANS, role, sub);
  return wrap(w, h, r, "alfannite: Dev, SysAdmin, NetEng",
    `<g id="scene">${base(w, h)}${moon(...m)}<circle cx="${n(ix)}" cy="${n(iy)}" r="${n(size * 1.5)}" fill="url(#warm)"/></g>
${stars(w, h, count, 21, k)}${moon(...m)}${constellation(...dino, k)}
${panes([pane], 26 * Math.max(k, 0.75), w, h)}
<circle class="halo" cx="${n(ix)}" cy="${n(iy)}" r="${n(size * 0.62)}" fill="url(#warm)"/>
${text(PIXEL, full, x, y, size, "#fbfcff")}${star}
${text(SANS, role, px + (pw - sw) / 2, y + sub * 2.1, sub, "#c6cfea")}`);
}

/* ---------- stack ---------- */

const icon = (slug) => readFileSync(here(`node_modules/simple-icons/icons/${slug}.svg`), "utf8").match(/ d="([^"]+)"/)[1];

function stack({ title, cols, items }, seed, mobile) {
  const w = mobile ? 400 : 1200, pad = mobile ? 18 : 40, gap = mobile ? 10 : 16;
  const c = mobile ? 2 : cols, th = mobile ? 56 : 132, ts = mobile ? 24 : 38, head = mobile ? 62 : 104;
  const tw = (w - pad * 2 - gap * (c - 1)) / c, rows = Math.ceil(items.length / c);
  const h = head + rows * th + (rows - 1) * gap + pad;
  const rects = items.map((_, i) => [pad + (i % c) * (tw + gap), head + Math.floor(i / c) * (th + gap), tw, th]);
  const glow = items.map(([, , col], i) => {
    const [x, y] = rects[i];
    return `<circle cx="${n(x + (mobile ? 30 : tw / 2))}" cy="${n(y + th / 2)}" r="${mobile ? 34 : 66}" fill="${col}" opacity=".26"/>`;
  }).join("");
  const tiles = items.map(([slug, label, col], i) => {
    const [x, y] = rects[i];
    if (mobile) return `<path transform="translate(${n(x + 15)} ${n(y + 15)}) scale(${26 / 24})" d="${icon(slug)}" fill="${col}"/>` + text(SANS, label, x + 53, y + 34, 17, "#eef1fb");
    const lw = width(SANS, label, 22);
    return `<path transform="translate(${n(x + tw / 2 - 25)} ${n(y + 24)}) scale(${n(50 / 24)})" d="${icon(slug)}" fill="${col}"/>` + text(SANS, label, x + (tw - lw) / 2, y + 108, 22, "#eef1fb");
  }).join("\n");
  return wrap(w, h, mobile ? 18 : 24, `${title}: ${items.map((i) => i[1]).join(", ")}`.replace(/&/g, "&amp;"),
    `<g id="scene">${base(w, h)}${glow}</g>${base(w, h)}${stars(w, h, mobile ? 90 : 170, seed, mobile ? 0.8 : 1)}
${text(PIXEL, title, pad, mobile ? 41 : 68, ts, "#fbfcff")}
${panes(rects, mobile ? 14 : 20, w, h)}${tiles}`);
}

const out = (f, s) => { writeFileSync(here(`../assets/${f}`), s); console.log(f, (s.length / 1024).toFixed(0) + " KB"); };
out("header.svg", header({ w: 1200, h: 420, r: 24, pane: [56, 92, 640, 236], m: [668, 104, 74], dino: [764, 74, 1], size: 118, sub: 28, count: 230, k: 1, ty: 0.6 }));
out("header-mobile.svg", header({ w: 400, h: 330, r: 18, pane: [20, 180, 360, 128], m: [70, 164, 40], dino: [150, 18, 0.56], size: 64, sub: 17, count: 120, k: 0.7, ty: 0.6 }));
out("stack-dev.svg", stack(STACKS.dev, 5, false));
out("stack-dev-mobile.svg", stack(STACKS.dev, 5, true));
out("stack-ops.svg", stack(STACKS.ops, 9, false));
out("stack-ops-mobile.svg", stack(STACKS.ops, 9, true));
