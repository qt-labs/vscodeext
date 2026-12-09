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
import { fsFile } from 'qt-lib';
import { QchDirReader } from '@/qch/dir-reader';
import { getSqlJs } from '@/qch/sqljs';
import { DocRootInfo } from '@/webview/shared/qt-help';
import { findDocRoots } from './doc-discovery';
import { HtmlFullTextIndex } from './text-search';

export class QtHelpDataManager {
  private readonly _fullTextIndex = new HtmlFullTextIndex();
  private _qchDirPromise = Promise.resolve<QchDirReader | undefined>(undefined);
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
    this._rebuild(p.fsPath);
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
    const library = await this._qchDirPromise;
    return library?.readToc() ?? [];
  }

  public async readIndexes() {
    const library = await this._qchDirPromise;
    return library?.readIndexes() ?? [];
  }

  public async searchFullText(keyword: string) {
    await this._fullTextIndexBuild;
    const results = this._fullTextIndex.search(keyword);
    return Promise.resolve(results);
  }

  private _rebuild(docRootDir: string) {
    const prev = this._qchDirPromise;
    this._qchDirPromise = getSqlJs().then((sqlJs) =>
      QchDirReader.open(sqlJs, docRootDir)
    );

    void prev.then(
      (qchDir) => {
        qchDir?.dispose();
      },
      () => undefined
    );

    this._fullTextIndexBuild = this._fullTextIndex.build(docRootDir);
  }
}
