// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { expect } from 'chai';

import { findPySideInProjectFiles, namesPySide } from '@/pyside-usage.js';

describe('namesPySide', () => {
  it('finds PySide and shiboken', () => {
    for (const text of [
      'dependencies = ["PySide6>=6.7"]',
      'pyside6-essentials==6.8.0',
      'PySide6_Addons',
      'PySide2==5.15.2',
      'shiboken6',
      '[tool.pyside6-project]\nfiles = ["main.py"]'
    ]) {
      expect(namesPySide(text), text).to.equal(true);
    }
  });

  it('ignores other packages', () => {
    for (const text of [
      'dependencies = ["PyQt6", "requests"]',
      'numpy==2.1.0\nqtpy',
      'mypyside6'
    ]) {
      expect(namesPySide(text), text).to.equal(false);
    }
  });

  it('ignores comments', () => {
    for (const text of ['# PySide6', 'PyQt6  # instead of PySide6']) {
      expect(namesPySide(text), text).to.equal(false);
    }
  });
});

describe('findPySideInProjectFiles', () => {
  let folder: string;

  function addFile(name: string, text: string) {
    fs.writeFileSync(path.join(folder, name), text);
  }

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'qt-python-pyside-'));
  });

  afterEach(() => {
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it('finds PySide in pyproject.toml', async () => {
    addFile('pyproject.toml', '[project]\ndependencies = ["PySide6"]');
    expect(await findPySideInProjectFiles(folder)).to.equal('pyproject');
  });

  it('finds PySide in requirements files', async () => {
    addFile('pyproject.toml', '[project]\ndependencies = ["requests"]');
    addFile('requirements.txt', 'requests');
    addFile('requirements-dev.txt', 'pytest\nPySide6==6.8.0');
    expect(await findPySideInProjectFiles(folder)).to.equal('requirements');
  });

  it('finds nothing in projects without PySide', async () => {
    addFile('pyproject.toml', '[project]\ndependencies = ["requests"]');
    addFile('requirements.txt', 'requests');
    addFile('notes.txt', 'PySide6');
    expect(await findPySideInProjectFiles(folder)).to.equal(undefined);
  });

  it('finds nothing in folders without project files', async () => {
    expect(await findPySideInProjectFiles(folder)).to.equal(undefined);
  });
});
