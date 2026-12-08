// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { workspace, WorkspaceFolder, Uri } from 'vscode';

import {
  CoreAPI,
  QtInfo,
  QtInfoResult,
  QtWorkspaceFeatures,
  PySideEnvData,
  getCoreApi
} from './core-api';
import { CoreKey } from './constants';

export class CoreApiFolderAccessor {
  constructor(
    private readonly _api: CoreAPI,
    private readonly _folder: WorkspaceFolder
  ) {}

  public get workspaceFeatures() {
    const f = this._read<QtWorkspaceFeatures>(CoreKey.WORKSPACE_FEATURES);
    return f ? new QtWorkspaceFeaturesHelper(f) : undefined;
  }

  public get selectedQtPaths() {
    const p = this._read<string>(CoreKey.SELECTED_QT_PATHS);
    return p ? new QtPathsExecHelper(this._api, p) : undefined;
  }

  public get pysideEnvData() {
    const p = this._read<PySideEnvData>(CoreKey.PYSIDE_ENV_DATA);
    return p ? new PySideEnvDataHelper(p) : undefined;
  }

  // privates
  private _read<T>(key: string) {
    return this._api.getValue<T>(this._folder, key);
  }

  // factories
  static async fromUri(uri: Uri) {
    const folder = workspace.getWorkspaceFolder(uri);
    return await CoreApiFolderAccessor.fromFolder(folder);
  }

  static async fromFolder(folder: WorkspaceFolder | undefined) {
    const api = await getCoreApi();
    if (!api || !folder) {
      return undefined;
    }

    return new CoreApiFolderAccessor(api, folder);
  }
}

// internal
class QtPathsExecHelper {
  constructor(
    private readonly _api: CoreAPI,
    private readonly _qtpathsExec: string
  ) {}

  public get qtInfoResult() {
    const r = this._api.getQtInfoFromPath(this._qtpathsExec);
    return new QtInfoResultHelper(r);
  }

  public get qtInfo() {
    return this.qtInfoResult.info;
  }
}

class QtInfoHelper {
  constructor(private readonly _info: QtInfo) {}

  public get version() {
    return this._info.get('QT_VERSION');
  }

  public get installDocs() {
    return this._info.get('QT_INSTALL_DOCS');
  }
}

class QtInfoResultHelper {
  constructor(private readonly _infoResult: QtInfoResult) {}

  public get info() {
    const i = this._infoResult.info;
    return i ? new QtInfoHelper(i) : undefined;
  }
}

class QtWorkspaceFeaturesHelper {
  constructor(private readonly _features: QtWorkspaceFeatures) {}

  public get isCMake() {
    return !!this._features.projectTypes.cmake;
  }

  public get isPyside() {
    return !!this._features.projectTypes.pyside;
  }
}

class PySideEnvDataHelper {
  constructor(private readonly _data: PySideEnvData) {}

  public get qmlImportPath() {
    return this._data.qmlImportPath;
  }
}
