# Releasing

nitro-expo uses [changesets](https://github.com/changesets/changesets). The four published packages
(`nitro-expo`, `@nitro-expo/expo`, `@nitro-expo/expo-modules-core`, `@nitro-expo/react-native`) always share
one version, because `nitro-expo setup` installs the stand-ins at the same version as `nitro-expo`.

## In a pull request

Every pull request that changes a package adds a changeset:

```bash
bun changeset
```

Pick the bump (patch for fixes, minor for new modules or features, major for breaking changes) and write one
or two sentences for users; they end up in the changelog. A pull request that needs no release (docs, CI,
example app) adds an empty one with `bun changeset --empty`. CI checks that every pull request has one.

## Publishing

Nothing is published by hand. On every push to `main`, the [Release workflow](.github/workflows/release.yml):

1. if there are pending changesets, opens or updates a **"chore: version packages"** pull request that bumps
   the versions, writes the changelogs and updates the lockfiles;
2. when that pull request is merged, publishes the new versions to npm, with provenance, and tags the release.

To release, merge the version pull request.

## Beta and release candidates

The repository is in **beta** pre-release mode (`.changeset/pre.json`): versions look like `0.1.0-beta.0`,
`0.1.0-beta.1`... and are published under the `beta` npm tag, so `npm install nitro-expo` does not pick them
up; `npm install nitro-expo@beta` does.

| Goal | Command (commit the result in a pull request) |
|---|---|
| Move from beta to release candidates | `bun changeset pre exit && bun changeset pre enter rc` → next versions `0.1.0-rc.0`, tag `rc` |
| Publish a stable release | `bun changeset pre exit` → next version `0.1.0`, tag `latest` |
| Start the next beta cycle | `bun changeset pre enter beta` |

Pre-release versions are cumulative: each merged version pull request publishes the next `-beta.N` with every
changeset since the cycle started, and the stable release that ends the cycle gets one combined changelog entry.

## One-time npm setup

1. Create the `nitro-expo` organization on npm (it owns the `@nitro-expo` scope) and add the maintainers.
2. The first publication needs a token: add an npm automation token as the `NPM_TOKEN` repository secret,
   merge the first version pull request, then check the four packages on npmjs.com.
3. For each package, configure **trusted publishing** on npmjs.com (GitHub Actions, repository
   `huextrat/nitro-expo`, workflow `release.yml`), then delete the `NPM_TOKEN` secret. Later releases
   authenticate with the workflow's OIDC token and carry provenance.

## Supporting a new Expo SDK

A new Expo SDK major is a minor release of nitro-expo while it is 0.x (a major one after 1.0): bump
`expo-modules-core-native` in `packages/nitro-expo/package.json`, update `compatibility.json` (`expoSdk`,
`expoModulesCore`, the module versions), follow "Upgrade to a new Expo release" in
[CONTRIBUTING.md](CONTRIBUTING.md), and add a changeset that names the SDK. The weekly
[Expo drift](.github/workflows/expo-drift.yml) workflow builds the example against the newest releases of the
supported SDK and opens an issue when they break the layer.
