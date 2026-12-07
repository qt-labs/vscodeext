// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { workspace, Disposable, TextDocument, ExtensionContext } from 'vscode';
import * as tm from 'vscode-textmate';

import { TmGrammarRegistry } from './grammar-registry';
import { TmLineStartStateCache } from './state-cache';
import { getQtCoreExtContext } from '@/extension';

let tmContext: TmContext | undefined;

export function getTmContext() {
  if (!tmContext) {
    const core = getQtCoreExtContext();
    tmContext = new TmContext(core);
    core.subscriptions.push(tmContext);
  }

  return tmContext;
}

export class TmContext implements Disposable {
  private readonly _registry: TmGrammarRegistry;
  private readonly _cache = new TmLineStartStateCache();
  private readonly _onDocClose: Disposable;

  constructor(context: ExtensionContext) {
    this._registry = new TmGrammarRegistry(context.extensionPath);
    this._onDocClose = workspace.onDidCloseTextDocument((doc) => {
      this._cache.release(doc);
    });
  }

  dispose() {
    this._onDocClose.dispose();
  }

  public async grammarOf(scopeName: string) {
    return await this._registry.grammarOf(scopeName);
  }

  public startStateOf(doc: TextDocument, line: number, g: tm.IGrammar) {
    return this._cache.startStateOf(doc, line, g);
  }
}
