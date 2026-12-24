// Draws the four pictures with live numbers. GitHub runs it every day
// (.github/workflows/update.yml). No packages, only Node.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const USER = process.env.PROFILE || "Mirf-Rahman";
const here = dirname(fileURLToPath(import.meta.url));
const images = join(here, "../images");

export const C = {
  night: "#070b14",
  card: "#0f1829",
  line: "#25324a",
  text: "#eef3fb",
  soft: "#9fb0ca",
  ember: "#ff9159",
  warm: "#ffe2cc",
  blue: "#7fb2ff",
};
// Letters as shapes, because pictures on GitHub can't load a font. From Mona Sans (LICENSE-mona-sans.txt)
const LETTERS = JSON.parse(readFileSync(join(here, "letters.json"), "utf8"));
// Icons from Octicons (LICENSE-octicons.txt), 24 by 24
const ICONS = JSON.parse(readFileSync(join(here, "icons.json"), "utf8"));
// Language logos from Devicon (LICENSE-devicon.txt)
const LOGOS = JSON.parse(readFileSync(join(here, "logos.json"), "utf8"));
/** A moving picture from `films`. */
const film = (name) => `data:image/webp;base64,${readFileSync(join(here, "films", `${name}.webp`)).toString("base64")}`;

export const n = (x) => +x.toFixed(2);
export const svg = (w, h, label, css, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}"><style>${css}</style>${body}</svg>\n`;

/** Words as one shape. `style` is text, strong or big; `anchor` is start, middle or end. */
export function text(x, y, size, words, { fill = C.text, style = "text", anchor = "start", tight = 0 } = {}) {
  const { g, k } = LETTERS[style];
  const scale = size / LETTERS.upm;
  const letters = [...String(words)];
  const places = [];
  let at = 0;
  letters.forEach((letter, i) => {
    places.push(at);
    at += (g[letter][0] + (k[letter + letters[i + 1]] ?? 0)) * scale + (i < letters.length - 1 ? tight * size : 0);
  });
  const from = x - (anchor === "middle" ? at / 2 : anchor === "end" ? at : 0);
  const round = (value) => String(Math.round(value * 10) / 10);
  const d = letters.map((letter, i) =>
    g[letter][1].replace(/([MLHVQCZ])([^MLHVQCZ]*)/g, (_, command, numbers) => {
      const list = (numbers.match(/-?\d+/g) ?? []).map(Number);
      const isX = (at) => command !== "V" && (command === "H" || at % 2 === 0);
      return command + list.map((v, at) => round(isX(at) ? from + places[i] + v * scale : y - v * scale)).join(" ");
    }),
  );
  return `<path fill="${fill}" d="${d.join("")}"/>`;
}
/** An icon with its centre at x and y. */
const icon = (x, y, size, name, fill) =>
  `<path fill="${fill}" transform="translate(${n(x - size / 2)} ${n(y - size / 2)}) scale(${n(size / 24)})" d="${ICONS[name].join("")}"/>`;
const card = (x, y, w, h) =>
  `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" rx="22" fill="${C.card}" stroke="${C.line}" stroke-width="2"/>`;
/** A round film with soft edges, `size` wide. */
const object = (x, y, size, name) =>
  `<image x="${n(x - size / 2)}" y="${n(y - size / 2)}" width="${size}" height="${size}" mask="url(#${name})" href="${film(name)}"/><mask id="${name}"><circle cx="${x}" cy="${y}" r="${size / 2}" fill="url(#rim)"/></mask>`;
