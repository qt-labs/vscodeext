// Copyright (C) 2025 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as vscode from 'vscode';

import { coreAPI, projectManager } from '@/extension';
import { EXTENSION_ID, COMMAND_SHOW_LOG } from '@/constants';
import { openDocViewer } from '@/webview/doc-viewer/controller';
import {
  getLogOutputChannel,
  AllQtExtIds,
  getQtExtInfo,
  telemetry
} from 'qt-lib';

export function resetCommand() {
  return vscode.commands.registerCommand(`${EXTENSION_ID}.reset`, () => {
    telemetry.sendAction('reset');
    coreAPI?.reset();
    projectManager.reset();
    AllQtExtIds.forEach((id) => {
      if (id !== EXTENSION_ID) {
        void vscode.commands.executeCommand(`${id}.reset`);
      }
    });
  });
}

export function registerOpenSettingsCommand() {
  return vscode.commands.registerCommand(`${EXTENSION_ID}.openSettings`, () => {
    telemetry.sendAction('openSettings');
    void vscode.commands.executeCommand(
      'workbench.action.openSettings',
      AllQtExtIds.map((id) => getQtExtInfo(id).settingsFilter).join(' ')
    );
  });
}

const issueReportLink =
  'https://qt-project.atlassian.net/secure/CreateIssue.jspa?pid=10233';

export function reportIssueCommand() {
  return vscode.commands.registerCommand(`${EXTENSION_ID}.reportIssue`, () => {
    void vscode.env.openExternal(vscode.Uri.parse(issueReportLink));
  });
}

export function registerShowLogCommand() {
  return vscode.commands.registerCommand(
    `${EXTENSION_ID}.${COMMAND_SHOW_LOG}`,
    () => {
      getLogOutputChannel()?.show();
    }
  );
}

export function registerOpenDocViewerCommand(context: vscode.ExtensionContext) {
  const command = `${EXTENSION_ID}.openDocViewer`

  context.subscriptions.push(
    vscode.commands.registerCommand(command, (arg: unknown) => {
      if (typeof arg === 'string') {
        void openDocViewer(vscode.Uri.parse(arg), {
          origin: 'hover',
          syncPanelTitle: true
        });
      }
    })
  );
}
