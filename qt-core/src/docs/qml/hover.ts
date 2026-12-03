// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { Position, TextDocument, HoverProvider } from 'vscode';

import { type TmContext } from '@/textmate/context';
import { TmScopesFinder } from '@/textmate/scopes-finder';
import { createMarkdownHover } from '@/docs/hover-markdown';
import { QchLibrary } from '@/docs/qch/library';
import { findCurrentQtFor } from '@/docs/local-docs';
import { resolveDocPathAbs } from './resolver';
import { identifyQmlDocTopic, type QmlDocTopic } from './topic';

export class QmlHoverProvider implements HoverProvider {
  private readonly _scopesFinder: TmScopesFinder;

  constructor(tm: TmContext) {
    this._scopesFinder = new TmScopesFinder(tm, 'source.qml');
  }

  async provideHover(doc: TextDocument, pos: Position) {
    const qt = findCurrentQtFor(doc.uri);
    if (!qt) {
      console.log('Cannot find the current Qt version for', doc.uri);
      return undefined;
    }

    const scopes = (await this._scopesFinder.find(doc, pos)) ?? [];
    const topic = identifyQmlDocTopic(scopes);
    if (!topic) {
      return undefined;
    }

    // // TODO: do not load .qch files repeatedly
    // // TODO: fetch library from somewhere else.
    const lib = await QchLibrary.open(qt.docsDir);
    const docPathAbs = resolveDocPathAbs(lib, topic);
    if (!docPathAbs) {
      return undefined;
    }

    return createMarkdownHover({
      command: 'qt-core.openQtHelpFromEditor',
      arg: docPathAbs,
      label: createLinkTextFor(topic),
      prefix: '$(book) Qt help: '
    });
  }
}

// helpers
function createLinkTextFor(topic: QmlDocTopic) {
  switch (topic.kind) {
    case 'module':
      return `${topic.moduleName} QML module`;

    case 'qt-enum':
      return `Qt.${topic.valueName}`;

    case 'type':
      return `${topic.typeName} QML type`;

    case 'attribute': {
      const signal = topic.signalHandler ? ' signal' : '';
      const attached = topic.attached ? ' (attached)' : '';
      return `${topic.typeName}.${topic.attributeName}${signal}${attached}`;
    }
  }
}