const RIM = `<radialGradient id="rim"><stop offset=".84" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>`;
/** A colour that goes from white to `to`, for big numbers. */
const tint = (id, to) => `<linearGradient id="${id}" x2="0" y2="1"><stop offset=".25" stop-color="#fff"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
const days = (count) => `${count} ${count === 1 ? "day" : "days"}`;
const day = (date) =>
  new Date(date).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });

async function ask(query) {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "user-agent": "profile" },
    body: JSON.stringify({ query }),
  });
  const { data, errors } = await response.json();
  if (!data || errors) throw new Error(JSON.stringify(errors ?? response.status));
  return data;
}

async function load() {
  const { user, search } = await ask(`{
    user(login: "${USER}") {
      createdAt
      repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC) {
        totalCount
        nodes { isFork stargazerCount languages(first: 20) { edges { size node { name color } } } }
      }
    }
    search(type: ISSUE, query: "author:${USER} type:pr is:public") { issueCount }
  }`);
  const joined = new Date(user.createdAt);
  const thisYear = new Date().getUTCFullYear();
  const years = Array.from({ length: thisYear - joined.getUTCFullYear() + 1 }, (_, i) => joined.getUTCFullYear() + i);
  const calendars = await ask(`{ user(login: "${USER}") { ${years
    .map((y) => `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") {
      contributionCalendar { weeks { contributionDays { date contributionCount } } } }`)
    .join(" ")} } }`);
  const today = new Date().toISOString().slice(0, 10);
  const counts = Object.values(calendars.user)
    .flatMap((year) => year.contributionCalendar.weeks.flatMap((week) => week.contributionDays))
    .filter(({ date }) => date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const code = new Map();
  for (const { size, node } of user.repositories.nodes.flatMap((repo) => (repo.isFork ? [] : repo.languages.edges))) {
    code.set(node.name, { name: node.name, color: node.color ?? C.soft, size: size + (code.get(node.name)?.size ?? 0) });
  }
  return {
    joined,
    counts,
    pulls: search.issueCount,
    stars: user.repositories.nodes.reduce((all, { stargazerCount }) => all + stargazerCount, 0),
    repos: user.repositories.totalCount,
    code: [...code.values()].sort((a, b) => b.size - a.size),
  };
}

/** The numbers the pictures show. */
export function sum({ joined, counts, pulls, stars, repos, code }) {
  let run = 0;
  let longest = { length: 0, end: 0 };
  counts.forEach(({ contributionCount }, i) => {
    run = contributionCount ? run + 1 : 0;
    if (run > longest.length) longest = { length: run, end: i };
  });
  // Today may still be empty without breaking the streak
  let last = counts.length - 1;
  if (!counts[last].contributionCount) last--;
  let current = 0;
  while (last - current >= 0 && counts[last - current].contributionCount) current++;
  const best = counts.reduce((a, b) => (b.contributionCount > a.contributionCount ? b : a));
  const year = counts[counts.length - 1].date.slice(0, 4);
  const bytes = code.reduce((all, { size }) => all + size, 0);
  return {
    joined,
    year,
    thisYear: counts.reduce((all, { date, contributionCount }) => all + (date.startsWith(year) ? contributionCount : 0), 0),
    stars,
    repos,
    code: code.map(({ name, color, size }) => ({ name, color, share: (100 * size) / bytes })),
    total: counts.reduce((all, { contributionCount }) => all + contributionCount, 0),
    current,
    since: current ? counts[last - current + 1].date : null,
    longest: longest.length,
    from: counts[Math.max(0, longest.end - longest.length + 1)].date,
    to: counts[longest.end].date,
    best: best.contributionCount,
    active: counts.filter(({ contributionCount }) => contributionCount).length,
    pulls,
    languages: code.length,
    years: Math.floor((Date.now() - joined) / 31557600000),
  };
}

/** The current streak inside the black hole. The fire gets bigger at 1, 7 and 30 days, and blue at the end. */
export function streak(s, phone) {
  const [W, H] = phone ? [720, 900] : [1200, 470];
  // Centre of the hole and width of the film, which is 640 by 440 with the hole at 64% of its height
  const [x, y, w] = phone ? [360, 318, 760] : [600, 292, 740];
  const h = (w * 440) / 640;
  const top = y - h * 0.636;
  const fire = [30, 7, 1].findIndex((from) => s.current >= from);
  const total = s.total.toLocaleString("en");
  const month = s.joined.toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });
  const side = (cx, cy, name, number, label, when) =>
    object(cx, cy - (phone ? 130 : 124), phone ? 184 : 176, name) +
    text(cx, cy, 58, number, { fill: `url(#t-${name})`, style: "big", anchor: "middle", tight: -0.02 }) +
    text(cx, cy + 40, 25, label, { style: "strong", anchor: "middle" }) +
    text(cx, cy + 73, 21, when, { fill: C.soft, anchor: "middle" });
  const [a, b, sideY] = phone ? [190, 530, 776] : [158, 1042, 276];
  const [under, size] = phone ? [508, 38] : [408, 32];
  return svg(
    W, H,
    `${total} contributions, current streak ${days(s.current)}, longest streak ${days(s.longest)}`,
    `.hole{mix-blend-mode:screen}`,
    `<defs><clipPath id="card"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="22"/></clipPath><linearGradient id="burn" gradientUnits="userSpaceOnUse" x1="${x - size * 3.6}" x2="${x + size * 3.6}" y1="0" y2="0"><stop stop-color="${C.ember}"/><stop offset=".5" stop-color="#fff0e2"/><stop offset="1" stop-color="${C.blue}"/></linearGradient>${tint("t-cluster", "#ffc48f")}${tint("t-comet", "#8fc4ff")}${RIM}<radialGradient id="fade"><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient><mask id="soft"><ellipse cx="${x}" cy="${n(y - h * 0.16)}" rx="${n(w * 0.5)}" ry="${n(h * 0.55)}" fill="url(#fade)"/></mask></defs>` +
      card(0, 0, W, H) +
      `<g clip-path="url(#card)"><g mask="url(#soft)"><circle cx="${x}" cy="${y}" r="${n(w * 0.134)}" fill="#02040a"/><image class="hole" x="${x - w / 2}" y="${n(top)}" width="${w}" height="${n(h)}" href="${film(`fire${fire < 0 ? 0 : 3 - fire}`)}"/></g></g>` +
      text(x, y + w * 0.008, w * (s.current > 99 ? 0.095 : 0.118), s.current, { style: "big", anchor: "middle", tight: -0.03 }) +
      text(x, under, size, "Current streak", { fill: "url(#burn)", style: "strong", anchor: "middle" }) +
      text(x, under + size + 3, phone ? 25 : 21, s.since ? `${days(s.current)} in a row, since ${day(s.since)}` : "A new one starts with the next commit", { fill: C.soft, anchor: "middle" }) +
      side(a, sideY, "cluster", total, "Contributions", `since ${month}`) +
      side(b, sideY, "comet", days(s.longest), "Longest streak", s.from === s.to ? day(s.to) : `${day(s.from)} to ${day(s.to)}`),
  );
}

