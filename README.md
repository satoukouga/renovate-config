# renovate-config

Shared [Renovate](https://docs.renovatebot.com/) preset for satoukouga's repositories.

## Use

In a repository's `.github/renovate.jsonc`:

```jsonc
{
  "$schema": "https://docs.renovatebot.com/renovate-schema.json",
  "extends": ["github>satoukouga/renovate-config"],
  // The branch Renovate's pull requests target.
  "baseBranchPatterns": ["dev"]
}
```

Settings in the repository are applied on top of the preset; lists such as `packageRules` and `customManagers` are added to the preset's.

## What the preset sets

* `config:recommended`, the Dependency Dashboard, and GitHub Actions pinned to commit digests.
* Conventional Commits with the `deps` scope: `chore(deps): update ...`.
* A review request to `satoukouga` on every pull request; nothing merges automatically.
* No release younger than 24 hours, the same as pnpm's and Bun's `minimumReleaseAge`. Images from registries other than Docker Hub are exempt: they report no release time, so the wait would never end.
* No hourly limit, and at most 20 open pull requests per repository (security updates are not counted).
* A lockfile refresh every Monday before 9am (Asia/Tokyo), and OSV advisories as well as GitHub's.
* Versions annotated with `# renovate: datasource=<ds> depName=<name>` in workflows and actions.
* pnpm in `package.json`'s `packageManager` and in `mise.toml` as one update.

## Changing the preset

Renovate reads `default.json` from this repository's default branch, so a change reaches every repository on its next run. Change it through a pull request. The `CI` workflow:

* checks the preset with `renovate-config-validator --strict --no-global`;
* runs Renovate on the files in `test/fixtures` with the changed preset and checks that the annotated versions are still extracted (`test/extract.test.mjs`).

Both use the RE2 regex engine, as hosted Renovate does. To run the test locally, with the Renovate version from `.github/workflows/ci.yml`:

```sh
RENOVATE_VERSION=45.11.2 node --test
```
