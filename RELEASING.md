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
or two sentences for users; they end up in the changelog. CI checks that every pull request changing
`packages/` has one; other pull requests (docs, CI, example app) need none.

## Publishing

Nothing is published by hand (see [How publishing is set up](#how-publishing-is-set-up)). On every push to
`main`, the [Release workflow](.github/workflows/release.yml):

1. if there are pending changesets, opens or updates a **"chore: version packages"** pull request that bumps
   the versions, writes the changelogs and updates the lockfiles;
2. when that pull request is merged, publishes the new versions to npm through trusted publishing (no npm
   token), tags them and creates the GitHub releases.

To release, merge the version pull request.

## Betas and release candidates

Releases are stable by default: a merged version pull request publishes `0.1.1`, `0.2.0`... under the
`latest` npm tag. To try changes before a stable release, enter pre-release mode in a pull request:

| Goal | Command (commit the result in a pull request) |
|---|---|
| Start a beta cycle | `bun changeset pre enter beta` → next versions like `0.2.0-beta.0`, tag `beta` |
| Move from beta to release candidates | `bun changeset pre exit && bun changeset pre enter rc` → `0.2.0-rc.0`, tag `rc` |
| End the cycle with a stable release | `bun changeset pre exit` → `0.2.0`, tag `latest` |

While the repository is in pre-release mode (`.changeset/pre.json`), each merged version pull request publishes
the next `-beta.N` under the `beta` tag, and `latest` stays on the last stable version: `npm install nitro-expo`
gets the stable one, `npm install nitro-expo@beta` the newest beta. Pre-release versions are cumulative: the
stable release that ends the cycle gets one combined changelog entry, built from the changesets kept in
`.changeset/pre/`.

## How publishing is set up

Nothing is published by hand, and no token is stored anywhere:

- **Version pull requests** are opened by the repository's release GitHub App (`nitro-expo-release`), so CI runs
  on them like on any other pull request; GitHub does not run workflows on pull requests opened with
  `GITHUB_TOKEN`. The App can only write contents and pull requests, on this repository. The workflow reads its
  Client ID from the `RELEASE_APP_CLIENT_ID` variable and its private key from the `RELEASE_APP_PRIVATE_KEY`
  secret: to rotate the key, generate a new one in the App's settings and replace the secret.
- **npm publishing** uses trusted publishing: each of the four packages trusts `release.yml` in
  `huextrat/nitro-expo`, and the workflow authenticates with GitHub's OIDC token. npm adds a provenance
  statement to every version once the repository is public.
- **Every package refuses tokens** (Settings → Publishing access: "Require two-factor authentication and
  disallow bypass 2fa tokens"). Trusted publishing is not affected; a maintainer can still change dist-tags
  from their machine, with 2FA.

**Adding a package** to the release: npm only accepts a trusted publisher for a package that already exists, so
publish its first version from your machine (`npm login`, then `npm publish --access public` in its folder),
then run `npm trust github <name> --repo huextrat/nitro-expo --file release.yml --allow-publish -y` shortly
before the next release (a trusted publisher that has not published within two days expires), set the same
publishing access, and add it to the `fixed` group in `.changeset/config.json`.

## Supporting a new NitroUI release

Follow "Upgrade to a new NitroUI release" in [CONTRIBUTING.md](CONTRIBUTING.md), add a changeset that names the
NitroUI version, and add it to the README's [Versions](README.md#versions) table, in the row of the release
that will ship it.

## Supporting a new Expo SDK

A new Expo SDK major is a minor release of nitro-expo while it is 0.x (a major one after 1.0): bump
`expo-modules-core-native` in `packages/nitro-expo/package.json`, update `compatibility.json` (`expoSdk`,
`expoModulesCore`, the module versions), follow "Upgrade to a new Expo release" in
[CONTRIBUTING.md](CONTRIBUTING.md), add a changeset that names the SDK, and update the README's
[Versions](README.md#versions) table. The weekly [Expo drift](.github/workflows/expo-drift.yml) workflow builds
the example against the newest releases of the supported SDK and opens an issue when they break the layer.
