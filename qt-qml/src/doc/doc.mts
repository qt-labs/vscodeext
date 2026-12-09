// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import {
  languages,
  ExtensionContext,
  Hover,
  Position,
  TextDocument
} from 'vscode';

import { createMarkdownString } from 'qt-lib';
import { DocFinder } from './finder.mts';
import * as consts from './constants.ts';
import { QmlDocTopic } from './topic.mts';

export function addDocSupport(context: ExtensionContext) {
  context.subscriptions.push(
    languages.registerHoverProvider([{ language: 'qml' }], { provideHover })
  );
}

// internal
async function provideHover(doc: TextDocument, pos: Position) {
  const finder = new DocFinder(doc, pos);
  const output = await finder.find();
  if (!output || !finder.topic) {
    return undefined;
  }

  const options = {
    origin: 'code-editor',
    syncPanelTitle: true
  };

  const md = createMarkdownString({
    command: consts.OpenDocViewerCmd,
    arg: [output.docUri, options],
    label: createHoverLabel(finder.topic),
    prefix: '$(book) ',
    suffix: output.title ? '\n\n' + output.title : ''
  });

  return new Hover(md);
}

function createHoverLabel(topic: QmlDocTopic): string {
  const kind = topic.kind;

  if (kind === 'qt-object') {
    return 'QML Qt global object';
  }

  const prefix = kind.startsWith('qt-') ? 'Qt.' : '';
  const suffix = kind === 'signal' || kind === 'qt-method' ? '()' : '';
  return prefix + (topic.name || topic.member) + suffix;
}
