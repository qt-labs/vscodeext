// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import {
  window,
  commands,
  languages,
  Hover,
  Position,
  TextDocument,
  ExtensionContext
} from 'vscode';

import { createMarkdownString, showAutoDismissNotification } from 'qt-lib';
import { DocFinder } from './finder.mts';
import { QmlDocTopic } from './topic.mts';

const openDocViewerCmd = 'qt-core.openDocViewer';
const openDocAtCursorCmd = 'qt-qml.openDocAtCursor';

export function addDocSupport(context: ExtensionContext) {
  context.subscriptions.push(
    commands.registerCommand(openDocAtCursorCmd, openDocAtCursor),
    languages.registerHoverProvider([{ language: 'qml' }], { provideHover })
  );
}

// internal
async function openDocAtCursor() {
  const editor = window.activeTextEditor;
  if (editor?.document.languageId !== 'qml') {
    return;
  }

  const sel = editor.selection;
  const pos = sel.isEmpty ? sel.active : sel.start;

  const finder = new DocFinder(editor.document, pos);
  const output = await finder.find();
  if (!output) {
    if (!finder.topic) {
      return;
    }

    const msg = finder.word
      ? `Nothing found for '${finder.word}'`
      : 'Nothing found at the cursor';

    showAutoDismissNotification('Qt documentation', msg);
    return;
  }

  const options = {
    origin: 'code-editor',
    syncPanelTitle: true
  };

  await commands.executeCommand(openDocViewerCmd, output.docUri, options);
}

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
    command: openDocViewerCmd,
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
