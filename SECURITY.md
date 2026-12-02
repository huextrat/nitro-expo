# Security

## Reporting a vulnerability

Please do not open a public issue. Report it privately through
[GitHub's security advisories](https://github.com/huextrat/nitro-expo/security/advisories/new), with the
affected version and the steps to reproduce.

## Supported versions

Fixes go into the latest release only (currently the `0.1.0` betas).

## Scope

nitro-expo builds Expo's and NitroUI's published code unchanged. A vulnerability in an Expo module, in
expo-modules-core or in NitroUI belongs to those projects; report it to them. Reports about nitro-expo's own
code are welcome: the host, the `setup` and `link` commands, the stand-in packages and the patches it applies.

Releases are published from GitHub Actions through npm trusted publishing, with no npm token stored
anywhere.
