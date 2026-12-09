// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as path from 'path';
import { workspace, Uri, Position, TextDocument } from 'vscode';

import {
  fsFile,
  getCoreApi,
  createWrappedLogger,
  CoreKey,
  QchIndexEntry,
  QtWorkspaceFeatures
} from 'qt-lib';
import { lookupQchEntry } from './qch-lookup.mts';
import { type QmlDocTopic } from './topic.mts';
import { parseQmlDocTopic } from './topic-parser.mts';

const logger = createWrappedLogger('qml-doc-finder');

export interface DocFindOutput {
  docUri: Uri;
  title: string;
}

export class DocFinder {
  public readonly line: string;
  public readonly word: string;

  private _qt: { version: string; docsDir: string } | undefined;
  private _scopes: string[] = [];
  private _docTopic: QmlDocTopic | undefined;
  private _qchEntry: QchIndexEntry | undefined;
  private _docUri: Uri | undefined;
  private _docExists = false;

  constructor(
    public readonly doc: TextDocument,
    public readonly pos: Position
  ) {
    const r = doc.getWordRangeAtPosition(pos);

    this.line = doc.lineAt(pos.line).text;
    this.word = r ? doc.getText(r) : '';
  }

  public get topic() {
    return this._docTopic;
  }

  public async find() {
    try {
      await this._readQtInfo();
      await this._readTmScopesAndParse();
      await this._lookupQchEntry();

      this._prepareDocUri();

      if (this._docUri && this._docExists) {
        return {
          docUri: this._docUri,
          title: this._qchEntry?.title ?? ''
        } as DocFindOutput;
      }
    } catch (e) {
      logger
        .text(String(e))
        .data('doc', this.doc.uri)
        .data('line', this.line)
        .data('word', this.word)
        .info();
    }

    return undefined;
  }

  private async _readQtInfo() {
    this._qt = await findCurrentQtFor(this.doc);
  }

  private async _readTmScopesAndParse() {
    const tm = (await getCoreApi())?.services.textmate;
    if (!tm) {
      return;
    }

    this._scopes = await tm.findScopesAt('source.qml', this.doc, this.pos);
    this._docTopic = parseQmlDocTopic(this._scopes);
  }

  private async _lookupQchEntry() {
    if (!this._qt || !this._docTopic) {
      return;
    }

    this._qchEntry = await lookupQchEntry(this._qt.docsDir, this._docTopic);
  }

  private _prepareDocUri() {
    if (!this._qt || !this._qchEntry) {
      return;
    }

    const absPath = path.join(this._qt.docsDir, this._qchEntry.filePathRel);
    const fragment = this._qchEntry.anchor ?? '';

    this._docUri = Uri.file(absPath).with({ fragment });
    this._docExists = fsFile(absPath).exists();
  }
}

// helpers
async function findCurrentQtFor(doc: TextDocument) {
  const api = await getCoreApi();
  const folder = workspace.getWorkspaceFolder(doc.uri);
  if (!api || !folder) {
    return undefined;
  }

  const qtworkspace = api.getValue<QtWorkspaceFeatures>(
    folder,
    CoreKey.WORKSPACE_FEATURES
  );

  if (qtworkspace?.projectTypes.cmake === true) {
    const selectedQtPaths = api.getValue<string>(
      folder,
      CoreKey.SELECTED_QT_PATHS
    );

    if (!selectedQtPaths) {
      return undefined;
    }

    const qtInfo = api.getQtInfoFromPath(selectedQtPaths).info;
    if (!qtInfo) {
      return undefined;
    }

    const version = qtInfo.get('QT_VERSION');
    const docsDir = qtInfo.get('QT_INSTALL_DOCS'); // e.g. /.../Qt/Docs/Qt-6.11.1

    if (version && docsDir) {
      return { version, docsDir };
    }
  }

  return undefined;
}
