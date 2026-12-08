// Copyright (C) 2024 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { TextDocument, Position } from 'vscode';

import { CoreServices } from 'qt-lib';
import { QchDir } from './qch-dir';
import { getSqlJs } from './sqljs';
import { getTmContext } from './textmate/context';
import { TmScopesFinder } from './textmate/scopes-finder';

export function createCoreServices(): CoreServices {
  return {
    qch: createQchService(),
    textmate: createTextmateService()
  };
}

// helpers
function createQchService() {
  return {
    lookupIndex: async (
      rootDir: string,
      name: string,
      fileNameLike?: string,
      anchor?: string
    ) => {
      const sqlJs = await getSqlJs();
      const lib = QchDir.open(sqlJs, rootDir);
      const result = lib.lookupIndex(name, fileNameLike, anchor);
      lib.dispose();

      return result ? [result] : [];
    }
  };
}

function createTextmateService() {
  return {
    findScopesAt: async (scope: string, doc: TextDocument, pos: Position) => {
      const tm = getTmContext();
      const finder = new TmScopesFinder(tm, scope);
      return await finder.find(doc, pos);
    }
  };
}
