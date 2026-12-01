// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

// import _ from 'lodash';
import { commands } from 'vscode';

// import { createLogger } from 'qt-lib';
// import { type OpenOptions } from '@/webview/shared/doc-viewer';
// import { type DocRootInfo } from '@/webview/shared/qt-help';
import { type QtHelpDataManager } from '@/webview/qt-help/data/data-manager';
// import {
//   findDocTargetForUri,
//   pickDocRoot
// } from '@/webview/qt-help/data/doc-version';
// import { resolveQmlDocUri } from './doc-resolver';
// import { isQmlTmScopeMatchResult, type QmlTmScopeMatchResult } from './types';

// export interface OpenQmlDocsArgs {
//   match: QmlTmScopeMatchResult;
//   sourceUri: string; // the QML file the hover is in
// }

// const logger = createLogger('qml-docs');

export function registerOpenQmlDocsCommand(data: QtHelpDataManager) {
  return commands.registerCommand(
    'qt-core.openQtHelpFromEditor',
    (arg?: unknown) => {
      void arg;
      void data;

      console.log(arg);
      // if (!isOpenQmlDocsArgs(arg)) {
      //   return;
      // }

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
  );
}

// helpers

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

// function isOpenQmlDocsArgs(x: unknown): x is OpenQmlDocsArgs {
//   if (typeof x !== 'object' || x === null) {
//     return false;
//   }

//   const r = x as Record<string, unknown>;
//   return isQmlTmScopeMatchResult(r.match) && typeof r.sourceUri === 'string';
// }
