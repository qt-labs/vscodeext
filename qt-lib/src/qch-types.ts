// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

export interface DocPageRef {
  title: string;
  filePathRel: string;
  anchor?: string; // without the leading '#'
}

export interface DocTitleParts {
  text: string;
  module?: string;
  version?: string;
}

export interface QchTocEntry extends DocPageRef {
  depth: number;
}

export interface QchIndexEntry extends DocPageRef {
  name: string;
}

export interface QchSearchResultEntry extends DocPageRef {
  snippet: string;
}

export function isSameDocPageRef(a: DocPageRef, b: DocPageRef) {
  return (
    a.filePathRel === b.filePathRel &&
    a.anchor === b.anchor &&
    a.title === b.title
  );
}

// type guard functions
export function isDocPageRef(x: unknown): x is DocPageRef {
  if (!isValidObject(x)) {
    return false;
  }

  return (
    typeof x.title === 'string' &&
    typeof x.filePathRel === 'string' &&
    (x.anchor === undefined || typeof x.anchor === 'string')
  );
}

export function isQchTocEntry(x: unknown): x is QchTocEntry {
  return isValidObject(x) && isDocPageRef(x) && typeof x.depth === 'number';
}

export function isQchIndexEntry(x: unknown): x is QchIndexEntry {
  return isValidObject(x) && isDocPageRef(x) && typeof x.name === 'string';
}

export function isQchSearchResultEntry(x: unknown): x is QchSearchResultEntry {
  return isValidObject(x) && isDocPageRef(x) && typeof x.snippet === 'string';
}

function isValidObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}
