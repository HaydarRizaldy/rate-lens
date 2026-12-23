// Runs the TypeScript engine over the fixture scenarios and writes the results for
// scripts/crosscheck.py to compare against its own independent implementation.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { runBatch, runCheck, runLens2, type BatchInput, type CheckInput, type Deal, type Lens2Settings, type Quote } from "../src/engine/index.ts";

const read = <T,>(f: string) => JSON.parse(readFileSync(f, "utf8")) as T;

const scenarios = read<(CheckInput & { name: string })[]>("tests/fixtures/scenarios.json");
const results = scenarios.map(({ name, ...input }) => ({ name, result: runCheck(input) }));
writeFileSync("tests/fixtures/engine-results.json", JSON.stringify(results, null, 1));
console.log(`engine ran ${results.length} scenarios`);

type Lens2Scenario = { name: string; quote: Quote; creatorId: string; deals: Deal[]; settings?: Partial<Lens2Settings> };
if (existsSync("tests/fixtures/lens2-scenarios.json")) {
  const lens2 = read<Lens2Scenario[]>("tests/fixtures/lens2-scenarios.json").map(({ name, ...input }) => ({ name, result: runLens2(input) }));
  writeFileSync("tests/fixtures/lens2-results.json", JSON.stringify(lens2, null, 1));
  console.log(`engine ran ${lens2.length} lens 2 scenarios`);
}

if (existsSync("tests/fixtures/batch-scenarios.json")) {
  const batch = read<(BatchInput & { name: string })[]>("tests/fixtures/batch-scenarios.json").map(({ name, ...input }) => {
    const r = runBatch(input);
    if (!r.ok) return { name, result: { ok: false, errors: r.errors } };
    return {
      name,
      result: {
        ok: true,
        ignoredPosts: r.ignoredPosts,
        rows: r.rows.map((row) => ({
          rank: row.rank,
          creatorId: row.creatorId,
          valueScore: row.check.valueScore,
          usedCount: row.check.reach.usedIds.length,
          p50Views: row.check.reach.views?.p50 ?? null,
          lens1: [row.check.lens1.verdict, row.check.lens1.lean],
          lens2: row.lens2.verdict.verdict,
          ownFlag: row.lens2.ownHistory?.flag ?? null,
          peerCount: row.lens2.peerCount,
        })),
        calibration: r.calibration,
      },
    };
  });
  writeFileSync("tests/fixtures/batch-results.json", JSON.stringify(batch, null, 1));
  console.log(`engine ran ${batch.length} batch scenarios`);
}
