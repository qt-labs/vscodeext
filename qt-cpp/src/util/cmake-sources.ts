// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as path from 'path';
import * as fs from 'fs';

// Mirrors the nested CMakeLists.txt scan of CMake Tools for
// cmake.autoDetectSourceDirectory: the scan depth and the skipped folders.
const NESTED_SCAN_MAX_DEPTH = 3;
const NESTED_SCAN_EXCLUDED_DIRS = new Set([
  '.git',
  '.hg',
  '.svn',
  '.vs',
  '.vscode',
  '.cache',
  'build',
  'builds',
  'out',
  'bin',
  'obj',
  'dist',
  'node_modules',
  'cmakefiles',
  '_deps',
  'vcpkg_installed',
  'vendor',
  'third_party',
  'thirdparty',
  'external',
  'externals',
  'submodules'
]);

function hasNestedCMakeLists(dir: string, depth: number): boolean {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return false;
  }
  if (
    depth > 0 &&
    entries.some((entry) => entry.name.toLowerCase() === 'cmakelists.txt')
  ) {
    return true;
  }
  if (depth >= NESTED_SCAN_MAX_DEPTH) {
    return false;
  }
  return entries.some(
    (entry) =>
      entry.isDirectory() &&
      !NESTED_SCAN_EXCLUDED_DIRS.has(entry.name.toLowerCase()) &&
      hasNestedCMakeLists(path.join(dir, entry.name), depth + 1)
  );
}

/**
 * The configured `cmake.sourceDirectory` entries with the workspace folder
 * variables resolved. Entries with other variables keep them.
 */
function resolveSourceDirectories(
  folderPath: string,
  sourceDirectory: string | string[] | undefined
) {
  const variables: Record<string, string> = {
    workspaceFolder: folderPath,
    workspaceRoot: folderPath,
    workspaceFolderBasename: path.basename(folderPath)
  };
  return (Array.isArray(sourceDirectory) ? sourceDirectory : [sourceDirectory])
    .filter((dir): dir is string => !!dir?.trim())
    .map((dir) =>
      dir.replace(
        /\$\{(\w+)\}/g,
        (match, name: string) => variables[name] ?? match
      )
    );
}

/**
 * Whether a workspace folder contains CMake sources.
 *
 * `sourceDirectory` is the explicitly configured `cmake.sourceDirectory`, or
 * undefined if it is not set. Directories with variables other than the
 * workspace folder ones cannot be resolved here and count as CMake sources.
 * Without a configured directory, CMake Tools uses the folder itself, or,
 * with `autoDetect`, a CMakeLists.txt in a subdirectory.
 */
export function hasCMakeSources(
  folderPath: string,
  sourceDirectory: string | string[] | undefined,
  autoDetect = true
) {
  const sourceDirectories = resolveSourceDirectories(
    folderPath,
    sourceDirectory
  );
  if (sourceDirectories.length === 0) {
    return (
      fs.existsSync(path.join(folderPath, 'CMakeLists.txt')) ||
      (autoDetect && hasNestedCMakeLists(folderPath, 0))
    );
  }
  return sourceDirectories.some(
    (dir) =>
      dir.includes('${') ||
      fs.existsSync(path.join(path.resolve(folderPath, dir), 'CMakeLists.txt'))
  );
}

// Bracket comments and line comments.
const CMAKE_COMMENTS = /#\[(=*)\[[\s\S]*?\]\1\]|#.*$/gm;
const QT_USAGE_PATTERNS = [
  // find_package(Qt6 ...), find_package(Qt5Widgets ...) and
  // find_package(QT NAMES Qt6 Qt5 ...)
  /\bfind_package\s*\(\s*(Qt[56]\w*|QT\s+NAMES\s+Qt[56])\b/i,
  // qt_add_executable(...), qt6_add_qml_module(...) and the like
  /\bqt[56]?_(add_\w+|standard_project_setup)\s*\(/i
];

/**
 * Whether CMake code uses Qt: it looks for Qt 5 or Qt 6 with find_package,
 * or it calls a Qt CMake command like qt_add_executable.
 */
export function cmakeCodeUsesQt(code: string) {
  const withoutComments = code.replace(CMAKE_COMMENTS, '');
  return QT_USAGE_PATTERNS.some((pattern) => pattern.test(withoutComments));
}

// The CMakeLists.txt files of a directory and its subdirectories, within the
// limits of the nested scan above.
async function* findCMakeLists(dir: string, depth = 0): AsyncGenerator<string> {
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.toLowerCase() === 'cmakelists.txt') {
      yield path.join(dir, entry.name);
    }
  }
  if (depth >= NESTED_SCAN_MAX_DEPTH) {
    return;
  }
  for (const entry of entries) {
    if (
      entry.isDirectory() &&
      !NESTED_SCAN_EXCLUDED_DIRS.has(entry.name.toLowerCase())
    ) {
      yield* findCMakeLists(path.join(dir, entry.name), depth + 1);
    }
  }
}

/**
 * Whether the CMakeLists.txt files of a workspace folder use Qt.
 *
 * Looks into the source directories that `hasCMakeSources` checks and into
 * their subdirectories. Source directories that cannot be resolved here are
 * skipped.
 */
export async function cmakeListsUseQt(
  folderPath: string,
  sourceDirectory: string | string[] | undefined
) {
  const configured = resolveSourceDirectories(folderPath, sourceDirectory);
  const roots =
    configured.length === 0
      ? [folderPath]
      : configured
          .filter((dir) => !dir.includes('${'))
          .map((dir) => path.resolve(folderPath, dir));
  for (const root of roots) {
    for await (const file of findCMakeLists(root)) {
      try {
        if (cmakeCodeUsesQt(await fs.promises.readFile(file, 'utf8'))) {
          return true;
        }
      } catch {
        // An unreadable file is no evidence.
      }
    }
  }
  return false;
}
