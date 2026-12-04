// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as fs from 'fs';
import * as path from 'path';
import { Database, SqlJsStatic, ParamsObject } from 'sql.js';

import { getSqlJs } from './sqljs';
import { IndexEntry, TocEntry } from '@/webview/shared/qch-types';

export class QchReader {
  private readonly _db: Database;

  private constructor(
    private readonly _sql: SqlJsStatic,
    private readonly _filePath: string
  ) {
    const data = fs.readFileSync(this._filePath);

    this._db = new this._sql.Database(data);
    this._db.run(SqlQueries.createIndexDetailView);
  }

  public static async open(qchPath: string) {
    const sql = await getSqlJs();
    return new QchReader(sql, qchPath);
  }

  public dispose() {
    this._db.close();
  }

  public readToc(): TocEntry[] {
    function rowToTocEntries(row: ParamsObject): TocEntry[] {
      const all: TocEntry[] = [];
      const subFolder = String(row.FolderName ?? '');
      const reader = new BytesReader(row.Data as Uint8Array);

      while (reader.bytesAvailable()) {
        const depth = reader.readUint32();
        const fileName = reader.readString(reader.readUint32());
        const pageTitle = reader.readString(reader.readUint32());

        all.push({
          title: pageTitle,
          filePathRel: path.join(subFolder, fileName),
          depth
        } satisfies TocEntry);
      }

      return all;
    }

    return this._execSql(SqlQueries.readContentData, {}, rowToTocEntries);
  }

  public readIndexes(): IndexEntry[] {
    return this.readIndexesFrom(SqlQueries.readIndexes, {});
  }

  public readIndexesFrom(sql: string, params: ParamsObject) {
    function rowToIndexEntry(row: ParamsObject): IndexEntry {
      return {
        title: String(row.FileTitle ?? ''),
        filePathRel: path.join(
          String(row.FolderName ?? ''),
          String(row.FileName ?? '')
        ),
        anchor: String(row.Anchor ?? ''),
        name: String(row.Name ?? '')
      } satisfies IndexEntry;
    }

    return this._execSql(sql, params, rowToIndexEntry);
  }

  private _execSql<T>(
    sql: string,
    params: ParamsObject,
    rowMapper: (row: ParamsObject) => T | T[]
  ) {
    const all: T[] = [];
    const statement = this._db.prepare(sql);

    try {
      if (Object.keys(params).length !== 0) {
        statement.bind(params);
      }

      while (statement.step()) {
        const o = statement.getAsObject();
        const mapped = rowMapper(o);
        all.push(...(Array.isArray(mapped) ? mapped : [mapped]));
      }
    } finally {
      statement.free();
    }

    return all;
  }
}

// helpers
class BytesReader {
  private _pos = 0;
  private readonly _view: DataView;

  constructor(private readonly _data: Uint8Array) {
    this._view = new DataView(_data.buffer, _data.byteOffset, _data.byteLength);
  }

  public bytesAvailable() {
    return this._pos < this._data.length;
  }

  public readUint32(): number {
    const i = this._view.getUint32(this._pos, false);
    this._pos += 4;

    return i;
  }

  public readString(length: number): string {
    const chars: string[] = [];

    for (let i = 0; i < length; i += 2) {
      const code = this._view.getUint16(this._pos + i, false);
      chars.push(String.fromCharCode(code));
    }

    this._pos += length;
    return chars.join('');
  }
}

export const SqlQueries = {
  // should run once after opening the db
  createIndexDetailView: `
    CREATE TEMP VIEW IndexDetailView AS
    SELECT
      i.Name               AS Name,
      IFNULL(i.Anchor, '') AS Anchor,
      d.Name               AS FolderName,
      f.Name               AS FileName,
      f.Title              AS FileTitle
    FROM IndexTable    i
    JOIN FileNameTable f ON f.FileId = i.FileId
    JOIN FolderTable   d ON d.Id = f.FolderId
  `,

  readIndexes: `
    SELECT * FROM IndexDetailView
  `,

  readContentData: `
    SELECT
      ContentsTable.Data,
      FolderTable.Name as FolderName
    FROM
      ContentsTable,
      FolderTable
    WHERE
      ContentsTable.NamespaceID == FolderTable.NamespaceID
  `
};
