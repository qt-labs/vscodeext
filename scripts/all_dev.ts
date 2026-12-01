// Copyright (C) 2024 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as path from 'path';
import { exec, execSync } from 'child_process';
import { program } from 'commander';

import { findExtensionPackage } from './common';

function main() {
  program.option('--profile <string>', 'Profile to install package');
  program.option('--extension <string>', 'Extension to generate package');
  program.parse(process.argv);
  const options = program.opts();
  const targetExtension = options.extension as string;
  const profile = options.profile as string;
  const extensionRoot = path.resolve(__dirname, '../');
  const targetExtensionRoot = path.join(extensionRoot, targetExtension);

  if (targetExtension === 'all') {
    void exec('npm run build:qt-cli');
    execSync(`npm run ci:qt-lib`, {
      cwd: extensionRoot,
      stdio: 'inherit'
    });
    execSync(`npm run compile:qt-lib`, {
      cwd: extensionRoot,
      stdio: 'inherit'
    });
  }
  // The root packages are already installed, otherwise this script could not
  // run, and qt-lib is installed above. Only the extensions are left.
  const ciTarget = targetExtension === 'all' ? 'extensions' : targetExtension;
  execSync(`npm run ci:${ciTarget}`, {
    cwd: extensionRoot,
    stdio: 'inherit'
  });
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
    const installArgs = (extensions: string[]) =>
      extensions
        .map((ext) => {
          const vsix = findExtensionPackage(path.join(extensionRoot, ext), ext);
          return `--install-extension "${vsix}"`;
        })
        .join(' ');
    // qt-core goes first in its own call. The others depend on it, and when
    // it is installed in the same call VS Code may fetch it from the
    // Marketplace instead, which replaces the local build.
    const groups = [
      ['qt-core'],
      ['qt-cpp', 'qt-qml', 'qt-ui', 'qt-python', 'qt-csharp']
    ];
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
