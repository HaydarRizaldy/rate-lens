// Runs the TypeScript engine over tests/fixtures/scenarios.json and writes the
// results for scripts/crosscheck.py to compare against its own implementation.
import { readFileSync, writeFileSync } from "node:fs";
import { runCheck, type CheckInput } from "../src/engine/index.ts";

const scenarios = JSON.parse(readFileSync("tests/fixtures/scenarios.json", "utf8")) as (CheckInput & { name: string })[];
const results = scenarios.map(({ name, ...input }) => ({ name, result: runCheck(input) }));
writeFileSync("tests/fixtures/engine-results.json", JSON.stringify(results, null, 1));
console.log(`engine ran ${results.length} scenarios`);
