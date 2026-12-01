// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

// import _ from 'lodash';
import {
  commands,
  ExtensionContext
} from 'vscode';

import { createWrappedLogger } from 'qt-lib';
// import { type OpenOptions } from '@/webview/shared/doc-viewer';
// import { type DocRootInfo } from '@/webview/shared/qt-help';
import { type QmlDocTopic, isQmlDocTopic } from '@/docs/qml/doc-topic';
// import { type QtHelpDataManager } from '@/webview/qt-help/data/data-manager';
// import {
//   findDocTargetForUri,
//   pickDocRoot
// } from '@/webview/qt-help/data/doc-version';
// import { resolveQmlDocUri } from './doc-resolver';

export interface OpenDocArgs {
  language: 'qml'
  topic: QmlDocTopic;
  sourceUri: string;
}

const Command = 'qt-core.openQtHelpFromEditor';
const logger = createWrappedLogger('qt-core.docs');

export function registerOpenQtHelpCommand(context: ExtensionContext) {
  context.subscriptions.push(
    commands.registerCommand(Command, onOpenQtHelpFromEditor)
  );
}

// helpers
function onOpenQtHelpFromEditor(arg: unknown) {
  if (!isOpenDocsArgs(arg)) {
    logger.text('Invalid argument')
      .data({ cmd: Command, arg })
      .info();

    return;
  }

  console.log(arg);

  // for (const info of candidateDocRoots(data, Uri.parse(arg.sourceUri))) {
  //   const uri = await data.useDocRoot(info, (root) =>
  //     resolveQmlDocUri(arg.match, root)
  //   );

  //   if (uri) {
  //     void commands.executeCommand('qt-core.openDocViewer', uri, {
  //       origin: 'hover-provider',
  //       syncPanelTitle: true
  //     } satisfies OpenOptions);
  //     return;
  //   }
  // }
}

// The docs of the Qt version that the project uses first, then the docs
// selected in the Qt Help panel
// function candidateDocRoots(data: QtHelpDataManager, sourceUri: Uri) {
//   const target = findDocTargetForUri(sourceUri);
//   const projectRoot = target && pickDocRoot(data.readAllDocRoots(), target);

//   if (target && !projectRoot) {
//     logger.info(`No docs found for Qt ${target.version ?? '(unknown)'}`);
//   }

//   const all = _.compact([projectRoot, data.selectedDocRoot]);
//   return _.uniqBy(all, (r: DocRootInfo) => r.fsPath);
// }

function isOpenDocsArgs(x: unknown): x is OpenDocArgs {
  if (typeof x !== 'object' || x === null) {
    return false;
  }

  const r = x as Record<string, unknown>;
  return (r.language === 'qml' && isQmlDocTopic(r.topic))
    && typeof r.sourceUri === 'string';
}
