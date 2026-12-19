// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { SqlJsStatic, ParamsObject } from 'sql.js';

import { createLogger, fsDir, QchIndexEntry, QchIndexQuery } from 'qt-lib';
import { QchFileReader } from './file-reader';

const logger = createLogger('qch-dir');

export class QchDirReader {
  private constructor(
    private readonly _rootDir: string,
    private readonly _readers: QchFileReader[]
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
        return [new QchFileReader(sqljs, f)];
      } catch (e) {
        logger.warn(`Failed to open ${f}: ${String(e)}`);
        return [];
      }
    });

    return new QchDirReader(rootDir, readers);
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

  public findIndex(query: QchIndexQuery, limit?: number) {
    const conds: string[] = [];
    const params: ParamsObject = {};

    function add(cond: string, pname: string, pvalue: string | undefined) {
      if (pvalue !== undefined) {
        conds.push(cond);
        params[pname] = pvalue;
      }
    }

    const anchor = query.anchor === 'none' ? '' : undefined;

    add('Name = :name', ':name', query.keyword);
    add('Anchor = :anchor', ':anchor', anchor);
    add('FileName LIKE :fileNameLike', ':fileNameLike', query.fileNameLike);

    if (conds.length === 0) {
      return [];
    }

    const all: QchIndexEntry[] = [];
    for (const r of this._readers) {
      const remaining = limit === undefined ? undefined : limit - all.length;
      if (remaining !== undefined && remaining <= 0) {
        break;
      }

      const table = 'IndexDetailView';
      const sql = `
        SELECT *
          FROM ${table}
          WHERE ${conds.join(' AND ')}
        ${remaining === undefined ? '' : `LIMIT ${String(remaining)}`}
      `;

      all.push(...r.readIndexesFrom(sql, params));
    }

    return all;
  }
}
