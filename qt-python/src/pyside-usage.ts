// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as fs from 'fs';
import * as path from 'path';
import * as glob from 'glob';

import { QtProjectEvidence } from 'qt-lib';
import * as consts from './constants.js';

// Comments of TOML and requirements files.
const COMMENTS = /(^|\s)#.*$/gm;
// Also matches the packages that PySide6 consists of, like PySide6_Essentials.
const PYSIDE_NAMES = /\b(PySide[26]|shiboken6)/i;

/**
 * Whether the text of a pyproject.toml or of a requirements file names
 * PySide or shiboken.
 */
export function namesPySide(text: string) {
  return PYSIDE_NAMES.test(text.replace(COMMENTS, '$1'));
}

async function fileNamesPySide(file: string) {
  try {
    return namesPySide(await fs.promises.readFile(file, 'utf8'));
  } catch {
    return false;
  }
}

/**
 * Look for PySide in the pyproject.toml and the requirements files of a
 * workspace folder. Returns the kind of file that names it.
 */
export async function findPySideInProjectFiles(folderPath: string) {
  const toml = path.join(folderPath, consts.TOML_PROJECT_FILE_NAME);
  if (await fileNamesPySide(toml)) {
    return QtProjectEvidence.PyProject;
  }
  const requirements = await glob.glob('requirements*.txt', {
    cwd: folderPath,
    absolute: true
  });
  for (const file of requirements) {
    if (await fileNamesPySide(file)) {
      return QtProjectEvidence.Requirements;
    }
  }
  return undefined;
}
