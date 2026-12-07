import assert from 'assert';
import fs from 'fs';
import { safeRmSync } from 'fs-remove-compat';
import mkdirp from 'mkdirp-classic';
import path from 'path';
import resolveSiblingBin from 'resolve-sibling-bin';
import url from 'url';

const __dirname = path.dirname(typeof __filename !== 'undefined' ? __filename : url.fileURLToPath(import.meta.url));
const TEST_DIR = path.join(__dirname, '..', '..', '.tmp', `unit-${process.pid}`);
const PACKAGES = path.join(TEST_DIR, 'packages');
const FROM = path.join(PACKAGES, 'caller');

function writeFile(file: string, contents: string): void {
  mkdirp.sync(path.dirname(file));
  fs.writeFileSync(file, contents, 'utf8');
}

function writePackage(folder: string, pkg: object, files: string[] = []): void {
  writeFile(path.join(folder, 'package.json'), JSON.stringify(pkg));
  for (let i = 0; i < files.length; i++) writeFile(path.join(folder, files[i]), '');
}

function assertThrows(fn: () => void, code: string, parts: string[]): void {
  let error: (Error & { code?: string }) | undefined;
  try {
    fn();
  } catch (err) {
    error = err as Error & { code?: string };
  }
  assert.ok(error, 'expected an error');
  assert.equal(error.code, code);
  for (let i = 0; i < parts.length; i++) assert.ok(error.message.indexOf(parts[i]) >= 0, `${error.message} should include ${parts[i]}`);
}

