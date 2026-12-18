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
  QtWorkspaceFeatures,
  QchIndexQuery
} from 'qt-lib';
import { type CMakeDocTopic } from './topic';

const logger = createWrappedLogger('cpp-doc-finder');

export interface CMakeDocFindOutput {
  docUri: Uri;
  title: string;
}

export class CMakeDocFinder {
  public readonly line: string;
  public readonly word: string;

  private _qt: { version: string; docsDir: string } | undefined;
  private _scopes: string[] = [];
  private _docTopic: CMakeDocTopic | undefined;
  private _qchEntry: QchIndexEntry | undefined;
  private _docUri: Uri | undefined;
  private _docExists = false;

  constructor(
    public readonly doc: TextDocument,
    public readonly pos: Position
  ) {
    // the default word pattern breaks at ':', so keep '::' in the word
    // to read an imported target as one word:
    // e.g. 'Qt6::Quick' -> 'Qt6::Quick' (not 'Qt6' or 'Quick')
    //      'qt_add_qml_module' -> 'qt_add_qml_module'
    //      '${QT_DEPLOY_PREFIX}' -> 'QT_DEPLOY_PREFIX'

    const r = doc.getWordRangeAtPosition(pos, /\w+(?:::\w+)*/);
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
        } as CMakeDocFindOutput;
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

    this._scopes = await tm.findScopesAt('source.cmake', this.doc, this.pos);
    this._docTopic = parseCMakeDocTopic(this._scopes, this.word);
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
function parseCMakeDocTopic(
  tmScopes: string[],
  word: string
): CMakeDocTopic | undefined {
  if (tmScopes.some((s) => s.startsWith('comment.'))) {
    return undefined;
  }

  if (word.startsWith('qt_') || word.startsWith('qt6_')) {
    const innermost = tmScopes.at(-1);
    return innermost === 'entity.name.function.cmake'
      ? { kind: 'command', name: word }
      : undefined;
  }

  if (/QT_[A-Z0-9_]+/.exec(word)) {
    return { kind: 'var-or-prop', name: word };
  }

  if (/QTP\d{4}/.exec(word)) {
    return { kind: 'policy', name: word };
  }

  if (/^Qt6?::\w+$/.exec(word)) {
    return { kind: 'module', name: word };
  }

  return undefined;
}

async function lookupQchEntry(docsDir: string, topic: CMakeDocTopic) {
  const core = await getCoreApi();
  const qchDir = await core?.services.qch.openDir(docsDir);
  if (!qchDir) {
    throw new Error(`Cannot open the QCH directory: ${docsDir}`);
  }

  const queries: QchIndexQuery[] = [];

  if (topic.kind === 'module') {
    const name = topic.name.split('::').at(-1)?.toLowerCase() ?? '';
    queries.push(
      { fileNameLike: `qt${name}-index.html`, anchor: 'none' },
      { fileNameLike: `qt${name}-module.html`, anchor: 'none' }
    );
  } else {
    queries.push({ keyword: topic.name });
  }

  for (const q of queries) {
    const e = (await qchDir.findIndex(q, 1))[0];
    if (e) {
      return e;
    }
  }

  return undefined;
}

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
