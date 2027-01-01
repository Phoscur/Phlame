import { parseArgs } from 'node:util';
import {
  best,
  birth,
  buildingFaster,
  buildListOf,
  doctrines,
  formatBuildList,
  goals,
  officers,
  openings,
  parseBuildList,
  play,
  replays,
  searchedResult,
  startOfTheGame,
  type Amounts,
  type Doctrine,
  type Officer,
  type Orbit,
  withDoctrine,
  withOfficer,
} from '../strategies/strategies';

const { values: flags } = parseArgs({
  options: {
    start: { type: 'string', default: 'game' },
    ends: { type: 'string', default: '50,200,1000' },
    goal: { type: 'string', default: 'produced' },
    faster: { type: 'string', default: '1' },
    width: { type: 'string', default: '16' },
    officers: { type: 'string' },
    doctrines: { type: 'boolean', default: false },
    doctrine: { type: 'string', default: 'none' },
    orbit: { type: 'string' },
    play: { type: 'string' },
    vs: { type: 'string' },
  },
});

/** `game` as the game starts, `500` for as much of each, `500,500,0` for metal, crystal, liquid */
const parseStart = (spec: string): Amounts => {
  if (spec === 'game') return startOfTheGame;
  const [metal = NaN, crystal = metal, liquid = metal] = spec.split(',').map(Number);
  if (![metal, crystal, liquid].every(Number.isFinite)) throw new Error(`Unknown start: ${spec}`);
  return [metal, crystal, liquid];
};
const start = parseStart(flags.start);
const startLabel = `start ${start.join('/')}`;
const ends = flags.ends.split(',').map(Number);
const width = Number(flags.width);
const goal = goals[flags.goal as keyof typeof goals];
if (!goal) throw new Error(`Unknown goal: ${flags.goal} (have: ${Object.keys(goals).join(', ')})`);

if (!doctrines.includes(flags.doctrine as Doctrine)) {
  throw new Error(`Unknown doctrine: ${flags.doctrine} (have: ${doctrines.join(', ')})`);
}
const doctrine = flags.doctrine as Doctrine;

const parseOrbit = (spec?: string): Orbit | undefined => {
  if (!spec) return undefined;
  const [periodRaw, ampRaw] = spec.split(',');
  return { period: Number(periodRaw), amplitude: ampRaw ? Number(ampRaw) : 0.5 };
};
const orbit = parseOrbit(flags.orbit);
const orbitLabel = orbit ? `, orbit ${orbit.period}t ±${Math.round(orbit.amplitude * 100)}%` : '';

const baseRules = buildingFaster(Number(flags.faster));
const rules = withDoctrine(doctrine, baseRules);

const formatAmounts = ([m, c, l]: Amounts) =>
  `M ${Math.round(m)}, C ${Math.round(c)}, L ${Math.round(l)}`;

if (flags.play) {
  runMatch(flags.play, flags.vs);
  process.exit();
}

if (flags.officers) {
  compareOfficers(Number(flags.officers) / 100);
  process.exit();
}

if (flags.doctrines) {
  compareDoctrines();
  process.exit();
}

const positions = openings(birth(start), Math.max(...ends), goal, width, rules, orbit);
const champions = ends.map((end) => best(positions, end, goal, rules, orbit));
const scores = champions.map((champion, i) =>
  goal(play(start, buildListOf(champion), ends[i]!, rules, orbit)),
);

console.log(
  `${startLabel}, goal ${flags.goal}, doctrine ${doctrine}, builds ${flags.faster}x as fast${orbitLabel}, width ${width}, ${positions.length} positions\n` +
    'M metal, C crystal, L liquid, S solar. A list judged later than its end plays on as well as it can.\n',
);
for (const [i, champion] of champions.entries()) {
  const list = buildListOf(champion);
  const shares = ends.map((end, j) => {
    const score =
      end > ends[i]!
        ? goal(
            play(
              start,
              buildListOf(
                best(openings(champion, end, goal, width, rules, orbit), end, goal, rules, orbit),
              ),
              end,
              rules,
              orbit,
            ),
          )
        : goal(play(start, list, end, rules, orbit));
    return `${((100 * score) / scores[j]!).toFixed(1)}% at ${end}`;
  });
  console.log(`best for ${ends[i]}: ${Math.round(scores[i]!)}  [${shares.join(', ')}]`);
  console.log(`  ${list.length} builds: ${formatBuildList(list)}\n`);
}

