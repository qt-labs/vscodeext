// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { TextDocument, Position } from 'vscode';

import { getTmContext } from './context';
import { TmScopesFinder } from './scopes-finder';

export function createTextmateService() {
  return {
    findScopesAt: async (
      grammarScope: string,
      doc: TextDocument,
      pos: Position
    ) => {
      const tm = getTmContext();
      const finder = new TmScopesFinder(tm, grammarScope);
      return (await finder.find(doc, pos)) ?? [];
    }
  };
}
