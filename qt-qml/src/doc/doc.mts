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
import * as consts from './constants.ts';
import { findDocAt } from './finder.mts';
import { type QmlDocTopic } from './types.mts';

export function addDocSupport(context: ExtensionContext) {
  context.subscriptions.push(
    languages.registerHoverProvider([{ language: 'qml' }], { provideHover })
  );
}

// internal
async function provideHover(doc: TextDocument, pos: Position) {
  const r = await findDocAt(doc, pos);
  if (!r.output || !r.steps.docTopic) {
    return undefined;
  }

  const md = createMarkdownString({
    command: consts.OpenDocViewerCmd,
    arg: [r.output.docUri, consts.DocOpenOptions],
    label: createLinkLabel(r.steps.docTopic),
    prefix: '$(book) ',
    suffix: r.output.title ? '\n\n' + r.output.title : ''
  });

  return new Hover(md);
}

function createLinkLabel(topic: QmlDocTopic) {
  switch (topic.kind) {
    case 'module':
    case 'type':
    case 'prop':
    case 'attached-prop':
      return topic.name;

    case 'signal-handler':
    case 'attached-signal-handler':
      return topic.name + '()';

    case 'qt-object':
      return 'QML Qt global object';

    case 'qt-enum':
    case 'qt-property':
      return 'Qt.' + topic.name;

    case 'qt-method':
      return 'Qt.' + topic.name + '()';
  }
}
