# Changelog

All notable changes to resolve-sibling-bin are documented here.

## [0.1.0] - 2026-12-06

### Added

- `resolveSiblingBin(from, name, binName?)` returns the absolute path of a bin of the package
  in the folder next to `from`, read from its `package.json`. Failures carry `err.code`
  `SIBLING_NOT_FOUND` or `BIN_NOT_FOUND`. A command whose target is outside the sibling folder or
  is not an existing file is `BIN_NOT_FOUND`.
