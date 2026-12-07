// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

export {
  type DocPageRef,
  type TocEntry,
  type IndexEntry,
  type SearchResultEntry,
  isTocEntry,
  isIndexEntry,
  isSameDocPageRef,
  isSearchResultEntry
} from 'qt-lib/qch';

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
