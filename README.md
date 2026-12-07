# resolve-sibling-bin

Get the path of a command shipped by a package installed in the folder next to yours. It reads that package's `package.json` `bin` field and returns an absolute file path. Synchronous, no dependencies, Node.js 0.8 and later.

```bash
npm install resolve-sibling-bin
```

## Usage

Given this layout, where `my-tool` wants to run the command of `other-tool`:

```text
node_modules/
  my-tool/        index.js
  other-tool/     package.json  { "name": "other-tool", "bin": "cli.js" }
                  cli.js
```

```js
// node_modules/my-tool/index.js (an ES module)
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import resolveSiblingBin from 'resolve-sibling-bin';

const from = path.dirname(fileURLToPath(import.meta.url)); // my-tool's package folder
const bin = resolveSiblingBin(from, 'other-tool'); // /.../node_modules/other-tool/cli.js

spawn(process.execPath, [bin, '--version'], { stdio: 'inherit' });
```

`from` must be your package's own folder (the one with its `package.json`). If your file is in a subfolder such as `dist/cjs`, go up to the package folder first. In CommonJS that folder is `__dirname` plus the same number of `..`.

Running the file with `process.execPath` works for JavaScript bins and does not rely on shebangs or `.cmd` shims. A bin that is not a JavaScript file must be run another way.

## API

`resolveSiblingBin(from, name, binName?)` returns the absolute path of the bin file.

- `from`: your package's folder.
- `name`: the sibling's folder name, next to `from`.
- `binName`: the command. Leave it out to use the sibling's package name without its scope, then its folder name. A `bin` that is a single string has one command, named after the package, and is returned when `binName` is left out.

The returned path is an existing file. A `bin` target written to lead outside the sibling folder is rejected; a symlink inside the folder that points elsewhere is accepted.

## Errors

| `err.code` | Meaning |
| --- | --- |
| `SIBLING_NOT_FOUND` | There is no `package.json` in the sibling folder. The message names the sibling and the folder. |
| `BIN_NOT_FOUND` | The sibling has no `bin` or not that command (the message lists the commands it has), or the command's target is outside the sibling folder or is not a file (the message gives the path). |

A `package.json` that cannot be read or parsed throws the underlying error.

## Why only the sibling folder

The only place searched is `path.join(path.dirname(from), name)`. There is no `node_modules` walk, so you get the copy installed beside you or an error, never a different copy found higher up or nested elsewhere.

The consequence: this does not find a dependency that your package manager placed somewhere else, such as nested in your own `node_modules` after a version conflict, or in a layout without flat sibling folders (Yarn Plug'n'Play). For a scoped package, "the folder next to yours" is inside your scope folder. Use a full module resolver if you need those cases.

## Documentation

[API Docs](https://kmalakoff.github.io/resolve-sibling-bin/) · [Issues](https://github.com/kmalakoff/resolve-sibling-bin/issues) · MIT License
