import fs from 'fs';
import path from 'path';

export type ResolveErrorCode = 'SIBLING_NOT_FOUND' | 'BIN_NOT_FOUND';

export interface ResolveError extends Error {
  code: ResolveErrorCode;
}

function createError(code: ResolveErrorCode, message: string): ResolveError {
  const err = new Error(message) as ResolveError;
  err.code = code;
  return err;
}

function isFileInside(folder: string, target: string): boolean {
  const relative = path.relative(folder, target);
  // an absolute result is another Windows drive; path.isAbsolute does not exist on Node 0.8
  if (relative.split(path.sep)[0] === '..' || path.resolve(relative) === relative) return false;
  return fs.existsSync(target) && fs.statSync(target).isFile();
}

// biome-ignore lint/suspicious/noPrototypeBuiltins: Object.hasOwn does not exist before Node 16.9
const has = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

/**
 * Resolve a bin of a package installed in the folder next to the caller's package.
 *
 * @param from The caller's own package folder.
 * @param name The sibling's folder name.
 * @param binName The command; defaults to the sibling's unscoped package name, then its folder name.
 * @returns The absolute path of the bin file.
 */
export default function resolveSiblingBin(from: string, name: string, binName?: string): string {
  const parent = path.dirname(path.resolve(from));
  const sibling = path.join(parent, name);
  const packagePath = path.join(sibling, 'package.json');
  if (!fs.existsSync(packagePath)) throw createError('SIBLING_NOT_FOUND', `resolve-sibling-bin: sibling "${name}" not found: no package.json in ${sibling}`);

  const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  const folderName = path.basename(sibling);
  // npm names the command of a string "bin" after the package, without its scope
  const packageName: string = (pkg.name || folderName).replace(/^@[^/]*\//, '');

  let bins: { [command: string]: string } = {};
  if (typeof pkg.bin === 'string') bins[packageName] = pkg.bin;
  else if (pkg.bin) bins = pkg.bin;

  // a string "bin" is keyed by the package name, so an omitted binName always finds it
  const candidates = binName ? [binName] : [packageName, folderName];

  for (let i = 0; i < candidates.length; i++) {
    if (!has(bins, candidates[i])) continue;
    const target = path.join(sibling, bins[candidates[i]]);
    if (!isFileInside(sibling, target)) throw createError('BIN_NOT_FOUND', `resolve-sibling-bin: sibling "${name}" command "${candidates[i]}" is not a file in its folder: ${target}`);
    return target;
  }

  const commands = Object.keys(bins);
  throw createError('BIN_NOT_FOUND', `resolve-sibling-bin: sibling "${name}" has no command "${binName || packageName}". Commands: ${commands.length ? commands.join(', ') : 'none'}`);
}
