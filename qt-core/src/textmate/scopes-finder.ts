// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { Position, TextDocument } from 'vscode';

import { TmContext } from './context';

export class TmScopesFinder {
  constructor(
    private readonly _tm: TmContext,
    private readonly _scopeName: string
  ) {}

  public async find(doc: TextDocument, pos: Position) {
    const g = await this._tm.grammarOf(this._scopeName);
    if (!g) {
      console.log(`No TextMate grammar for ${this._scopeName}`);
      return undefined;
    }

    const prevState = this._tm.startStateOf(doc, pos.line, g);
    const line = doc.lineAt(pos.line).text;
    const tokens = g.tokenizeLine(line, prevState).tokens;
    const col = pos.character;

    for (const token of tokens) {
      const hasOwnScope = token.scopes.length > 1;
      const covers = token.startIndex <= col && col < token.endIndex;

      if (hasOwnScope && covers) {
        return token.scopes;
      }
    }

    return undefined;
  }
}
