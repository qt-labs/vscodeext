// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { SqlJsStatic, ParamsObject } from 'sql.js';
import { createLogger, fsDir } from 'qt-lib';
import { QchReader } from './reader';

const logger = createLogger('qch-library');

export class QchLibrary {
  private constructor(
    private readonly _rootDir: string,
    private readonly _readers: QchReader[]
  ) {}

  public dispose() {
    this._readers.forEach((r) => {
      r.dispose();
    });
  }

  public static open(sqljs: SqlJsStatic, rootDir: string) {
    const files = fsDir(rootDir).findFiles('*.qch');
    const readers = files.flatMap((f) => {
      try {
        return [new QchReader(sqljs, f)];
      } catch (e) {
        logger.warn(`Failed to open ${f}: ${String(e)}`);
        return [];
      }
    });

    return new QchLibrary(rootDir, readers);
  }

  public get rootDir() {
    return this._rootDir;
  }

  public readToc() {
    return this._readers.flatMap((r) => r.readToc());
  }

  public readIndexes() {
    return this._readers.flatMap((r) => r.readIndexes());
  }

  public lookupIndex(name: string, fileNameLike?: string, anchor?: string) {
    const conds: string[] = [];
    const params: ParamsObject = {};

    function add(cond: string, pname: string, pvalue: string | undefined) {
      // note, '' is a valid value, e.g.
      // 'Anchor = ''' means the page itself, not a section
      if (pvalue !== undefined) {
        conds.push(cond);
        params[pname] = pvalue;
      }
    }

    add('Name = :name', ':name', name);
    add('Anchor = :anchor', ':anchor', anchor);
    add('FileName LIKE :fileNameLike', ':fileNameLike', fileNameLike);

    const table = 'IndexDetailView';
    const query = `
      SELECT *
        FROM ${table}
        WHERE ${conds.join(' AND ')}
      LIMIT 1
    `;

    for (const r of this._readers) {
      const hit = r.readIndexesFrom(query, params)[0];
      if (hit) {
        return hit;
      }
    }

    return undefined;
  }
}
