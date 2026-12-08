// Copyright (C) 2024 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { extensions } from "vscode";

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
  return new QtExtInfoView(id);
}

// internal
const Publisher = 'theqtcompany';
const StaticNames: Record<QtExtIdType, string> = {
  'qt-core': 'Qt Core',
  'qt-cpp': 'Qt C++',
  'qt-qml': 'Qt QML',
  'qt-ui': 'Qt UI (Deprecated)',
  'qt-python': 'Qt Python',
  'qt-csharp': 'Qt Bridge C#'
};

class QtExtInfoView {
  public readonly fullId: string;
  public readonly staticName: string;
  public readonly extension: ReturnType<typeof extensions.getExtension>;
  public readonly packageJson: Record<string, unknown>;

  public constructor(public readonly id: QtExtIdType) {
    this.fullId = `${Publisher}.${this.id}`;
    this.staticName = StaticNames[id];
    this.extension = extensions.getExtension(this.fullId);

    const json: unknown = this.extension?.packageJSON;
    this.packageJson = (typeof json === 'object') && (json !== null)
      ? this.packageJson = json as Record<string, unknown>
      : {};
  }

  get uri() { return this.extension?.extensionUri; }
  get path() { return this.extension?.extensionPath }
  get version() { return getStr(this.packageJson, 'version', ''); }
  get isActive() { return this.extension?.isActive ?? false; }
  get isPreRelease() { return getBool(this.packageJson, 'preRelease', false); }
  get displayName() { return getStr(this.packageJson, 'displayName', ''); }
  get settingsFilter() { return `@ext:${this.fullId}`; }
}

function getStr(r: Record<string, unknown>, key: string, fallback: string) {
  const v = r[key];
  return typeof v === 'string' ? v : fallback;
}

function getBool(r: Record<string, unknown>, key: string, fallback: boolean) {
  const v = r[key];
  return typeof v === 'boolean' ? v : fallback;
}
