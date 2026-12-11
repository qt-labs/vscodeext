// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { type Position, type TextDocument, type Uri } from 'vscode';

import { type QchIndexEntry } from 'qt-lib';
import { type DocFindError } from './error.mts';

export type QmlDocTopic =
  | { kind: 'module'; name: string }
  | { kind: 'type'; name: string }
  | { kind: QmlAttributeKind; name: string; typeName: string }
  | { kind: QmlGlobalKind; name: string };

export type QmlAttributeKind =
  | 'prop'
  | 'signal-handler'
  | 'attached-prop'
  | 'attached-signal-handler';

export type QmlGlobalKind =
  | 'qt-object'
  | 'qt-enum'
  | 'qt-property'
  | 'qt-method';

export interface DocFindResult {
  input: {
    doc: TextDocument;
    position: Position;
    line: string;
    word: string;
  };

  steps: {
    qt?: { version: string; docsDir: string };
    tmScopes?: string[];
    docTopic?: QmlDocTopic;
    qchEntry?: QchIndexEntry;
  };

  output?: { docUri: Uri; title: string };
  error?: DocFindError;
}

export type DocFindStep = (result: DocFindResult) => Promise<void> | void;
