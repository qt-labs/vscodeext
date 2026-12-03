// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as vscode from 'vscode';
import { fsFile } from '@/fs-utils';

export class QtProfilerDoc implements vscode.CustomDocument {
  constructor(private readonly _uri: vscode.Uri) {}

  // eslint-disable-next-line
  public dispose() {}

  get uri() {
    return this._uri;
  }

  public readAll() {
    return fsFile(this.uri.path).readAll();
  }
}
