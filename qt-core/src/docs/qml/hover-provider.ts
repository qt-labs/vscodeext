// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { Position, TextDocument, HoverProvider, Uri } from 'vscode';

import { coreAPI } from '@/extension';
import { type TmContext } from '@/textmate/context';
import { TmScopesFinder } from '@/textmate/scopes-finder';
import { CoreApiAccessor } from '@/core-api/helper';
import { type OpenDocArgs } from '@/docs/open-doc-command';
import { createMarkdownHover } from '@/docs/utils';
import { identifyQmlDocTopic, type QmlDocTopic } from './doc-topic';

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

    const arg: OpenDocArgs = {
      qt,
      topic,
      scopes,
      sourceDoc: {
        uri: doc.uri.toString(),
        word: doc.getText(doc.getWordRangeAtPosition(pos)),
        line: doc.lineAt(pos.line).text
      },
    };

    return createMarkdownHover({
      command: 'qt-core.openQtHelpFromEditor',
      arg,
      label: createLinkTextFor(topic),
      prefix: '$(book) Qt help: '
    });
  }
}

// helpers
function findCurrentQtFor(uri: Uri) {
  const qtcore = CoreApiAccessor.forUri(coreAPI, uri);
  const qtworkspace = qtcore?.workspaceFeatures;

  if (qtworkspace?.isCMake) {
    const qtinfo = qtcore?.selectedQtPaths?.qtInfo;
    const version = qtinfo?.version;
    const docsDir = qtinfo?.installDocs; // e.g. /.../Qt/Docs/Qt-6.11.1

    if (version && docsDir) {
      return { version, docsDir };
    }
  }

  // try fallback to the recent qt version

  return undefined;
}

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
