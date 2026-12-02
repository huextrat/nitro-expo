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

Apart from the very first version (see [One-time npm setup](#one-time-npm-setup)), nothing is published by
hand. On every push to `main`, the [Release workflow](.github/workflows/release.yml):

1. if there are pending changesets, opens or updates a **"chore: version packages"** pull request that bumps
   the versions, writes the changelogs and updates the lockfiles;
2. when that pull request is merged, publishes the new versions to npm through trusted publishing (no npm
   token), with provenance, and tags the release.

To release, merge the version pull request.

## Beta and release candidates

The repository is in **beta** pre-release mode (`.changeset/pre.json`): versions look like `0.1.0-beta.0`,
`0.1.0-beta.1`...

Which npm tag a pre-release gets depends on whether a stable version exists (changesets' rule, not ours):

- **Before the first stable release** (now), every version of the packages is a beta, so changesets publishes
  each new beta under `latest` and leaves `beta` alone: `npm install nitro-expo` gets the newest beta. The docs
  therefore use `bunx nitro-expo setup`, without a tag. Do not add a `beta` tag by hand: nothing would move it.
- **Once a stable version exists**, pre-releases go to the `beta` (or `rc`) tag and `latest` stays on the
  stable version: `npm install nitro-expo@beta` gets the newest beta.

| Goal | Command (commit the result in a pull request) |
|---|---|
| Move from beta to release candidates | `bun changeset pre exit && bun changeset pre enter rc` → next versions `0.1.0-rc.0`, tag `rc` |
| Publish a stable release | `bun changeset pre exit` → next version `0.1.0`, tag `latest` |
| Start the next beta cycle | `bun changeset pre enter beta` |

Pre-release versions are cumulative: each merged version pull request publishes the next `-beta.N` with every
changeset since the cycle started, and the stable release that ends the cycle gets one combined changelog entry.

## One-time GitHub setup

The Release workflow opens the version pull request with a small GitHub App, so CI runs on it like on any
other pull request (GitHub does not run workflows on pull requests opened with `GITHUB_TOKEN`).

1. Create a GitHub App (Settings → Developer settings → GitHub Apps → New GitHub App): homepage
   `https://github.com/huextrat/nitro-expo`, webhook off, repository permissions **Contents: Read and write**
   and **Pull requests: Read and write**, installable only on this account.
2. Generate a private key, then install the App on this repository only.
3. In the repository settings (Secrets and variables → Actions): variable `RELEASE_APP_CLIENT_ID` = the App's
   Client ID, secret `RELEASE_APP_PRIVATE_KEY` = the content of the private key file.

## One-time npm setup

Releases use npm **trusted publishing**: the Release workflow authenticates with GitHub's OIDC token, so no
npm token is stored anywhere, and every version gets a provenance statement. npm only lets you configure a
trusted publisher on a package that already exists, so the very first version is published by hand.

1. **Create the `nitro-expo` organization** on npmjs.com (it owns the `@nitro-expo` scope), with 2FA on your
   account.
2. **Publish the first version from your machine.** Merge the first "chore: version packages" pull request:
   the Release workflow then fails to publish (no trusted publisher yet), which is expected this once. Then:

   ```bash
   git pull
   npm login
   bun run release
   git push --follow-tags
   ```

   `bun run release` publishes the four packages (under `latest`, as they have no stable version yet) and
   creates the git tags.
3. **Add the trusted publisher** for each of the four packages, either on npmjs.com (package → Settings →
   Trusted publishing → GitHub Actions: repository `huextrat/nitro-expo`, workflow `release.yml`, allow
   `npm publish`) or with npm 11.15 or later:

   ```bash
   for p in nitro-expo @nitro-expo/expo @nitro-expo/expo-modules-core @nitro-expo/react-native; do
     npm trust github "$p" --repo huextrat/nitro-expo --file release.yml --allow-publish -y
   done
   ```

   Do this when the next release is ready: a new trusted publisher expires if it has not published within
   two days. New configurations default to staged publishing only, hence `--allow-publish`, because
   `changeset publish` runs `npm publish`.
4. **Lock publishing down**: once a release has gone through the workflow, set each package's Settings →
   Publishing access to "Require two-factor authentication and disallow tokens". Trusted publishing is not
   affected.

Do not create long-lived npm tokens for CI: npm removes direct publishing with granular tokens in January 2027.

## Supporting a new Expo SDK

A new Expo SDK major is a minor release of nitro-expo while it is 0.x (a major one after 1.0): bump
`expo-modules-core-native` in `packages/nitro-expo/package.json`, update `compatibility.json` (`expoSdk`,
`expoModulesCore`, the module versions), follow "Upgrade to a new Expo release" in
[CONTRIBUTING.md](CONTRIBUTING.md), and add a changeset that names the SDK. The weekly
[Expo drift](.github/workflows/expo-drift.yml) workflow builds the example against the newest releases of the
supported SDK and opens an issue when they break the layer.
