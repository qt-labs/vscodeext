// Copyright (C) 2024 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as fs from 'fs';
import * as vscode from 'vscode';
import { isEmpty, isEqual } from 'lodash';

import {
  createLogger,
  CoreKey,
  QtAdditionalPath,
  QtProjectKind,
  compareQtAdditionalPath,
  telemetry,
  resolveConfiguration,
  coreSettings
} from 'qt-lib';
import { Project, ProjectManager } from 'qt-lib';
import { convertAdditionalQtPaths } from '@/util';
import { GlobalStateManager, WorkspaceStateManager } from '@/state';
import {
  getCurrentGlobalQtInstallationRoot,
  getCurrentGlobalAdditionalQtPaths,
  onQtInsRootUpdated,
  onAdditionalQtPathsUpdated
} from '@/installation-root';
import { coreAPI } from '@/extension';
import { warnAboutMissingQtPath } from '@/qtpaths';
import { UiDesignerSession } from '@/ui-file/session';

const logger = createLogger('project');
// The files of the UI editor, see the workspaceContains activation event in
// package.json.
const UI_FILES = '**/*.ui';

export async function createCoreProject(
  folder: vscode.WorkspaceFolder,
  context: vscode.ExtensionContext
) {
  logger.info('Creating project:"' + folder.uri.fsPath + '"');
  return Promise.resolve(new CoreProject(folder, context));
}

// Project class represents a workspace folder in the extension.
export class CoreProject implements Project {
  private readonly _disposables: vscode.Disposable[] = [];
  private readonly _stateManager: WorkspaceStateManager;
  private _qtInstallationRoot: string | undefined;
  private readonly _uiDesignerSession: UiDesignerSession;

  constructor(
    private readonly _folder: vscode.WorkspaceFolder,
    readonly _context: vscode.ExtensionContext
  ) {
    this._stateManager = new WorkspaceStateManager(_context, _folder);
    this._uiDesignerSession = new UiDesignerSession(this);

    this._disposables.push(this._uiDesignerSession);
    this.watchWorkspaceFolderConfig(_folder);
    // The other Qt extensions activate this one in every project they open,
    // so only a folder with UI files counts as a Qt project.
    void telemetry.sendQtProjectDetectedByFiles(
      _folder,
      QtProjectKind.Ui,
      UI_FILES
    );
  }
  set qtInstallationRoot(value: string) {
    this._qtInstallationRoot = value;
  }
  get qtInstallationRoot() {
    return this._qtInstallationRoot ?? '';
  }
  get stateManager() {
    return this._stateManager;
  }
  get folder() {
    return this._folder;
  }

  public getUiDesignerSession() {
    return this._uiDesignerSession;
  }

  public async reset() {
    return this.stateManager.reset();
  }

  private watchWorkspaceFolderConfig(folder: vscode.WorkspaceFolder) {
    const eventHandler = vscode.workspace.onDidChangeConfiguration(
      (e: vscode.ConfigurationChangeEvent) => {
        void e;
        const previousQtInsRoot = this.stateManager.getQtInstallationRoot();
        const currentQtInsRoot =
          CoreProjectManager.getWorkspaceFolderQtInsRoot(folder);
        if (currentQtInsRoot !== previousQtInsRoot) {
          void this.stateManager.setQtInstallationRoot(currentQtInsRoot);
          onQtInsRootUpdated(currentQtInsRoot, folder);
        }
        const previousAdditionalQtPaths =
          this.stateManager.getAdditionalQtPaths();
        const currentAdditionalQtPaths =
          CoreProjectManager.getWorkspaceFolderAdditionalQtPaths(folder);

        if (
          !isEqual(
            currentAdditionalQtPaths.sort(),
            previousAdditionalQtPaths.sort()
          )
        ) {
          void this.stateManager.setAdditionalQtPaths(currentAdditionalQtPaths);
          onAdditionalQtPathsUpdated(currentAdditionalQtPaths, folder);
        }
      }
    );
    this._disposables.push(eventHandler);
  }

