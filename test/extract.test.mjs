// Runs Renovate on the fixture files with the working tree's default.json as their config and
// checks what the preset's annotation manager extracts. The validator only checks that the regex
// compiles; this checks that it still finds the versions the repositories annotate.
//
// Run: node --test
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

const root = join(import.meta.dirname, "..");
// The Renovate version the validators run, pinned once in the workflow (Renovate updates it).
const version = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8").match(
  /^\s*RENOVATE_VERSION:\s*(\S+)\s*$/m,
)?.[1];
let repo;
let packageFiles;
let logs;

before(() => {
  assert.ok(version, "no RENOVATE_VERSION in .github/workflows/ci.yml");
  repo = mkdtempSync(join(tmpdir(), "renovate-extract-"));
  cpSync(join(import.meta.dirname, "fixtures"), repo, { recursive: true });
  cpSync(join(root, "default.json"), join(repo, "renovate.json"));
  // The local platform lists files with git; staged files are enough, so no commit is made.
  execFileSync("git", ["init", "--quiet"], { cwd: repo });
  execFileSync("git", ["add", "--all"], { cwd: repo });

  const report = join(repo, "report.json");
  const output = execFileSync(
    "pnpm",
    [
      "dlx",
      // re2's install script builds the engine hosted Renovate uses. Without it Renovate falls
      // back to JavaScript RegExp, which accepts patterns RE2 rejects.
      "--allow-build=re2",
      "--package",
      `renovate@${version}`,
      "renovate",
      "--platform=local",
      "--dry-run=extract",
      "--report-type=file",
      `--report-path=${report}`,
    ],
    {
      cwd: repo,
      encoding: "utf8",
      env: { ...process.env, LOG_LEVEL: "debug", LOG_FORMAT: "json" },
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  logs = output
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line));
  packageFiles = JSON.parse(readFileSync(report, "utf8")).repositories.local.packageFiles;
});

after(() => {
  if (repo) rmSync(repo, { recursive: true, force: true });
});

test("Renovate uses RE2, as hosted Renovate does", () => {
  const fallback = logs.filter((entry) => /RE2/.test(entry.msg ?? "") && entry.level >= 40);
  assert.deepEqual(fallback, []);
  assert.ok(
    logs.some((entry) => /RE2 regex engine/.test(entry.msg ?? "") && entry.level < 40),
    "no log line says Renovate uses RE2",
  );
});

test("annotated versions in workflows and actions are extracted", () => {
  const extracted = (packageFiles.regex ?? [])
    .map(({ packageFile, deps }) => ({
      packageFile,
      deps: deps.map(({ depName, currentValue, datasource, versioning, extractVersion }) =>
        Object.fromEntries(
          Object.entries({ depName, currentValue, datasource, versioning, extractVersion }).filter(
            ([, value]) => value !== undefined,
          ),
        ),
      ),
    }))
    .sort((a, b) => a.packageFile.localeCompare(b.packageFile));

  assert.deepEqual(extracted, [
    {
      packageFile: ".github/actions/mise/action.yaml",
      deps: [
        {
          depName: "jdx/mise",
          currentValue: "2026.12.0",
          datasource: "github-releases",
          extractVersion: "^v(?<version>.+)$",
        },
      ],
    },
    {
      packageFile: ".github/workflows/ci.yml",
      deps: [
        { depName: "renovate", currentValue: "45.11.2", datasource: "npm" },
        { depName: "pnpm", currentValue: "12.23.0", datasource: "npm", versioning: "semver" },
        // An image reference is read as its tag, with or without a registry.
        { depName: "postgres", currentValue: "18.7-alpine", datasource: "docker" },
        { depName: "ghcr.io/example/app", currentValue: "1.2.3", datasource: "docker" },
      ],
    },
  ]);
});
