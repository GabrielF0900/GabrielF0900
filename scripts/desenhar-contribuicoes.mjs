/**
 * Desenha as contribuições do último ano como um céu de estrelas,
 * que um buraco negro atravessa e engole. Depois da passagem, as estrelas voltam.
 *
 * Uso: GITHUB_TOKEN=... node scripts/desenhar-contribuicoes.mjs <usuario> <pasta-de-saida>
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const HEIGHT = 380;
const CELL = 29;
const GRID_TOP = 74;
const HOLE_MARGIN = 260;

/** No celular, só os meses mais recentes cabem com estrelas de tamanho legível. */
const DRAWINGS = [
  { file: "contribuicoes.svg", width: 1692, weekCount: 53, cycleSeconds: 20, note: "" },
  {
    file: "contribuicoes-celular.svg",
    width: 820,
    weekCount: 25,
    cycleSeconds: 13,
    note: "Acima, os últimos 6 meses",
  },
];

/** O desenho abre com o buraco negro já em cena, nesta fração da travessia. */
const OPENING_AT = 0.27;

/** Fração do ciclo em que a estrela é engolida, e em que ela volta a brilhar. */
const SWALLOWED_AT = 50;
const RETURNS_AT = 82;

const STAR_BY_LEVEL = {
  NONE: { radius: 2.2, color: "#5b75b5" },
  FIRST_QUARTILE: { radius: 4.6, color: "#6f9dff" },
  SECOND_QUARTILE: { radius: 6.2, color: "#a9d4ff" },
  THIRD_QUARTILE: { radius: 7.8, color: "#ffe3c4" },
  FOURTH_QUARTILE: { radius: 9.6, color: "#ffb070" },
};

const QUERY = `query ($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { weekday contributionLevel } }
      }
    }
  }
}`;

async function fetchCalendar(login, token) {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables: { login } }),
  });
  const body = await response.json();
  const calendar = body.data?.user?.contributionsCollection.contributionCalendar;

  if (!response.ok || !calendar) {
    throw new Error(`Não foi possível ler as contribuições: ${JSON.stringify(body.errors ?? body)}`);
  }
  return calendar;
}

const rowY = (weekday) => GRID_TOP + weekday * CELL;
const CENTER_Y = rowY(3);

/** Cada linha cai em direção ao centro, de onde vem a gravidade. */
function rowKeyframes(weekday) {
  const fall = CENTER_Y - rowY(weekday);
  return `@keyframes queda${weekday}{
0%,${SWALLOWED_AT - 7}%{transform:none;opacity:1}
${SWALLOWED_AT - 2}%{transform:translate(14px,${fall * 0.45}px) scale(1.5,.6);opacity:1}
${SWALLOWED_AT}%,${RETURNS_AT}%{transform:translate(34px,${fall}px) scale(.1);opacity:0}
${RETURNS_AT + 0.1}%{transform:scale(.1);opacity:0}
${RETURNS_AT + 9}%,100%{transform:none;opacity:1}}
.l${weekday}{animation-name:queda${weekday}}`;
}

function drawWeeks(weeks, { width, cycleSeconds }) {
  const left = (width - (weeks.length - 1) * CELL) / 2;
  const travel = width + 2 * HOLE_MARGIN;

  return weeks
    .map((week, index) => {
      const x = left + index * CELL;
      const arrival = ((x + HOLE_MARGIN) / travel) * cycleSeconds;
      const delay = arrival - (SWALLOWED_AT / 100 + OPENING_AT + 1) * cycleSeconds;
      const stars = week.contributionDays.map(({ weekday, contributionLevel }) => {
        const { radius, color } = STAR_BY_LEVEL[contributionLevel];
        const motion = contributionLevel === "NONE" ? "" : ` class="e l${weekday}"`;
        return `<circle${motion} cx="${x}" cy="${rowY(weekday)}" r="${radius}" fill="${color}"/>`;
      });
      return `<g style="--atraso:${delay.toFixed(2)}s">${stars.join("")}</g>`;
    })
    .join("\n");
}

