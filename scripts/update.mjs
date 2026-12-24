// Draws the two pictures with live numbers. GitHub runs it every day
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
const HOLE = `data:image/webp;base64,${readFileSync(join(here, "hole.webp")).toString("base64")}`;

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
      repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) {
        nodes { languages(first: 20) { nodes { name } } }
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
  return {
    joined,
    counts,
    pulls: search.issueCount,
    languages: new Set(user.repositories.nodes.flatMap((repo) => repo.languages.nodes.map(({ name }) => name))).size,
  };
}

/** The numbers both pictures show. */
export function sum({ joined, counts, pulls, languages }) {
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
  return {
    joined,
    total: counts.reduce((all, { contributionCount }) => all + contributionCount, 0),
    current,
    since: current ? counts[last - current + 1].date : null,
    longest: longest.length,
    from: counts[Math.max(0, longest.end - longest.length + 1)].date,
    to: counts[longest.end].date,
    best: best.contributionCount,
    active: counts.filter(({ contributionCount }) => contributionCount).length,
    pulls,
    languages,
    years: Math.floor((Date.now() - joined) / 31557600000),
  };
}

/** The current streak inside the black hole, the other two numbers beside it. */
export function streak(s, phone) {
  const [W, H] = phone ? [720, 640] : [1200, 372];
  // Centre and width of the picture of the hole, which is 760 by 420
  const [x, y, w] = phone ? [360, 205, 700] : [600, 160, 610];
  const h = (w * 420) / 760;
  const total = s.total.toLocaleString("en");
  const month = s.joined.toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });
  const side = (cx, cy, number, label, when) =>
    text(cx, cy, 60, number, { style: "big", anchor: "middle", tight: -0.02 }) +
    text(cx, cy + 42, 25, label, { style: "strong", anchor: "middle" }) +
    text(cx, cy + 75, 21, when, { fill: C.soft, anchor: "middle" });
  const [a, b, sideY] = phone ? [190, 530, 520] : [168, 1032, 160];
  const under = phone ? 400 : 318;
  return svg(
    W, H,
    `${total} contributions, current streak ${days(s.current)}, longest streak ${days(s.longest)}`,
    `.hole{mix-blend-mode:screen;animation:breathe 6s ease-in-out infinite}@keyframes breathe{50%{opacity:.78}}`,
    `<defs><clipPath id="card"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="22"/></clipPath><radialGradient id="fade"><stop offset=".45" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient><mask id="soft"><ellipse cx="${x}" cy="${y}" rx="${n(w * 0.5)}" ry="${n(h * 0.52)}" fill="url(#fade)"/></mask></defs>` +
      `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="22" fill="${C.card}" stroke="${C.line}" stroke-width="2"/>` +
      `<g clip-path="url(#card)"><circle cx="${x}" cy="${y}" r="${n(w * 0.142)}" fill="#02040a"/>` +
      `<g mask="url(#soft)"><image class="hole" x="${x - w / 2}" y="${n(y - h / 2)}" width="${w}" height="${n(h)}" href="${HOLE}"/></g></g>` +
      text(x, y + w * 0.012, w * (s.current > 99 ? 0.095 : 0.12), s.current, { style: "big", anchor: "middle", tight: -0.03 }) +
      text(x, under, phone ? 32 : 27, s.current === 1 ? "day in a row" : "days in a row", { style: "strong", anchor: "middle" }) +
      (s.since ? text(x, under + 31, 21, `since ${day(s.since)}`, { fill: C.soft, anchor: "middle" }) : "") +
      side(a, sideY, total, "contributions", `since ${month}`) +
      side(b, sideY, days(s.longest), "longest streak", s.from === s.to ? day(s.to) : `${day(s.from)} to ${day(s.to)}`),
  );
}

const PLANETS = [
  { dark: "#5b1f0c", main: "#e8703a", light: "#ffc59f" },
  { dark: "#6e4a35", main: "#e9c3a2", light: "#fff4e8" },
  { dark: "#15335f", main: "#5f9dff", light: "#d5e6ff" },
  { dark: "#0e3b4a", main: "#3fa6bf", light: "#c9f3fb" },
  { dark: "#26324b", main: "#92a5c6", light: "#eef4ff" },
];
/** The next goal after `value`. */
const goal = (value, steps) => steps.find((step) => step > value) ?? Math.ceil((value + 1) / 100) * 100;

