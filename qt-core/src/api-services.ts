// Copyright (C) 2024 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as path from 'path';
import { TextDocument, Position } from 'vscode';
import initSqlJs, { SqlJsStatic } from 'sql.js';

import { CoreServices, getQtExtInfo } from 'qt-lib';
import { QchLibrary } from './qch/library';
import { getTmContext } from './textmate/context';
import { TmScopesFinder } from './textmate/scopes-finder';

let sqlPromise: Promise<SqlJsStatic> | undefined;

export function createCoreServices(): CoreServices {
  return {
    qch: createQchService(),
    sqlJs: createSqlJsService(),
    textmate: createTextmateService()
  };
}

export function createQchService() {
  return {
    lookupIndex: async (
      rootDir: string,
      name: string,
      fileNameLike?: string,
      anchor?: string,
    ) => {
      const sqlJs = await sqlPromise;
      if (!sqlJs) {
        console.log('sqlJs is invalid');
        return [];
      }

      const lib = await QchLibrary.open(sqlJs, rootDir);
      const result = lib.lookupIndex(name, fileNameLike, anchor);
      lib.dispose();

      return result ? [result] : [];
    }
  };
}

export function createSqlJsService() {
  return {
    start: async () => {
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
  };
}

export function createTextmateService() {
  return {
    findScopesAt: async (scope: string, doc: TextDocument, pos: Position) => {
      const tm = getTmContext();
      const finder = new TmScopesFinder(tm, scope);
      return await finder.find(doc, pos);
    }
  };
}