/** Three numbers, each with its own thing from the sky. */
export function stats(s, phone) {
  const list = [
    ["star", "#ffb35c", s.stars, s.stars === 1 ? "star earned" : "stars earned", "on my projects"],
    ["galaxy", "#8db8ff", s.thisYear, s.thisYear === 1 ? "contribution" : "contributions", `so far in ${s.year}`],
    ["system", "#8fe0d2", s.repos, s.repos === 1 ? "repository" : "repositories", "all public"],
  ];
  const [W, H] = phone ? [720, 740] : [1200, 256];
  const size = phone ? 236 : 200;
  const parts = list.map(([name, colour, value, label, more], i) => {
    const [x, y] = phone ? [168, 136 + i * 234] : [[118, 496, 890][i], 128];
    const at = x + size / 2 + (phone ? 40 : 8);
    const big = String(value).length > 4 ? 48 : 64;
    return (
      object(x, y, size, name) +
      text(at, y + (phone ? 2 : 4), phone ? big * 1.3 : big, value.toLocaleString("en"), { fill: `url(#t-${name})`, style: "big", tight: -0.025 }) +
      text(at, y + (phone ? 50 : 42), phone ? 34 : 25, label, { style: "strong" }) +
      text(at, y + (phone ? 88 : 72), phone ? 26 : 19, more, { fill: C.soft }) +
      tint(`t-${name}`, colour)
    );
  });
  return svg(
    W, H,
    list.map(([, , value, label]) => `${value} ${label}`).join(", "),
    "",
    `<defs>${RIM}</defs>${card(0, 0, W, H)}${sky(W, H, 46)}${parts.join("")}`,
  );
}

