// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as path from 'path';
import { ExtensionContext } from 'vscode';
import initSqlJs, { SqlJsStatic } from 'sql.js';

let sqlPromise: Promise<SqlJsStatic> | undefined;

export async function getSqlJs(context: ExtensionContext) {
  if (!sqlPromise) {
    // note,
    // the distPath needs to have 'sql-wasm.wasm'
    const distPath = path.join(context.extensionPath, 'res/others');

    sqlPromise = initSqlJs({
      locateFile: (file) => {
        return path.join(distPath, file);
      }
    });
  }

  return sqlPromise;
}