function compareOfficers(share: number) {
  const picks = Object.keys(officers) as Officer[];
  const made = [undefined, ...picks].map((officer) => {
    const chosen = officer ? withOfficer(officer, share, baseRules) : baseRules;
    const played = openings(birth(start), Math.max(...ends), goal, width, chosen, orbit);
    const results = ends.map((end) => {
      const list = buildListOf(best(played, end, goal, chosen, orbit));
      return {
        score: goal(play(start, list, end, chosen, orbit)),
        list: formatBuildList(list),
      };
    });
    return { officer: officer ?? 'none', results };
  });
  console.log(
    `${startLabel}, goal ${flags.goal}, officers add ${flags.officers}%${orbitLabel}, width ${width}`,
  );
  for (const { officer, results } of made) {
    const shares = results.map(({ score }, i) => {
      const most = Math.max(...made.map((other) => other.results[i]!.score));
      return `${((100 * score) / most).toFixed(1)}%`.padStart(8);
    });
    console.log(officer.padEnd(8) + shares.join(''));
    for (const { list } of results) console.log(`           ${list}`);
  }
}

function compareDoctrines() {
  const made = doctrines.map((pick) => {
    const chosen = withDoctrine(pick, baseRules);
    const played = openings(birth(start), Math.max(...ends), goal, width, chosen, orbit);
    const results = ends.map((end) => {
      const winner = best(played, end, goal, chosen, orbit);
      const list = buildListOf(winner);
      const score = goal(play(start, list, end, chosen, orbit));
      const expected = goal(searchedResult(winner, end, chosen, orbit));
      if (Math.abs(score - expected) > 0.001 || !(orbit || replays(start, list, end, chosen))) {
        throw new Error(`${pick} at ${end}: the search says ${expected}, played it is ${score}`);
      }
      return { score, list: formatBuildList(list) };
    });
    return { doctrine: pick, results };
  });
  console.log(`${startLabel}, goal ${flags.goal}, doctrines${orbitLabel}, width ${width}`);
  console.log('doctrine'.padEnd(14) + ends.map((e) => `at ${e}`.padStart(10)).join(''));
  for (const { doctrine: pick, results } of made) {
    const shares = results.map(({ score }, i) => {
      const most = Math.max(...made.map((other) => other.results[i]!.score));
      return `${((100 * score) / most).toFixed(1)}%`.padStart(10);
    });
    console.log(pick.padEnd(14) + shares.join(''));
    for (const [i, { list, score }] of results.entries()) {
      console.log(`  @${String(ends[i]).padEnd(4)} (${Math.round(score)}): ${list}`);
    }
  }
}

function runMatch(listSpec: string, opponentSpec?: string) {
  const playerList = parseBuildList(listSpec);
  const opponentList = opponentSpec ? parseBuildList(opponentSpec) : undefined;
  console.log(`match: ${startLabel}, goal ${flags.goal}, doctrine ${doctrine}${orbitLabel}`);
  for (const end of ends) {
    const result = play(start, playerList, end, rules, orbit);
    const score = goal(result);
    console.log(
      `\n@ tick ${end} — you (${formatBuildList(playerList)}): ${Math.round(score)} [${formatAmounts(result.produced)}]`,
    );
    if (opponentList) {
      const opp = play(start, opponentList, end, rules, orbit);
      const oppScore = goal(opp);
      const ratio = oppScore > 0 ? ((100 * score) / oppScore).toFixed(1) : 'n/a';
      const verdict = score > oppScore ? 'YOU WIN' : score < oppScore ? 'BENCHMARK WINS' : 'DRAW';
      console.log(
        `           vs (${formatBuildList(opponentList)}): ${Math.round(oppScore)} [${formatAmounts(opp.produced)}]  → ${ratio}% (${verdict})`,
      );
    }
  }
}
