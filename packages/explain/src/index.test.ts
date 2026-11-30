import assert from "node:assert/strict";
import { explain, ruleCount } from "./index.js";

const cases: [string, string[]][] = [
  ["Gradle duplicate class", [
    "Execution failed for task ':app:checkReleaseDuplicateClasses'.",
    "Duplicate class com.google.android.gms.internal.common.zzf found in modules play-services-basement-18.1.0 and play-services-base-17.6.0 (x)",
  ]],
  ["npm dependency conflict", ["npm ERR! code ERESOLVE", "npm ERR! ERESOLVE unable to resolve dependency tree"]],
  ["npm missing script", ['npm error Missing script: "biuld"']],
  ["Missing Node module", ["Error: Cannot find module 'left-pad'"]],
  ["TypeScript errors", ["src/app.ts(12,5): error TS2322: Type 'string' is not assignable to type 'number'.", "src/b.ts(1,1): error TS2304: Cannot find name 'x'."]],
  ["Out of memory", ["FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory"]],
  ["Port already in use", ["Error: listen EADDRINUSE: address already in use :::3000"]],
  ["Command not found", ["'eas' is not recognized as an internal or external command,"]],
  ["Wrong Java version", ["Android Gradle plugin requires Java 17 to run. You are currently using Java 11."]],
  ["Missing Python module", ["ModuleNotFoundError: No module named 'requests'"]],
  ["Failing tests", ["Tests:       2 failed, 40 passed, 42 total"]],
];

for (const [name, lines] of cases) {
  const e = explain(lines);
  assert.ok(e, `${name}: no explanation`);
  assert.equal(e.source, `Built-in rule · ${name}`, `${name}: matched ${e.source}`);
}
assert.equal(explain(["all good", "Done in 3s"]), null);
console.log(`explain: ${cases.length} cases pass (${ruleCount} rules)`);
