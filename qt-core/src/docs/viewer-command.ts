// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { commands, ExtensionContext, Uri } from 'vscode';

import { createWrappedLogger } from 'qt-lib';
import { openDocViewer } from '@/webview/doc-viewer/controller';
import { coreAPI } from '@/extension';

const Command = 'qt-core.openQtHelpFromEditor';
const logger = createWrappedLogger('qt-core.docs');

export function registerOpenQtHelpCommand(context: ExtensionContext) {
  void coreAPI?.services.sqlJs.start();

  context.subscriptions.push(
    commands.registerCommand(Command, (arg: unknown) => {
      if (typeof arg !== 'string') {
        logger.text('Invalid argument').data({ cmd: Command, arg }).info();
        return;
      }

      void openDocViewer(Uri.parse(arg), {
        origin: 'hover',
        syncPanelTitle: true
      });
    })
  );
}
