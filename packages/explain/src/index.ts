/**
 * Built-in error explainer: plain-English reasons and fixes for common build failures.
 * Rules run on the laptop over the end of a failed run's log. No network, no AI.
 */

export type Explanation = {
  title: string;
  body: string;
  fix: string;
  fixCommand?: string;
  /** Shown small under the card, e.g. "Built-in rule · npm dependency conflict". */
  source: string;
};

type Rule = {
  id: string;
  name: string;
  test: RegExp;
  explain: (m: RegExpMatchArray, log: string) => Omit<Explanation, "source">;
};

const rules: Rule[] = [
  {
    id: "gradle-duplicate-class",
    name: "Gradle duplicate class",
    test: /Duplicate class ([\w.$]+) found in modules ([\w.-]+?)(?:-(\d[\w.]*))?(?: \(.*?\))? and ([\w.-]+?)(?:-(\d[\w.]*))?[\s(]/,
    explain: (m) => ({
      title: "The same library is included twice",
      body: `Two dependencies bring in different versions of the same code (${m[2]} and ${m[4]}), so Gradle finds ${m[1]?.split(".").slice(-2).join(".")} twice and stops.`,
      fix: "In an Expo or React Native app, let Expo line up the versions, then re-run:",
      fixCommand: "npx expo install --fix",
    }),
  },
  {
    id: "gradle-sdk-location",
    name: "Android SDK not found",
    test: /SDK location not found|ANDROID_(SDK_ROOT|HOME) .*(not set|invalid)/i,
    explain: () => ({
      title: "Gradle can't find the Android SDK",
      body: "The build doesn't know where Android Studio installed the SDK.",
      fix: "Set ANDROID_HOME to your SDK folder (often %LOCALAPPDATA%\\Android\\Sdk on Windows), or add sdk.dir to android/local.properties.",
    }),
  },
  {
    id: "java-version",
    name: "Wrong Java version",
    test: /Unsupported class file major version (\d+)|requires Java (\d+)|Android Gradle plugin requires Java (\d+)|invalid source release: (\d+)/i,
    explain: (m) => {
      const need = m[2] || m[3] || m[4];
      return {
        title: "This build needs a different Java version",
        body: need ? `The Android build needs Java ${need}, but a different version is active.` : "Gradle was started with a Java version it doesn't support.",
        fix: "Install the JDK it asks for (Java 17 is the usual one for React Native) and point JAVA_HOME at it, then re-run.",
      };
    },
  },
  {
    id: "npm-eresolve",
    name: "npm dependency conflict",
    test: /npm (ERR!|error) (code )?ERESOLVE|Could not resolve dependency|conflicting peer dependency/i,
    explain: () => ({
      title: "npm found packages that need conflicting versions",
      body: "Two packages ask for different versions of the same peer dependency, so npm refused to install.",
      fix: "Update the package that's out of date, or install with relaxed peer checks:",
      fixCommand: "npm install --legacy-peer-deps",
    }),
  },
  {
    id: "npm-missing-script",
    name: "npm missing script",
    test: /npm (ERR!|error) Missing script: "?([\w:-]+)"?/i,
    explain: (m) => ({
      title: `There's no "${m[2]}" script in package.json`,
      body: `npm looked for a script called "${m[2]}" and didn't find one in this folder's package.json.`,
      fix: "Check the script name, or that you're in the right folder. List the scripts with:",
      fixCommand: "npm run",
    }),
  },
  {
    id: "npm-enoent-package-json",
    name: "No package.json",
    test: /ENOENT.*package\.json|Could not read package\.json/i,
    explain: () => ({
      title: "This folder has no package.json",
      body: "The command ran in a folder that isn't a Node project.",
      fix: "Run it from your project folder, or pass the folder to Terminal Buddy with --cwd.",
    }),
  },
  {
    id: "module-not-found-node",
    name: "Missing Node module",
    test: /Cannot find module '([^']+)'|Error: Cannot find package '([^']+)'|Module not found: (?:Error: )?Can't resolve '([^']+)'|Unable to resolve module ([^\s]+)/,
    explain: (m) => {
      const name = m[1] || m[2] || m[3] || m[4] || "a module";
      const local = name.startsWith(".") || name.startsWith("/");
      return {
        title: local ? `A file import points to "${name}", which doesn't exist` : `The package "${name}" isn't installed`,
        body: local
          ? "An import path is wrong or the file was moved or renamed."
          : "The code imports a package that isn't in node_modules. It may be missing from package.json, or dependencies weren't installed.",
        fix: local ? "Fix the import path in the file named just above the error." : "Install it, then re-run:",
        fixCommand: local ? undefined : `npm install ${name.split("/").slice(0, name.startsWith("@") ? 2 : 1).join("/")}`,
      };
    },
  },
  {
    id: "ts-errors",
    name: "TypeScript errors",
    test: /error TS(\d+):\s*(.+)/,
    explain: (m, log) => {
      const count = (log.match(/error TS\d+:/g) ?? []).length;
      const where = log.match(/([\w./\\-]+\.tsx?)[:(](\d+)/);
      return {
        title: count > 1 ? `${count} TypeScript errors` : "A TypeScript error",
        body: `${where ? `In ${where[1]} line ${where[2]}: ` : ""}${m[2]!.trim()}`,
        fix: "Fix the type error in that file. Run the type checker on its own to see every error:",
        fixCommand: "npx tsc --noEmit",
      };
    },
  },
  {
    id: "heap-oom",
    name: "Out of memory",
    test: /JavaScript heap out of memory|Allocation failed - JavaScript heap|java\.lang\.OutOfMemoryError|Expiring Daemon because JVM heap space is exhausted/i,
    explain: (m) => {
      const java = /java|JVM/i.test(m[0]);
      return {
        title: "The build ran out of memory",
        body: java ? "Gradle's Java process used up the memory it was given." : "Node used up the memory it's allowed by default.",
        fix: java
          ? "Give Gradle more memory: in android/gradle.properties set org.gradle.jvmargs=-Xmx4g, then re-run."
          : "Give Node more memory for this run (PowerShell: $env:NODE_OPTIONS=\"--max-old-space-size=4096\"), then re-run.",
        fixCommand: java ? undefined : "NODE_OPTIONS=--max-old-space-size=4096",
      };
    },
  },
  {
    id: "port-in-use",
    name: "Port already in use",
    test: /EADDRINUSE.*?:(\d+)|address already in use.*?:(\d+)|Port (\d+) is (already )?in use/i,
    explain: (m) => {
      const port = m[1] || m[2] || m[3];
      return {
        title: `Port ${port ?? ""} is already in use`.replace("  ", " "),
        body: "Another program, often an earlier dev server still running, is already listening on that port.",
        fix: "Close the other server, or start this one on a different port.",
        fixCommand: port ? (process.platform === "win32" ? `netstat -ano | findstr :${port}` : `lsof -i :${port}`) : undefined,
      };
    },
  },
  {
    id: "command-not-found",
    name: "Command not found",
    test: /'([^']+)' is not recognized as an internal or external command|(?:^|\s)([\w.-]+): command not found|The term '([^']+)' is not recognized/m,
    explain: (m) => {
      const cmd = m[1] || m[2] || m[3] || "That command";
      return {
        title: `"${cmd}" isn't installed or isn't on PATH`,
        body: "The shell couldn't find a program with that name.",
        fix: `Install ${cmd} (or add it to PATH), then open a new terminal and re-run. For npm tools, npx ${cmd} often works without installing.`,
      };
    },
  },
  {
    id: "eacces",
    name: "Permission denied",
    test: /EACCES|EPERM: operation not permitted|Permission denied/i,
    explain: () => ({
      title: "Permission denied",
      body: "The build tried to write or delete a file it isn't allowed to touch. On Windows this is often a file that another program (an editor, antivirus, a running dev server) has open.",
      fix: "Close programs using the project folder and re-run. Avoid running npm as administrator for one-off fixes.",
    }),
  },
  {
    id: "enospc",
    name: "Disk full / file watchers",
    test: /ENOSPC/,
    explain: (_m, log) => ({
      title: /watch/i.test(log) ? "Too many files to watch" : "The disk is full",
      body: /watch/i.test(log)
        ? "The system's limit on watched files was reached."
        : "There's no space left on the drive the build writes to.",
      fix: /watch/i.test(log) ? "Raise the file watcher limit, or exclude big folders from watching." : "Free up disk space (clearing caches such as ~/.gradle/caches helps), then re-run.",
    }),
  },
  {
    id: "eas-auth",
    name: "EAS not logged in",
    test: /(An Expo user account is required|You are not logged in|Not logged in).*?/i,
    explain: () => ({
      title: "EAS needs you to log in",
      body: "The build service doesn't know which Expo account to use.",
      fix: "Log in on the laptop, then re-run:",
      fixCommand: "npx eas login",
    }),
  },
  {
    id: "network",
    name: "Network problem",
    // Case-sensitive on purpose: "ModuleNotFoundError" must not look like ENOTFOUND.
    test: /\b(?:ETIMEDOUT|ECONNRESET|ENOTFOUND|EAI_AGAIN)\b|getaddrinfo|[Nn]etwork (?:error|timeout)|Could not GET .*Received status code 5\d\d/,
    explain: () => ({
      title: "A download failed",
      body: "The build couldn't reach a server it needed (a package registry or a Maven repository). The connection dropped or timed out.",
      fix: "Check the laptop's internet connection and re-run. A flaky connection often works on the second try.",
    }),
  },
  {
    id: "python-module",
    name: "Missing Python module",
    test: /ModuleNotFoundError: No module named '([^']+)'/,
    explain: (m) => ({
      title: `The Python module "${m[1]}" isn't installed`,
      body: "The script imports a module that isn't installed in the active Python environment.",
      fix: "Install it (in the right virtual environment), then re-run:",
      fixCommand: `pip install ${m[1]!.split(".")[0]}`,
    }),
  },
  {
    id: "test-failures",
    name: "Failing tests",
    test: /Tests?:\s+(\d+) failed|(\d+) failing\b|FAIL\s+[\w./\\-]+\.(test|spec)\.\w+/,
    explain: (m, log) => {
      const n = m[1] || m[2];
      const file = log.match(/FAIL\s+([\w./\\-]+\.(?:test|spec)\.\w+)/);
      return {
        title: n ? `${n} test${n === "1" ? "" : "s"} failed` : "Tests failed",
        body: file ? `The first failing file is ${file[1]}.` : "The test runner reported failures.",
        fix: "Open the full log to see each failed expectation, fix the code or the test, then re-run.",
      };
    },
  },
];

/** Explain a failed run from its output lines. Looks at the end of the log, where errors are. */
export function explain(lines: string[]): Explanation | null {
  const tail = lines.slice(-250).join("\n");
  for (const rule of rules) {
    const m = tail.match(rule.test);
    if (m) return { ...rule.explain(m, tail), source: `Built-in rule · ${rule.name}` };
  }
  return null;
}

export const ruleCount = rules.length;
