// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import {
  workspace,
  languages,
  Uri,
  Position,
  TextDocument,
  HoverProvider,
  ExtensionContext
} from 'vscode';

import { getCoreApi, createWrappedLogger, createMarkdownHover } from 'qt-lib';
import { resolveDocPathAbs } from './resolver.mts';
import { identifyQmlDocTopic, type QmlDocTopic } from './topic.mts';

const logger = createWrappedLogger('Hover provider');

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
    const qt = await findCurrentQtFor(doc.uri);
    if (!qt) {
      logger
        .text('Cannot locate Qt version')
        .data('file', doc.uri.fsPath)
        .info();
      return;
    }

    const tm = (await getCoreApi())?.services.textmate;
    const scopes = (await tm?.findScopesAt('source.qml', doc, pos)) ?? [];
    const topic = identifyQmlDocTopic(scopes);
    if (!topic) {
      return undefined;
    }

    const docPathAbs = await resolveDocPathAbs(qt.docsDir, topic);
    if (!docPathAbs) {
      logger
        .text('Cannot find documentation page')
        .data('qt', qt.version)
        .data('rootDir', qt.docsDir)
        .data('topic', topic)
        .info();
      return undefined;
    }

    const options = {
      origin: 'hover-provider',
      syncPanelTitle: true
    }

    return createMarkdownHover({
      command: 'qt-core.openDocViewer', // TODO
      arg: [Uri.parse(docPathAbs), options],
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

import { CoreKey, QtWorkspaceFeatures } from 'qt-lib';

// helpers
async function findCurrentQtFor(uri: Uri) {
  const api = await getCoreApi();
  const folder = workspace.getWorkspaceFolder(uri);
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

  // TODO: try fallback to the recent qt version

  return undefined;
}
