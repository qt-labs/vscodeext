// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { SqlJsStatic, ParamsObject } from 'sql.js';

import { createLogger, fsDir, QchKeywordFilter } from 'qt-lib';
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

  public findIndexByKeyword(keyword: string, filter?: QchKeywordFilter) {
    const conds: string[] = [];
    const params: ParamsObject = {};

    function add(cond: string, pname: string, pvalue: string | undefined) {
      if (pvalue !== undefined) {
        conds.push(cond);
        params[pname] = pvalue;
      }
    }

    const anchor = filter?.anchor === 'none' ? '' : undefined;

    add('Name = :name', ':name', keyword);
    add('Anchor = :anchor', ':anchor', anchor);
    add('FileName LIKE :fileNameLike', ':fileNameLike', filter?.fileNameLike);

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