/** Records as planets. The line around each one closes when the next goal is reached. */
export function records(s, phone) {
  const list = [
    { value: s.best, label: "on the best day", steps: [10, 25, 50, 75, 100] },
    { value: s.active, label: "active days", steps: [30, 60, 100, 150, 200, 300, 365, 500, 750, 1000] },
    { value: s.pulls, label: "pull requests", steps: [5, 10, 25, 50, 100, 200, 500] },
    { value: s.languages, label: "languages", steps: [3, 5, 10, 15, 20, 30] },
    { value: s.years, label: s.years === 1 ? "year on GitHub" : "years on GitHub", steps: [1, 2, 3, 5, 10, 15, 20] },
  ];
  const [W, H] = phone ? [720, 1052] : [1200, 332];
  const spot = (i) => (phone ? [[190, 116], [530, 116], [190, 460], [530, 460], [360, 804]][i] : [120 + i * 240, 116]);
  const r = phone ? 72 : 62;
  const planets = list.map(({ value, label, steps }, i) => {
    const [x, y] = spot(i);
    const { dark, main, light } = PLANETS[i];
    const next = goal(value, steps);
    const R = r + 16;
    const round = 2 * Math.PI * R;
    const turn = 4 * r;
    const bands = [[-0.62, 0.2], [-0.2, 0.13], [0.16, 0.24], [0.62, 0.16]]
      .map(([b, h], k) => `<rect x="${x - r * 1.2}" y="${n(y + (b - h / 2) * r)}" width="${r * 2.4}" height="${n(h * r)}" fill="${(k + i) % 2 ? dark : light}" opacity=".24"/>`)
      .join("");
    // One strip of clouds and spots, drawn twice, slides past: the planet turns
    const land = (dx) =>
      [[-0.7, -0.45, 0.8, 0.13], [0.5, -0.12, 1.1, 0.17], [2.1, -0.52, 0.7, 0.1], [1.5, 0.32, 0.9, 0.15], [-0.4, 0.42, 0.75, 0.12], [2.8, 0.06, 0.6, 0.2], [0.6, 0.7, 0.6, 0.09]]
        .map(([a, b, w, h], k) =>
          `<ellipse cx="${n(x + dx + a * r)}" cy="${n(y + b * r)}" rx="${n(w * r * 0.55)}" ry="${n(h * r)}" fill="${(k + i) % 2 ? light : dark}" opacity="${k % 3 ? 0.4 : 0.55}"/>`)
        .join("");
    const saturn = i === 1 || i === 4;
    const belt = (half) =>
      saturn
        ? `<path d="M${x - r * 1.42} ${y}A${n(r * 1.42)} ${n(r * 0.3)} 0 0 ${half} ${x + r * 1.42} ${y}" transform="rotate(-18 ${x} ${y})" fill="none" stroke="${light}" stroke-opacity=".7" stroke-width="${n(r * 0.11)}"/>`
        : "";
    return (
      `<defs><clipPath id="c${i}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath><radialGradient id="s${i}" cx=".32" cy=".28" r=".85"><stop stop-color="#fff" stop-opacity=".5"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="#02040a" stop-opacity=".12"/><stop offset="1" stop-color="#02040a" stop-opacity=".88"/></radialGradient></defs>` +
      belt(1) +
      `<g clip-path="url(#c${i})"><circle cx="${x}" cy="${y}" r="${r}" fill="${main}"/><g transform="rotate(-14 ${x} ${y})">${bands}<g class="spin" style="--turn:${-turn}px;animation-duration:${16 + i * 5}s">${land(0)}${land(turn)}</g></g><circle cx="${x}" cy="${y}" r="${r}" fill="url(#s${i})"/></g>` +
      belt(0) +
      `<circle cx="${x}" cy="${y}" r="${R}" fill="none" stroke="${C.line}" stroke-width="3"/>` +
      `<circle cx="${x}" cy="${y}" r="${R}" fill="none" stroke="${main}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${n((round * value) / next)} ${n(round)}" transform="rotate(-90 ${x} ${y})"/>` +
      text(x, y + R + 54, phone ? 54 : 46, value.toLocaleString("en"), { style: "big", anchor: "middle", tight: -0.02 }) +
      text(x, y + R + (phone ? 90 : 84), phone ? 27 : 22, label, { style: "strong", anchor: "middle" }) +
      text(x, y + R + (phone ? 122 : 111), phone ? 23 : 18, `next goal: ${next}`, { fill: C.soft, anchor: "middle" })
    );
  });
  return svg(
    W, H,
    list.map(({ value, label }) => `${value} ${label}`).join(", "),
    `.spin{animation:spin 20s linear infinite}@keyframes spin{to{transform:translateX(var(--turn))}}`,
    `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="22" fill="${C.card}" stroke="${C.line}" stroke-width="2"/>${planets.join("")}`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const numbers = sum(await load());
  console.log(numbers);
  mkdirSync(images, { recursive: true });
  for (const [name, draw] of Object.entries({ streak, records })) {
    writeFileSync(join(images, `${name}.svg`), draw(numbers, false));
    writeFileSync(join(images, `${name}-phone.svg`), draw(numbers, true));
  }
}
