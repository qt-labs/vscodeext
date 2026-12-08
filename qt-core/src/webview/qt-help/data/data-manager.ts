// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import _ from 'lodash';
import * as path from 'path';
import { Uri } from 'vscode';

import { coreAPI } from '@/extension';
import {
  getCurrentGlobalAdditionalQtPaths,
  getCurrentGlobalQtInstallationRoot
} from '@/installation-root';
import { fsDir, fsFile } from 'qt-lib';
import { QchReader } from '@/qch/reader';
import { DocRootInfo } from '@/webview/shared/qt-help';
import { findDocRoots } from './doc-discovery';
import { HtmlFullTextIndex } from './text-search';
import { createSqlJsService } from '@/api-services';

export class QtHelpDataManager {
  private _readersPromise: Promise<QchReader[]> = Promise.resolve([]);
  private readonly _fullTextIndex = new HtmlFullTextIndex();
  private _fullTextIndexBuild: Promise<void> = Promise.resolve();
  private _selectedPackage: DocRootInfo | undefined;

  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  public readAllDocRoots() {
    if (!coreAPI) {
      return [];
    }

    return findDocRoots({
      purpose: 'qt-help',
      coreApi: coreAPI,
      insRoot: getCurrentGlobalQtInstallationRoot(),
      additionalQtpathsList: getCurrentGlobalAdditionalQtPaths()
    });
  }

  public selectDoc(p: DocRootInfo) {
    if (_.isEqual(this._selectedPackage, p)) {
      return;
    }

    this._selectedPackage = p;
    void this._rebuild(p.fsPath);
  }

  public getHomeUri() {
    const base = this._selectedPackage?.fsPath ?? '';
    const home = path.join(base, 'qtdoc/index.html');
    if (path.isAbsolute(home) && fsFile(home).exists()) {
      return Uri.file(home).toString();
    }

    return '';
  }

  public async readToc() {
    const readers = await this._readersPromise;
    const results = await Promise.all(readers.map((r) => r.readToc()));

    return results.flat();
  }

  public async readIndexes() {
    const readers = await this._readersPromise;
    const results = await Promise.all(readers.map((r) => r.readIndexes()));

    return results.flat();
  }

  public async searchFullText(keyword: string) {
    await this._fullTextIndexBuild;
    const results = this._fullTextIndex.search(keyword);
    return Promise.resolve(results);
  }

  private async _rebuild(docRootDir: string) {
    const sqlJs = await createSqlJsService().start();

    this._readersPromise = Promise.all(
      fsDir(docRootDir)
        .findFiles('*.qch')
        .map((filePath) => new QchReader(sqlJs, filePath))
    );

    this._fullTextIndexBuild = this._fullTextIndex.build(docRootDir);
  }
}
