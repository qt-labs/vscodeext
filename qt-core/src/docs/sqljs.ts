// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as path from 'path';
import initSqlJs, { SqlJsStatic } from 'sql.js';
import { getQtCoreExtContext } from '@/extension';

let sqlPromise: Promise<SqlJsStatic> | undefined;

export async function getSqlJs() {
  if (!sqlPromise) {
    // we need 'sql-wasm.wasm'
    const context = getQtCoreExtContext();
    const wasmDistPath = path.join(context.extensionPath, 'res', 'others');

    sqlPromise = initSqlJs({
      locateFile: (file) => {
        return path.join(wasmDistPath, file);
      }
    });
  }

  return sqlPromise;
}