/** A few far stars that never move. The same ones every day. */
function sky(W, H, count) {
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => `<circle cx="${Math.round(14 + next() * (W - 28))}" cy="${Math.round(12 + next() * (H - 24))}" r="${n(0.7 + next())}" fill="#cfe0ff" opacity="${n(0.12 + next() * 0.3)}"/>`).join("");
}

/** Dark language colours get lighter, so they can be seen on the card. */
function clear(hex) {
  let c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const light = () => (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;
  while (light() < 0.42) c = c.map((v) => v + (255 - v) * 0.08);
  return `rgb(${c.map(Math.round).join(",")})`;
}

/** The most used languages: the rings of a planet, and a list. */
export function languages(s, phone) {
  const shown = s.code.filter(({ share }) => share >= 0.1).slice(0, 6).map((one) => ({ ...one, color: clear(one.color) }));
  const rest = 100 - shown.reduce((all, { share }) => all + share, 0);
  const rows = phone ? shown.length : Math.ceil(shown.length / 2);
  const [W, H] = phone ? [720, 420 + rows * 88] : [1200, 392];
  const [cx, cy, r] = phone ? [360, 200, 112] : [274, 196, 92];
  const flat = 0.36;
  const turn = -17;
  // Every language owns a piece of the rings. Many thin lines make it look like dust
  const place = (R, a) => `${n(Math.cos(a) * R)} ${n(Math.sin(a) * R)}`;
  const arc = (R, a, b) => {
    const steps = Math.max(1, Math.ceil((b - a) / 2.8));
    return Array.from({ length: steps }, (_, i) => `${i ? "" : `M${place(R, a)}`}A${n(R)} ${n(R)} 0 0 1 ${place(R, a + ((b - a) * (i + 1)) / steps)}`).join("");
  };
  let seed = 11;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lines = Array.from({ length: 24 }, (_, i) => ({ R: r * (1.34 + i * 0.046), w: r * (0.03 + next() * 0.03), o: 0.08 + next() * next() * 0.8 }));
  let at = 0.35;
  const dust = [...shown, ...(rest > 0.1 ? [{ color: "#5d6d8c", share: rest }] : [])].map(({ color, share }) => {
    const long = (share / 100) * Math.PI * 2;
    const gap = Math.min(0.022, long * 0.2);
    const [a, b] = [at + gap, at + long - gap];
    at += long;
    return `<g stroke="${color}"><path d="${arc(r * 1.87, a, b)}" stroke-width="${n(r * 1.08)}" opacity=".46"/>${lines.map(({ R, w, o }) => `<path d="${arc(R, a, b)}" stroke-width="${n(w)}" opacity="${n(o)}"/>`).join("")}</g>`;
  });
  const wide = r * 2.6;
  const half = (front) => `<g clip-path="url(#${front ? "front" : "behind"})" fill="none" transform="rotate(${turn} ${cx} ${cy})"><g transform="translate(${cx} ${cy}) scale(1 ${flat})"><use href="#dust"/><g class="orbit"><use href="#rocks"/></g></g></g>`;
  const rocks = Array.from({ length: 22 }, () => {
    const a = next() * Math.PI * 2;
    const R = r * (1.38 + next() * 1);
    return `<ellipse cx="${n(Math.cos(a) * R)}" cy="${n(Math.sin(a) * R)}" rx="${n(1.2 + next() * 1.4)}" ry="${n(2.6 + next() * 2)}" fill="#fff" opacity="${n(0.5 + next() * 0.5)}"/>`;
  });
  const [left, top, wideOne, tall] = phone ? [44, 424, 632, 88] : [574, 76, 280, 98];
  const list = shown.map(({ name, color, share }, i) => {
    const x = left + (phone ? 0 : (i % 2) * (wideOne + 32));
    const y = top + (phone ? i : Math.floor(i / 2)) * tall;
    const box = phone ? 50 : 44;
    const words = x + box + (phone ? 22 : 16);
    const end = x + wideOne;
    const long = end - words;
    const full = Math.max(6, (long * share) / shown[0].share);
    const size = phone ? 31 : 24;
    const bar = y + (phone ? 40 : 32);
    return (
      (LOGOS[name]
        ? `<image x="${x}" y="${y}" width="${box}" height="${box}" href="${LOGOS[name]}"/>`
        : `<rect x="${x}" y="${y}" width="${box}" height="${box}" rx="10" fill="${color}"/>${text(x + box / 2, y + box * 0.68, box * 0.52, /^[ -~]/.test(name) ? name[0] : "?", { fill: C.night, style: "big", anchor: "middle" })}`) +
      text(words, y + size * 0.82, n(size * Math.min(1, (phone ? 24 : 11.5) / name.length)), name, { style: "strong" }) +
      text(end, y + size * 0.82, size, `${share >= 10 ? Math.round(share) : +share.toFixed(1)}%`, { fill: color, style: "strong", anchor: "end" }) +
      `<rect x="${words}" y="${bar}" width="${long}" height="9" rx="4.5" fill="#1b2740"/><clipPath id="b${i}"><rect x="${words}" y="${bar}" width="${n(full)}" height="9" rx="4.5"/></clipPath><g clip-path="url(#b${i})"><rect x="${words}" y="${bar}" width="${n(full)}" height="9" fill="${color}"/><rect class="glint" style="animation-delay:${n(i * 0.35)}s" x="${words}" y="${bar}" width="70" height="9" fill="url(#glare)"/></g>`
    );
  });
  return svg(
    W, H,
    `Languages I use most: ${shown.map(({ name, share }) => `${name} ${Math.round(share)}%`).join(", ")}`,
    `.orbit{animation:orbit 26s linear infinite}@keyframes orbit{to{transform:rotate(360deg)}}.glint{transform:translateX(-80px);animation:glint 6s ease-in-out infinite}@keyframes glint{0%,30%{transform:translateX(-80px)}75%,100%{transform:translateX(${phone ? 600 : 260}px)}}`,
    `<defs><g id="dust" fill="none">${dust.join("")}</g><g id="rocks">${rocks.join("")}</g><clipPath id="behind"><rect x="${cx - wide}" y="${cy - wide}" width="${wide * 2}" height="${wide}"/></clipPath><clipPath id="front"><rect x="${cx - wide}" y="${cy}" width="${wide * 2}" height="${wide}"/></clipPath><clipPath id="ball"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath><radialGradient id="air"><stop offset=".62" stop-color="#3fd6d0" stop-opacity=".36"/><stop offset="1" stop-color="#3fd6d0" stop-opacity="0"/></radialGradient><linearGradient id="glare"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>` +
      card(0, 0, W, H) + sky(W, H, 50) + half(false) +
      `<circle cx="${cx}" cy="${cy}" r="${n(r * 1.42)}" fill="url(#air)"/>` +
      // The planet in the film is 148 of 280 wide. A little bigger here, so its edge is clean
      `<image clip-path="url(#ball)" x="${n(cx - (r * 280) / 146)}" y="${n(cy - (r * 210) / 146)}" width="${n((r * 560) / 146)}" height="${n((r * 420) / 146)}" href="${film("planet3")}"/>` +
      half(true) + list.join(""),
  );
}

/** The next goal after `value`. */
const goal = (value, steps) => steps.find((step) => step > value) ?? Math.ceil((value + 1) / 100) * 100;

/** Records as planets, each with its own film. The bar is full when the next goal is reached. */
export function records(s, phone) {
  const list = [
    { value: s.best, label: "on the best day", sign: "zap", colour: "#ff8a4c", steps: [10, 25, 50, 75, 100] },
    { value: s.active, label: s.active === 1 ? "active day" : "active days", sign: "calendar", colour: "#efcf9f", steps: [30, 60, 100, 150, 200, 300, 365, 500, 750, 1000] },
    { value: s.pulls, label: s.pulls === 1 ? "pull request" : "pull requests", sign: "pull", colour: "#6da8ff", steps: [5, 10, 25, 50, 100, 200, 500] },
    { value: s.languages, label: s.languages === 1 ? "language" : "languages", sign: "code", colour: "#4fd3cf", steps: [3, 5, 10, 15, 20, 30] },
    { value: s.years, label: s.years === 1 ? "year on GitHub" : "years on GitHub", sign: "clock", colour: "#b9c8e6", steps: [1, 2, 3, 5, 10, 15, 20] },
  ];
  const [W, H] = phone ? [720, 1216] : [1200, 348];
  const spot = (i) => (phone ? [[190, 134], [530, 134], [190, 524], [530, 524], [360, 914]][i] : [120 + i * 240, 108]);
  // The films are 280 by 210
  const w = phone ? 330 : 238;
  const h = w * 0.75;
  const planets = list.map(({ value, label, sign, colour, steps }, i) => {
    const [x, y] = spot(i);
    const next = goal(value, steps);
    const down = y + (phone ? 160 : 124);
    const long = phone ? 180 : 132;
    const under = down + (phone ? 60 : 50);
    const badge = w * 0.098;
    return (
      `<image x="${x - w / 2}" y="${n(y - h / 2)}" width="${w}" height="${n(h)}" mask="url(#m${i})" href="${film(`planet${i}`)}"/>` +
      `<mask id="m${i}"><ellipse cx="${x}" cy="${y}" rx="${w / 2}" ry="${n(h / 2)}" fill="url(#edge)"/></mask>` +
      `<g class="sign" style="animation-delay:${-i * 0.9}s"><circle cx="${x}" cy="${y}" r="${n(badge * 1.7)}" fill="url(#shade)"/><circle cx="${x}" cy="${y}" r="${n(badge)}" fill="#070b14" fill-opacity=".62" stroke="#fff" stroke-opacity=".75" stroke-width="1.6"/>${icon(x, y, badge * 1.16, sign, "#fff")}</g>` +
      text(x, down, phone ? 58 : 46, value.toLocaleString("en"), { style: "big", anchor: "middle", tight: -0.02 }) +
      text(x, down + (phone ? 38 : 31), phone ? 28 : 22, label, { style: "strong", anchor: "middle" }) +
      `<rect x="${x - long / 2}" y="${under}" width="${long}" height="6" rx="3" fill="${C.line}"/><rect x="${x - long / 2}" y="${under}" width="${n(Math.max(6, (long * value) / next))}" height="6" rx="3" fill="${colour}"/>` +
      text(x, under + (phone ? 40 : 32), phone ? 24 : 18, `next goal: ${next.toLocaleString("en")}`, { fill: C.soft, anchor: "middle" })
    );
  });
  return svg(
    W, H,
    list.map(({ value, label }) => `${value} ${label}`).join(", "),
    `.sign{animation:sign 4.5s ease-in-out infinite}@keyframes sign{50%{transform:translateY(-3px)}}`,
    `<defs><radialGradient id="edge"><stop offset=".86" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient><radialGradient id="shade"><stop offset=".4" stop-color="#02040a" stop-opacity=".6"/><stop offset="1" stop-color="#02040a" stop-opacity="0"/></radialGradient></defs>${card(0, 0, W, H)}${planets.join("")}`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const numbers = sum(await load());
  console.log(numbers);
  mkdirSync(images, { recursive: true });
  for (const [name, draw] of Object.entries({ stats, languages, streak, records })) {
    writeFileSync(join(images, `${name}.svg`), draw(numbers, false));
    writeFileSync(join(images, `${name}-phone.svg`), draw(numbers, true));
  }
}