describe('resolve-sibling-bin', () => {
  before(() => {
    writePackage(FROM, { name: 'caller' });
    writePackage(path.join(PACKAGES, 'string-bin'), { name: 'string-bin', bin: './cli.js' }, ['cli.js']);
    writePackage(path.join(PACKAGES, 'object-bin'), { name: 'object-bin', bin: { 'object-bin': 'bin/main.js', other: './bin/other.js' } }, ['bin/main.js', 'bin/other.js']);
    writePackage(path.join(PACKAGES, 'folder-string'), { name: 'package-string', bin: 'cli.js' }, ['cli.js']);
    writePackage(path.join(PACKAGES, 'folder-object'), { name: 'package-object', bin: { 'package-object': 'by-package.js', 'folder-object': 'by-folder.js' } }, ['by-package.js', 'by-folder.js']);
    writePackage(path.join(PACKAGES, 'folder-only'), { name: 'unlisted', bin: { 'folder-only': 'by-folder.js' } }, ['by-folder.js']);
    writePackage(path.join(PACKAGES, 'unnamed'), { bin: 'cli.js' }, ['cli.js']);
    writePackage(path.join(PACKAGES, 'scoped-string'), { name: '@scope/tool', bin: 'cli.js' }, ['cli.js']);
    writePackage(path.join(PACKAGES, 'scoped-object'), { name: '@scope/tool', bin: { tool: 'tool.js' } }, ['tool.js']);
    writePackage(path.join(PACKAGES, 'many'), { name: 'many', bin: { one: 'one.js', two: 'two.js' } });
    writePackage(path.join(PACKAGES, 'no-bin'), { name: 'no-bin' });
    writeFile(path.join(PACKAGES, 'outside.js'), '');
    writePackage(path.join(PACKAGES, 'escapes'), { name: 'escapes', bin: { up: '../outside.js', back: 'lib/../../outside.js' } });
    writePackage(path.join(PACKAGES, 'not-file'), { name: 'not-file', bin: { missing: 'missing.js', folder: 'lib', self: '.' } }, ['lib/index.js']);
    writePackage(path.join(PACKAGES, 'linked'), { name: 'linked', bin: 'out/cli.js' });
    writeFile(path.join(TEST_DIR, 'elsewhere', 'cli.js'), '');
    // a junction needs no privileges on Windows; other platforms ignore the type
    fs.symlinkSync(path.join(TEST_DIR, 'elsewhere'), path.join(PACKAGES, 'linked', 'out'), 'junction');
    // only reachable through a node_modules walk
    writePackage(path.join(PACKAGES, 'node_modules', 'string-bin'), { name: 'string-bin', bin: 'wrong.js' });
    writePackage(path.join(PACKAGES, 'node_modules', 'hidden'), { name: 'hidden', bin: 'wrong.js' });
    writePackage(path.join(FROM, 'node_modules', 'hidden'), { name: 'hidden', bin: 'wrong.js' });
  });
  after(() => safeRmSync(TEST_DIR, { recursive: true, force: true }));

  const expected = (folder: string, file: string) => path.join(PACKAGES, folder, file);

  it('resolves a string bin', () => {
    assert.equal(resolveSiblingBin(FROM, 'string-bin'), expected('string-bin', 'cli.js'));
    assert.equal(resolveSiblingBin(FROM, 'string-bin', 'string-bin'), expected('string-bin', 'cli.js'));
  });

  it('resolves an object bin by binName', () => {
    assert.equal(resolveSiblingBin(FROM, 'object-bin', 'other'), expected('object-bin', path.join('bin', 'other.js')));
  });

  it('defaults the command to the package name', () => {
    assert.equal(resolveSiblingBin(FROM, 'object-bin'), expected('object-bin', path.join('bin', 'main.js')));
    assert.equal(resolveSiblingBin(FROM, 'folder-object'), expected('folder-object', 'by-package.js'));
  });

  it('handles a folder name that differs from the package name', () => {
    assert.equal(resolveSiblingBin(FROM, 'folder-string'), expected('folder-string', 'cli.js'));
    assert.equal(resolveSiblingBin(FROM, 'folder-string', 'package-string'), expected('folder-string', 'cli.js'));
    assert.equal(resolveSiblingBin(FROM, 'folder-object', 'folder-object'), expected('folder-object', 'by-folder.js'));
  });

  it('falls back to the folder name', () => {
    assert.equal(resolveSiblingBin(FROM, 'folder-only'), expected('folder-only', 'by-folder.js'));
    assert.equal(resolveSiblingBin(FROM, 'unnamed', 'unnamed'), expected('unnamed', 'cli.js'));
  });

  it('names the command of a scoped package without its scope', () => {
    assert.equal(resolveSiblingBin(FROM, 'scoped-string'), expected('scoped-string', 'cli.js'));
    assert.equal(resolveSiblingBin(FROM, 'scoped-string', 'tool'), expected('scoped-string', 'cli.js'));
    assert.equal(resolveSiblingBin(FROM, 'scoped-object'), expected('scoped-object', 'tool.js'));
  });

  it('returns an absolute path for a relative from', () => {
    assert.equal(resolveSiblingBin(path.relative(process.cwd(), FROM), 'string-bin'), expected('string-bin', 'cli.js'));
  });

  it('accepts a link inside the sibling that points outside', () => {
    assert.equal(resolveSiblingBin(FROM, 'linked'), expected('linked', path.join('out', 'cli.js')));
  });

  describe('errors', () => {
    it('BIN_NOT_FOUND for a target outside the sibling folder', () => {
      assertThrows(() => resolveSiblingBin(FROM, 'escapes', 'up'), 'BIN_NOT_FOUND', ['"escapes"', '"up"', path.join(PACKAGES, 'outside.js')]);
      assertThrows(() => resolveSiblingBin(FROM, 'escapes', 'back'), 'BIN_NOT_FOUND', ['"escapes"', '"back"', path.join(PACKAGES, 'outside.js')]);
    });

    it('BIN_NOT_FOUND for a target that is not a file', () => {
      assertThrows(() => resolveSiblingBin(FROM, 'not-file', 'missing'), 'BIN_NOT_FOUND', ['"not-file"', '"missing"', expected('not-file', 'missing.js')]);
      assertThrows(() => resolveSiblingBin(FROM, 'not-file', 'folder'), 'BIN_NOT_FOUND', ['"folder"', expected('not-file', 'lib')]);
      assertThrows(() => resolveSiblingBin(FROM, 'not-file', 'self'), 'BIN_NOT_FOUND', ['"self"', path.join(PACKAGES, 'not-file')]);
    });

    it('SIBLING_NOT_FOUND names the sibling and the folder', () => {
      assertThrows(() => resolveSiblingBin(FROM, 'missing'), 'SIBLING_NOT_FOUND', ['"missing"', path.join(PACKAGES, 'missing')]);
    });

    it('ignores packages under node_modules', () => {
      assertThrows(() => resolveSiblingBin(FROM, 'hidden'), 'SIBLING_NOT_FOUND', ['"hidden"']);
      assert.equal(resolveSiblingBin(FROM, 'string-bin'), expected('string-bin', 'cli.js'));
    });

    it('BIN_NOT_FOUND lists the commands', () => {
      assertThrows(() => resolveSiblingBin(FROM, 'many', 'three'), 'BIN_NOT_FOUND', ['"many"', '"three"', 'one, two']);
      assertThrows(() => resolveSiblingBin(FROM, 'many'), 'BIN_NOT_FOUND', ['"many"', 'one, two']);
      assertThrows(() => resolveSiblingBin(FROM, 'string-bin', 'nope'), 'BIN_NOT_FOUND', ['"nope"', 'Commands: string-bin']);
    });

    it('BIN_NOT_FOUND for a package without a bin', () => {
      assertThrows(() => resolveSiblingBin(FROM, 'no-bin'), 'BIN_NOT_FOUND', ['"no-bin"', 'Commands: none']);
    });

    it('does not treat inherited object keys as commands', () => {
      assertThrows(() => resolveSiblingBin(FROM, 'many', 'constructor'), 'BIN_NOT_FOUND', ['"constructor"']);
    });
  });
});
