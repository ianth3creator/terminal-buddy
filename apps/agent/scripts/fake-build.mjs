#!/usr/bin/env node
// A pretend Android build for testing and demos: Gradle-style output, a live progress bar,
// a warning, then a pass or a failure.
//   node scripts/fake-build.mjs [--fail] [--seconds 30]
const fail = process.argv.includes("--fail");
const secIdx = process.argv.indexOf("--seconds");
const total = Number(secIdx > -1 ? process.argv[secIdx + 1] : 30) * 1000;

const c = { dim: (s) => `\x1b[2m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m`, yellow: (s) => `\x1b[33m${s}\x1b[0m`, red: (s) => `\x1b[31m${s}\x1b[0m` };
const tasks = [
  "preBuild", "mergeReleaseResources", "processReleaseManifest", "compileReleaseKotlin",
  "bundleReleaseJsAndAssets", "mergeReleaseAssets", "checkReleaseDuplicateClasses", "packageRelease",
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bar = (p) => {
  const n = Math.round(p * 20);
  return `<${"=".repeat(n)}${"-".repeat(20 - n)}> ${Math.round(p * 100)}% EXECUTING`;
};

console.log(c.dim("> Configure project :app"));
const per = total / tasks.length;
for (let i = 0; i < tasks.length; i++) {
  const task = tasks[i];
  console.log(c.dim(`> Task :app:${task}`));
  if (task === "compileReleaseKotlin") console.log(c.yellow("w: Parameter 'ctx' is never used"));
  if (task === "bundleReleaseJsAndAssets") console.log("Bundled 1,842 modules in 41.2s");
  if (fail && task === "checkReleaseDuplicateClasses") {
    await sleep(per / 2);
    console.log(c.red("FAILURE: Build failed with an exception."));
    console.log(c.red("* What went wrong:"));
    console.log("Execution failed for task ':app:checkReleaseDuplicateClasses'.");
    console.log("Duplicate class com.google.android.gms.internal.common.zzf found in modules play-services-basement-18.1.0 and play-services-base-17.6.0");
    console.log(c.dim(`BUILD FAILED in ${Math.round((total * 0.85) / 1000)}s`));
    process.exit(1);
  }
  // Redraw a progress bar on one line, the way Gradle does.
  const steps = 6;
  for (let s = 1; s <= steps; s++) {
    await sleep(per / steps);
    process.stdout.write(`\r${bar((i + s / steps) / tasks.length)}`);
  }
  process.stdout.write("\r\x1b[K");
}
console.log(c.green(`BUILD SUCCESSFUL in ${Math.round(total / 1000)}s`));
console.log(c.green("✔ Build finished. Artifact: app-release.aab (38.4 MB)"));
