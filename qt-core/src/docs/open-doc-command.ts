// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { commands, ExtensionContext, Uri } from 'vscode';

import { createWrappedLogger } from 'qt-lib';
import { openDocViewer } from '@/webview/doc-viewer/controller';
import { type QmlDocTopic, isQmlDocTopic } from '@/docs/qml/doc-topic';

export interface OpenDocArgs {
  topic: QmlDocTopic;
  scopes: string[];
  sourceDoc: {
    uri: string;
    word: string;
    line: string;
  };
  qt: {
    version: string;
    docsDir: string;
  };
  resolvedDocPathAbs: string;
}

const Command = 'qt-core.openQtHelpFromEditor';
const logger = createWrappedLogger('qt-core.docs');

export function registerOpenQtHelpCommand(context: ExtensionContext) {
  context.subscriptions.push(
    commands.registerCommand(Command, (arg: unknown) => {
      if (!isOpenDocsArgs(arg)) {
        logger.text('Invalid argument').data({ cmd: Command, arg }).info();
        return;
      }

      void openDocViewer(Uri.parse(arg.resolvedDocPathAbs), {
        origin: 'qt-help',
        syncPanelTitle: true
      });
    })
  );
}

function isOpenDocsArgs(x: unknown): x is OpenDocArgs {
  if (!isValidObject(x)) {
    return false;
  }

  return (
    typeof x.resolvedDocPathAbs === 'string'&&
    isQmlDocTopic(x.topic) &&
    Array.isArray(x.scopes) &&
    x.scopes.every((e) => typeof e === 'string') &&
    isValidObject(x.sourceDoc) &&
    typeof x.sourceDoc.uri === 'string' &&
    typeof x.sourceDoc.word === 'string' &&
    typeof x.sourceDoc.line === 'string' &&
    isValidObject(x.qt) &&
    typeof x.qt.version === 'string' &&
    typeof x.qt.docsDir === 'string'
  );
}

function isValidObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}
