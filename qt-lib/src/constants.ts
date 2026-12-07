// Copyright (C) 2024 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { extensions } from "vscode";

export const QtInsRootConfigName = 'qtInstallationRoot';
export const AdditionalQtPathsName = 'additionalQtPaths';
export const CORE_EXTENSION_ID = 'qt-core';

export const CoreKey = {
  ADDITIONAL_QT_PATHS: 'additionalQtPaths',
  QT_INSTALLATION_ROOT: 'qtInstallationRoot',
  PYSIDE_ENV_DATA: 'pysideEnvData',
  WORKSPACE_FEATURES: 'workspaceFeatures',
  SELECTED_QT_PATHS: 'selectedQtPaths',
  BUILD_DIR: 'buildDir',
  QT_TOOLS_PATHS: 'qtToolsPaths',
  GLOBAL_WORKSPACE: 'global'
};

export const AllQtExtIds = [
  'qt-core',
  'qt-cpp',
  'qt-qml',
  'qt-ui',
  'qt-python',
  'qt-csharp'
] as const;

export type QtExtIdType = (typeof AllQtExtIds)[number];

export function getQtExtInfo(id: QtExtIdType) {
  return new QtExtInfoGetter(id);
}

class QtExtInfoGetter {
  public static readonly publisher = 'theqtcompany';
  public static readonly names: Record<string, string> = {
    'qt-core': 'Qt Core',
    'qt-cpp': 'Qt C++',
    'qt-qml': 'Qt QML',
    'qt-ui': 'Qt UI (Deprecated)',
    'qt-python': 'Qt Python',
    'qt-csharp': 'Qt Bridge C#'
  };

  public readonly name: string;
  public readonly fullId: string;
  public readonly extension: ReturnType<typeof extensions.getExtension>;
  public readonly jsonObject: Record<string, unknown>;

  public constructor(public readonly id: QtExtIdType) {
    this.name = QtExtInfoGetter.names[id] ?? '-';
    this.fullId = `${QtExtInfoGetter.publisher}.${this.id}`;
    this.extension = extensions.getExtension(this.fullId);

    const json: unknown = this.extension?.packageJSON;
    if ((typeof json === 'object') && (json !== null)) {
      this.jsonObject = json as Record<string, unknown>;
    } else {
      this.jsonObject = {};
    }
  }

  get uri() { return this.extension?.extensionUri; }
  get path() { return this.extension?.extensionPath }
  get isActive() { return this.extension?.isActive ?? false; }
  get version() { return this._readJsonString('version') ?? ''; }
  get preRelease() { return this._readJsonBoolean('preRelease') ?? false; }
  get displayName() { return this._readJsonString('displayName') ?? ''; }
  get settingKey() { return `@ext:${this.fullId}`; }

  private _readJsonString(key: string) {
    const v = this.jsonObject[key];
    return typeof v === 'string' ? v : undefined;
  }

  private _readJsonBoolean(key: string) {
    const v = this.jsonObject[key];
    return typeof v === 'boolean' ? v : undefined;
  }
}
