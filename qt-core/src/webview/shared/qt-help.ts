// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

export {
  type TocEntry,
  type IndexEntry,
  type SearchResultEntry,
  type ParsedTitle,
  isSameDocPageRef,
  isTocEntry,
  isIndexEntry,
  isSearchResultEntry
} from 'qt-lib/src/qch-types.ts';

export interface DocRootInfo {
  source: 'insRoot' | 'qtpaths';
  version: string;
  fsPath: string;
}

// type guard functions
export function isDocRootInfo(x: unknown): x is DocRootInfo {
  if (!isValidObject(x)) {
    return false;
  }

  return (
    (x.source === 'insRoot' || x.source === 'qtpaths') &&
    typeof x.version === 'string' &&
    typeof x.fsPath === 'string'
  );
}

function isValidObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}
