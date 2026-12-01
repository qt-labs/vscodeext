// Copyright (C) 2024 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { exec, execSync } from 'child_process';
import { program } from 'commander';

import { findExtensionPackage } from './common';

const extensionRoot = path.resolve(__dirname, '../');
const extensions = [
  'qt-core',
  'qt-cpp',
  'qt-qml',
  'qt-ui',
  'qt-python',
  'qt-csharp'
];

// Directories that the ci:<name> script installs.
function installDirs(name: string): string[] {
  const dirs = name === 'qt-core' ? ['qt-core', 'qt-core/webview-ui'] : [name];
  return dirs.map((dir) => path.join(extensionRoot, dir));
}

// Identifies what `npm ci` would install in the given directory.
function installFingerprint(dir: string): string {
  const hash = crypto.createHash('sha256');
  for (const file of ['package.json', 'package-lock.json']) {
    hash.update(fs.readFileSync(path.join(dir, file)));
  }
  return hash.digest('hex');
}

function installStamp(dir: string): string {
  return path.join(dir, 'node_modules', '.install-stamp');
}

function isInstalled(dir: string): boolean {
  const stamp = installStamp(dir);
  return (
    fs.existsSync(stamp) &&
    fs.readFileSync(stamp, 'utf-8') === installFingerprint(dir)
  );
}

// Runs ci:<name> for the packages whose node_modules do not match their
// package files. A clean that keeps node_modules, like
// `git clean -ffdx -e node_modules`, makes the next run skip the installs.
function installPackages(names: string[]) {
  const outdated = names.filter(
    (name) => !installDirs(name).every(isInstalled)
  );
  const skipped = names.filter((name) => !outdated.includes(name));
  if (skipped.length > 0) {
    console.log(`Packages are up to date, skip install: ${skipped.join(', ')}`);
  }
  if (outdated.length === 0) {
    return;
  }
  const commands = outdated.map((name) => `"npm run ci:${name}"`).join(' ');
  execSync(`concurrently ${commands}`, {
    cwd: extensionRoot,
    stdio: 'inherit'
  });
  for (const dir of outdated.flatMap(installDirs)) {
    fs.writeFileSync(installStamp(dir), installFingerprint(dir));
  }
}

function main() {
  program.option('--profile <string>', 'Profile to install package');
  program.option('--extension <string>', 'Extension to generate package');
  program.parse(process.argv);
  const options = program.opts();
  const targetExtension = options.extension as string;
  const profile = options.profile as string;
  const targetExtensionRoot = path.join(extensionRoot, targetExtension);

  if (targetExtension === 'all') {
    void exec('npm run build:qt-cli');
    installPackages(['qt-lib']);
    execSync(`npm run compile:qt-lib`, {
      cwd: extensionRoot,
      stdio: 'inherit'
    });
  }
  // The root packages are already installed, otherwise this script could not
  // run, and qt-lib is installed above. Only the extensions are left.
  installPackages(targetExtension === 'all' ? extensions : [targetExtension]);
  execSync(`npm run lint:${targetExtension}`, {
    cwd: extensionRoot,
    stdio: 'inherit'
  });
  if (targetExtension === 'qt-cpp' || targetExtension === 'all') {
    execSync(`npm run prepareNatvisFiles`, {
      cwd: extensionRoot,
      stdio: 'inherit'
    });
  }
  execSync(`npm run package:${targetExtension}`, {
    cwd: extensionRoot,
    stdio: 'inherit'
  });

  let profileArg = '';
  if (profile) {
    profileArg = ` --profile="${profile}"`;
  }
  if (targetExtension === 'all') {
    const installArgs = (names: string[]) =>
      names
        .map((ext) => {
          const vsix = findExtensionPackage(path.join(extensionRoot, ext), ext);
          return `--install-extension "${vsix}"`;
        })
        .join(' ');
    // qt-core goes first in its own call. The others depend on it, and when
    // it is installed in the same call VS Code may fetch it from the
    // Marketplace instead, which replaces the local build.
    const groups = [['qt-core'], extensions.filter((ext) => ext !== 'qt-core')];
    for (const group of groups) {
      execSync(`code ${installArgs(group)} --force${profileArg}`, {
        cwd: extensionRoot,
        stdio: 'inherit'
      });
    }
  } else {
    const script = path.join(extensionRoot, 'scripts', 'install-ext.ts');
    execSync(
      `ts-node ${script} --dir="${targetExtensionRoot}" --name="${targetExtension}"${profileArg}`,
      {
        cwd: extensionRoot,
        stdio: 'inherit'
      }
    );
  }
}

main();
