import { parseArgs } from 'node:util';
import {
  best,
  birth,
  buildingFaster,
  buildListOf,
  goals,
  officers,
  openings,
  play,
  type Amounts,
  type Buildable,
  type Officer,
  withOfficer,
} from '../strategies/strategies';

const { values: flags } = parseArgs({
  options: {
    start: { type: 'string', default: '500' },
    ends: { type: 'string', default: '50,200,1000' },
    goal: { type: 'string', default: 'produced' },
    faster: { type: 'string', default: '1' },
    width: { type: 'string', default: '16' },
    officers: { type: 'string' },
  },
});

const each = Number(flags.start);
const start: Amounts = [each, each, each];
const ends = flags.ends.split(',').map(Number);
const width = Number(flags.width);
const rules = buildingFaster(Number(flags.faster));
const goal = goals[flags.goal as keyof typeof goals];
if (!goal) throw new Error(`Unknown goal: ${flags.goal} (have: ${Object.keys(goals).join(', ')})`);

const letters: Record<Buildable, string> = {
  'mine-metallic': 'M',
  'mine-crystalline': 'C',
  'mine-liquid': 'L',
  'power-solar': 'S',
};

if (flags.officers) {
  compareOfficers(Number(flags.officers) / 100);
  process.exit();
}

const positions = openings(birth(start), Math.max(...ends), goal, width, rules);
const champions = ends.map((end) => best(positions, end, goal, rules));
const scores = champions.map((champion, i) =>
  goal(play(start, buildListOf(champion), ends[i]!, rules)),
);

console.log(
  `start ${each} of each, goal ${flags.goal}, builds ${flags.faster}x as fast, width ${width}, ${positions.length} positions\n` +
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
              buildListOf(best(openings(champion, end, goal, width, rules), end, goal, rules)),
              end,
              rules,
            ),
          )
        : goal(play(start, list, end, rules));
    return `${((100 * score) / scores[j]!).toFixed(1)}% at ${end}`;
  });
  console.log(`best for ${ends[i]}: ${Math.round(scores[i]!)}  [${shares.join(', ')}]`);
  console.log(`  ${list.length} builds: ${list.map((type) => letters[type]).join('')}\n`);
}

/** each officer with the best list for it, at every end, as a share of the best officer there */
function compareOfficers(share: number) {
  const picks = Object.keys(officers) as Officer[];
  const made = [undefined, ...picks].map((officer) => {
    const chosen = officer ? withOfficer(officer, share) : rules;
    const played = openings(birth(start), Math.max(...ends), goal, width, chosen);
    const results = ends.map((end) => {
      const list = buildListOf(best(played, end, goal, chosen));
      return {
        score: goal(play(start, list, end, chosen)),
        list: list.map((type) => letters[type]).join(''),
      };
    });
    return { officer: officer ?? 'none', results };
  });
  console.log(
    `start ${each} of each, goal ${flags.goal}, officers add ${flags.officers}%, width ${width}`,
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
