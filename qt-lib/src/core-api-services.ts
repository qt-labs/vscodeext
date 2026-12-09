// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { TextDocument, Position } from 'vscode';

import { QchIndexEntry } from './qch-types';

export interface CoreApiServices {
  readonly qch: QchService;
  readonly textmate: TextmateService;
}

// qch
export interface QchKeywordFilter {
  fileNameLike?: string; // SQL LIKE pattern, e.g. 'qml-%'
  anchor?: 'any' | 'none'; // 'none': the page itself, not a section
}

export interface QchDirHandle {
  readonly rootDir: string;

  findIndexByKeyword(
    keyword: string,
    filter?: QchKeywordFilter
  ): Promise<QchIndexEntry | undefined>;
}

export interface QchService {
  openDir(rootDir: string): Promise<QchDirHandle>;
}

// textmate
export interface TextmateService {
  findScopesAt(
    grammarScope: string,
    doc: TextDocument,
    pos: Position
  ): Promise<string[]>;
}
