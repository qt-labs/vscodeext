// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import {
  languages,
  Uri,
  Position,
  TextDocument,
  HoverProvider,
  ExtensionContext
 } from 'vscode';

import { createMarkdownHover } from 'qt-lib';
import { resolveDocPathAbs } from './resolver.mts';
import { getQtCoreApi } from '@/extension.mjs';
import { CoreApiAccessor } from './core-api-helper.mts';
import { identifyQmlDocTopic, type QmlDocTopic } from './topic.mts';

export function addHoverProvider(context: ExtensionContext) {
  const add = languages.registerHoverProvider;

  context.subscriptions.push(
    add([{ language: 'qml' }], new QmlHoverProvider())
  );
}

// internal types
class QmlHoverProvider implements HoverProvider {
  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  async provideHover(doc: TextDocument, pos: Position) {
    const qt = findCurrentQtFor(doc.uri);
    const tm = getQtCoreApi().services.textmate;
    const scopes = await tm.findScopesAt('source.qml', doc, pos) ?? [];
    const topic = identifyQmlDocTopic(scopes);
    if (!topic) {
      return undefined;
    }

    const docPathAbs = await resolveDocPathAbs(qt?.docsDir ?? '', topic);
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

// helpers
function findCurrentQtFor(uri: Uri) {
  const qtcore = CoreApiAccessor.forUri(getQtCoreApi(), uri);
  const qtworkspace = qtcore?.workspaceFeatures;

  if (qtworkspace?.isCMake) {
    const qtinfo = qtcore?.selectedQtPaths?.qtInfo;
    const version = qtinfo?.version;
    const docsDir = qtinfo?.installDocs; // e.g. /.../Qt/Docs/Qt-6.11.1

    if (version && docsDir) {
      return { version, docsDir };
    }
  }

  // TODO: try fallback to the recent qt version

  return undefined;
}