  public initConfigValues() {
    const folder = this.folder;
    const qtInsRoot = CoreProjectManager.getWorkspaceFolderQtInsRoot(folder);
    coreAPI?.setValue(folder, CoreKey.QT_INSTALLATION_ROOT, qtInsRoot);
    logger.info(
      `Setting Qt installation root for ${folder.uri.fsPath} to: ${qtInsRoot}`
    );
    const additionalQtPaths =
      CoreProjectManager.getWorkspaceFolderAdditionalQtPaths(folder);
    coreAPI?.setValue(folder, CoreKey.ADDITIONAL_QT_PATHS, additionalQtPaths);
    logger.info(
      `Setting additional Qt paths for ${folder.uri.fsPath} to: ${additionalQtPaths.map((p) => p.path).join(', ')}`
    );
    logger.info('Config values initialized for:', folder.uri.fsPath);
    if (!isEmpty(additionalQtPaths)) {
      telemetry.sendEvent('additionalQtPathsUsedWorkspace');
    }
    for (const p of additionalQtPaths) {
      if (!fs.existsSync(p.path)) {
        warnAboutMissingQtPath(p, folder);
      }
    }
  }

  dispose() {
    logger.info('Disposing project:', this._folder.uri.fsPath);

    for (const d of this._disposables) {
      d.dispose();
    }
  }
}

export class CoreProjectManager extends ProjectManager<CoreProject> {
  globalStateManager: GlobalStateManager;
  workspaceFile: vscode.Uri | undefined;
  constructor(override readonly context: vscode.ExtensionContext) {
    super(context, createCoreProject);
    this.globalStateManager = new GlobalStateManager(context);
    this.watchGlobalConfig();

    this.onProjectAdded((project: CoreProject) => {
      logger.info('Adding project:', project.folder.uri.fsPath);
      project.initConfigValues();
    });
  }
  private watchGlobalConfig() {
    this._disposables.push(
      vscode.workspace.onDidChangeConfiguration(
        (e: vscode.ConfigurationChangeEvent) => {
          void e;
          const previousQtInsRoot =
            this.globalStateManager.getQtInstallationRoot();
          const currentQtInsRoot = getCurrentGlobalQtInstallationRoot();
          if (currentQtInsRoot !== previousQtInsRoot) {
            void this.globalStateManager.setQtInstallationRoot(
              currentQtInsRoot
            );
            onQtInsRootUpdated(currentQtInsRoot, CoreKey.GLOBAL_WORKSPACE);
          }
          const previousAdditionalQtPaths =
            this.globalStateManager.getAdditionalQtPaths();
          const currentAdditionalQtPaths = getCurrentGlobalAdditionalQtPaths();
          if (
            !isEqual(
              currentAdditionalQtPaths.sort(compareQtAdditionalPath),
              previousAdditionalQtPaths.sort(compareQtAdditionalPath)
            )
          ) {
            void this.globalStateManager.setAdditionalQtPaths(
              currentAdditionalQtPaths
            );
            onAdditionalQtPathsUpdated(
              currentAdditionalQtPaths,
              CoreKey.GLOBAL_WORKSPACE
            );
          }
        }
      )
    );
  }
  public static getWorkspaceFolderQtInsRoot(folder: vscode.WorkspaceFolder) {
    const v = coreSettings
      .forScope(folder)
      .insRoot.inspect()?.workspaceFolderValue;

    return v ? resolveConfiguration(v) : '';
  }

  public static getWorkspaceFolderAdditionalQtPaths(
    folder: vscode.WorkspaceFolder
  ): QtAdditionalPath[] {
    const v = coreSettings
      .forScope(folder)
      .additionalQtPaths.inspect()?.workspaceFolderValue;

    return v ? convertAdditionalQtPaths(v) : [];
  }
  public addWorkspaceFile(workspaceFile: vscode.Uri) {
    this.workspaceFile = workspaceFile;
    this.watchWorkspaceFileConfig(this.context);
  }
  private getWorkspaceFileQtInsRoot() {
    const config = coreSettings.forScope(this.workspaceFile).insRoot;
    return config.inspect()?.workspaceValue ?? '';
  }
  private getWorkspaceFileQtAdditionalPaths() {
    const config = coreSettings.forScope(this.workspaceFile).additionalQtPaths;
    return config.inspect()?.workspaceValue ?? '';
  }
  private watchWorkspaceFileConfig(context: vscode.ExtensionContext) {
    context.subscriptions.push(
      vscode.workspace.onDidChangeConfiguration(
        (e: vscode.ConfigurationChangeEvent) => {
          void e;
          if (this.getWorkspaceFileQtInsRoot() !== '') {
            void vscode.window.showWarningMessage(
              `Qt installation root specified in workspace file is not supported.`
            );
          }
          if (this.getWorkspaceFileQtAdditionalPaths() !== '') {
            void vscode.window.showWarningMessage(
              `Additional Qt paths specified in workspace file are not supported.`
            );
          }
        }
      )
    );
  }
  public reset() {
    void this.globalStateManager.reset();
    for (const project of this.projects) {
      void project.reset();
    }
  }
}