const BLACK_HOLE = `<g class="buraco"><g transform="translate(0 ${CENTER_Y}) rotate(-12)">
<circle r="150" fill="url(#brilho)"/>
<path d="M-128 0A128 30 0 0 1 128 0" fill="none" stroke="url(#disco)" stroke-width="13"/>
<circle r="45" fill="none" stroke="url(#disco)" stroke-width="13"/>
<circle r="39" fill="#010106" stroke="#fff1dc" stroke-width="2"/>
<path d="M-128 0A128 30 0 0 0 128 0" fill="none" stroke="url(#disco)" stroke-width="15"/>
<path d="M-112 3A112 21 0 0 0 112 3" fill="none" stroke="#ffe9c9" stroke-opacity=".75" stroke-width="2.5"/>
</g></g>`;

function drawSky({ totalContributions, weeks }, drawing) {
  const { width, weekCount, cycleSeconds, note } = drawing;
  const total = totalContributions.toLocaleString("pt-BR");
  const textLeft = width > 1000 ? 92 : 62;
  const noteLine = note ? `<tspan x="${textLeft}" dy="34" font-size="25">${note}</tspan>` : "";
  const title = `${total} contribuições no último ano`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${HEIGHT}" width="${width}" height="${HEIGHT}" role="img" aria-label="${title}">
<title>${title}</title>
<defs>
<clipPath id="borda"><rect width="${width}" height="${HEIGHT}" rx="30"/></clipPath>
<linearGradient id="ceu" x2="1" y2="1"><stop stop-color="#0a1535"/><stop offset=".55" stop-color="#050a18"/><stop offset="1" stop-color="#12082b"/></linearGradient>
<linearGradient id="disco"><stop stop-color="#e0661a" stop-opacity="0"/><stop offset=".28" stop-color="#ffd9a0"/><stop offset=".55" stop-color="#ffab4d"/><stop offset="1" stop-color="#d9560f" stop-opacity="0"/></linearGradient>
<radialGradient id="brilho"><stop offset=".25" stop-color="#ff9a3d" stop-opacity=".42"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient>
</defs>
<style>
.e{transform-box:fill-box;transform-origin:center;animation-duration:${cycleSeconds}s;animation-timing-function:ease-in;animation-iteration-count:infinite;animation-delay:var(--atraso)}
${[0, 1, 2, 3, 4, 5, 6].map(rowKeyframes).join("\n")}
.buraco{animation:viagem ${cycleSeconds}s linear ${-OPENING_AT * cycleSeconds}s infinite}
@keyframes viagem{from{transform:translateX(${-HOLE_MARGIN}px)}to{transform:translateX(${width + HOLE_MARGIN}px)}}
@media(prefers-reduced-motion:reduce){.e{animation:none}.buraco{display:none}}
</style>
<g clip-path="url(#borda)">
<rect width="${width}" height="${HEIGHT}" fill="url(#ceu)"/>
${drawWeeks(weeks.slice(-weekCount), drawing)}
${BLACK_HOLE}
</g>
<text x="${textLeft}" y="${note ? HEIGHT - 60 : HEIGHT - 44}" font-family="Manrope,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif" font-size="30" fill="#c5d2ec"><tspan fill="#fff" font-weight="600">${total}</tspan> contribuições no último ano${noteLine}</text>
<rect x="1" y="1" width="${width - 2}" height="${HEIGHT - 2}" rx="29" fill="none" stroke="#bed4ff" stroke-opacity=".2" stroke-width="2"/>
</svg>
`;
}

async function main() {
  const [login, folder] = process.argv.slice(2);
  const token = process.env.GITHUB_TOKEN;

  if (!login || !folder || !token) {
    throw new Error("Informe o usuário, a pasta de saída e a variável GITHUB_TOKEN.");
  }
  const calendar = await fetchCalendar(login, token);
  await mkdir(folder, { recursive: true });
  await Promise.all(
    DRAWINGS.map((drawing) => writeFile(join(folder, drawing.file), drawSky(calendar, drawing))),
  );
}

await main();
