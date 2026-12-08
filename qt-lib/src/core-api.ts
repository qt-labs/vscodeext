// Copyright (C) 2024 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as vscode from 'vscode';

import { CORE_EXTENSION_ID } from './constants';
import { IndexEntry } from './qch-types';

export interface QtAdditionalPath {
  name?: string | undefined;
  path: string;
  isVCPKG?: boolean;
}

export interface PySideEnvData {
  venvBinPath?: string;
  qmlImportPath?: string;
}

// Implement sorter for QtAdditionalPath
export function compareQtAdditionalPath(
  a: QtAdditionalPath,
  b: QtAdditionalPath
): number {
  if (a.name === undefined && b.name === undefined) {
    return a.path.localeCompare(b.path);
  }
  if (a.name === undefined) {
    return -1;
  }
  if (b.name === undefined) {
    return 1;
  }
  return a.name.localeCompare(b.name);
}

/**
 * Absolute paths to the build tools (CMake, Ninja, MinGW) bundled with a Qt
 * installation, as detected in the installation root.
 * Published by qt-sm via CoreAPI so qt-core/qt-cpp can pick them up. A field is
 * omitted when that tool is not present on disk.
 */
export interface QtToolsPaths {
  cmake?: string;
  ninja?: string;
  /**
   * The `bin` folder of every installed MinGW toolchain by the version of
   * the toolchain, for example `15.1.0`. `findMingwBinDir()` picks the one
   * that goes with a build of Qt.
   */
  mingw?: Record<string, string>;
}

export type ConfigType =
  | string
  | QtAdditionalPath[]
  | QtWorkspaceFeatures
  | PySideEnvData
  | QtToolsPaths
  | undefined;

export type QtWorkspaceConfig = Map<string, ConfigType>;

type MessageConfigs = Set<string>;
export class QtWorkspaceConfigMessage {
  workspaceFolder: vscode.WorkspaceFolder | string;
  config: MessageConfigs;
  constructor(folder?: vscode.WorkspaceFolder | string) {
    this.workspaceFolder = folder ?? 'global';
    this.config = new Set() as MessageConfigs;
  }
  toString(): string {
    const configs = Array.from(this.config).join(', ');
    let folder: vscode.WorkspaceFolder | string;
    if (typeof this.workspaceFolder === 'string') {
      folder = this.workspaceFolder;
    } else {
      folder = this.workspaceFolder.name;
    }
    return `[${folder}]: ${configs}`;
  }
}

export interface QtWorkspaceFeatures {
  projectTypes: {
    cmake?: boolean;
    pyside?: boolean;
  };
}

export type QtPathsData = Map<string, string>;

export class QtInfo {
  data: QtPathsData;

  constructor(
    public readonly qtPathsBin: string,
    public name?: string,
    public isVCPKG?: boolean
  ) {
    this.data = new Map() as QtPathsData;
  }
  public get(key: string): string | undefined {
    return this.data.get(key);
  }
  public set(key: string, value: string): void {
    this.data.set(key, value);
  }
}

export interface QtInfoResult {
  info?: QtInfo;
  err?: Error;
}

export interface SqlJsService {
  start(): Promise<unknown>;
}

export interface QchService {
  lookupIndex(
    rootDir: string,
    name: string,
    fileNameLike?: string,
    anchor?: string,
  ): Promise<IndexEntry[]>;
}

export interface TextmateService {
  findScopesAt(
    scope: string,
    doc: vscode.TextDocument,
    pos: vscode.Position
  ): Promise<string[] | undefined>;
}

export interface CoreServices {
  readonly qch: QchService;
  readonly sqlJs: SqlJsService;
  readonly textmate: TextmateService;
}

export interface CoreAPI {
  notify(config: QtWorkspaceConfigMessage): void;
  getValue<T>(
    folder: vscode.WorkspaceFolder | string,
    key: string
  ): T | undefined;
  setValue(
    folder: vscode.WorkspaceFolder | string,
    key: string,
    value: ConfigType
  ): void;
  onValueChanged: vscode.Event<QtWorkspaceConfigMessage>;
  getQtInfo(qtPathsExecutable: QtAdditionalPath): QtInfoResult;
  getQtInfoFromPath(qtPathsExe: string): QtInfoResult;
  reset(): void;

  readonly services: CoreServices;
}

export async function getCoreApi(): Promise<CoreAPI | undefined> {
  const extension = vscode.extensions.getExtension(
    `theqtcompany.${CORE_EXTENSION_ID}`
  );
  if (!extension) {
    console.error(`[theqtcompany.${CORE_EXTENSION_ID}] is not installed`);
    return undefined;
  }
  let exports: CoreAPI | undefined;
  if (!extension.isActive) {
    try {
      exports = (await extension.activate()) as CoreAPI;
    } catch (e) {
      console.error(
        `Failed to activate [theqtcompany.${CORE_EXTENSION_ID}]`,
        e
      );
      return undefined;
    }
  } else {
    exports = extension.exports as CoreAPI;
  }
  return exports;
}
