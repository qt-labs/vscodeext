// Copyright (C) 2024 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { program } from 'commander';
import { execSync } from 'child_process';

import { findExtensionPackage } from './common';

function main() {
  program.option('-d, --dir <string>', 'Path to target extension directory');
  program.option('-n, --name <string>', 'Name of the extension');
  program.option('--profile <string>', 'Profile to install package');
  program.parse(process.argv);
  const options = program.opts();
  const profile = options.profile as string;
  const targetExtensionRoot = options.dir as string;
  const extensionName = options.name as string;

  const extension = findExtensionPackage(targetExtensionRoot, extensionName);

  let profileArg = '';
  if (profile) {
    profileArg = ` --profile="${profile}"`;
  }

  execSync(`code --install-extension "${extension}" --force${profileArg}`, {
    stdio: 'inherit'
  });
}

main();
