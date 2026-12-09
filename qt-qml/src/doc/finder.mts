// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as path from 'path';
import { workspace, Uri, Position, TextDocument } from 'vscode';

import {
  fsFile,
  getCoreApi,
  createWrappedLogger,
  CoreKey,
  QtWorkspaceFeatures
} from 'qt-lib';
import { fillQchEntry } from './finder-qch.mts';
import { fillDocTopic } from './finder-topic.mts';
import { DocFindError } from './error.mts';
import { type DocFindResult, type DocFindStep } from './types.mts';

const logger = createWrappedLogger('qml-doc-finder');

export async function findDocAt(doc: TextDocument, pos: Position) {
  const r: DocFindResult = newResult(doc, pos);
  const steps: DocFindStep[] = [
    fillQt,
    fillTmScopes,
    fillDocTopic,
    fillQchEntry,
    fillOutput
  ];

  try {
    for (const step of steps) {
      await step(r);
    }
  } catch (e) {
    r.error = DocFindError.create(e);
    if (r.error.shouldLog()) {
      logger.text(r.error.toString()).data('result', r).info();
    }
  }

  return r;
}

// steps
function newResult(doc: TextDocument, pos: Position): DocFindResult {
  const wordRange = doc.getWordRangeAtPosition(pos);
  return {
    input: {
      doc,
      position: pos,
      line: doc.lineAt(pos.line).text,
      word: wordRange ? doc.getText(wordRange) : ''
    },
    steps: {}
  };
}

async function fillQt(r: DocFindResult) {
  const qt = await findCurrentQtFor(r.input.doc);
  if (!qt) {
    throw new DocFindError('no-qt-version');
  }

  r.steps.qt = qt;
}

async function fillTmScopes(r: DocFindResult) {
  const tm = (await getCoreApi())?.services.textmate;
  const scopes = await tm?.findScopesAt(
    'source.qml',
    r.input.doc,
    r.input.position
  );

  r.steps.tmScopes = scopes ?? [];
}

function fillOutput(r: DocFindResult) {
  if (!r.steps.qt || !r.steps.qchEntry) {
    throw new DocFindError('missing-step', 'qt, qchEntry');
  }

  const abs = path.join(r.steps.qt.docsDir, r.steps.qchEntry.filePathRel);
  if (!fsFile(abs).exists()) {
    throw new DocFindError('no-doc-file', abs);
  }

  r.output = {
    docUri: Uri.file(abs).with({ fragment: r.steps.qchEntry.anchor ?? '' }),
    title: r.steps.qchEntry.title
  };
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
