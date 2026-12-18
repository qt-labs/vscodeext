// Copyright (C) 2024 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { execSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

interface RootPackage {
  version: string;
}

export function getExtensionVersion(extensionRoot: string): string {
  const packageJsonPath = path.join(extensionRoot, 'package.json');
  const packageJson = JSON.parse(
    fs.readFileSync(packageJsonPath, 'utf-8')
  ) as RootPackage;
  return packageJson.version;
}

// Returns the path of the <name>-<version>.vsix that matches the version in
// the package.json of the extension.
export function findExtensionPackage(
  extensionRoot: string,
  extensionName: string
): string {
  const outputDir = path.join(extensionRoot, 'out');
  const files = fs.readdirSync(outputDir);
  const extensionFiles = files.filter(
    (file) => file.startsWith(`${extensionName}-`) && file.endsWith('.vsix')
  );
  if (extensionFiles.length === 0) {
    throw new Error(
      `No extension files found in the output directory for ${extensionName}`
    );
  }
  const packageVersion = getExtensionVersion(extensionRoot);
  if (!packageVersion) {
    throw new Error('Failed to get package version');
  }
  const extension = extensionFiles.find((file) => {
    const version = file.split('-')[2]?.split('.vsix')[0] ?? '';
    return version === packageVersion;
  });
  if (!extension) {
    throw new Error(
      `No extension file found for version ${packageVersion} in the output directory`
    );
  }
  return path.join(outputDir, extension);
}

export function pushTag(
  extensionRoot: string,
  extension: string,
  version: string,
  remote: string
) {
  const tag = `${extension}/${version}`;
  execSync(`git tag -am "${tag}" ${tag}`, {
    cwd: extensionRoot,
    stdio: 'inherit'
  });
  execSync(`git push ${remote} ${tag}`, {
    cwd: extensionRoot,
    stdio: 'inherit'
  });
}

export function checkForUncommittedChanges() {
  const status = execSync('git status --porcelain').toString();
  if (status.trim().length > 0) {
    throw new Error(
      'Uncommitted changes found. Please commit or stash them before proceeding.'
    );
  }
}
