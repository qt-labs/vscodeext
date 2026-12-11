// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as path from 'path';
import initSqlJs, { SqlJsStatic } from 'sql.js';

import { getQtExtInfo } from 'qt-lib';

let sqlPromise: Promise<SqlJsStatic> | undefined;

export async function getSqlJs() {
  if (!sqlPromise) {
    // here we need 'sql-wasm.wasm'
    const qtcore = getQtExtInfo('qt-core');
    const wasmDist = path.join(qtcore.path ?? '', 'res', 'others');

    sqlPromise = initSqlJs({
      locateFile: (file) => {
        return path.join(wasmDist, file);
      }
    });
  }

  return sqlPromise;
}
