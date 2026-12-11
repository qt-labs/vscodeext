// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

export type DocFindErrorCode = keyof typeof errorMessages;

export class DocFindError extends Error {
  constructor(
    public readonly code: DocFindErrorCode,
    public readonly detail = ''
  ) {
    super(code);
  }

  static create(e: unknown) {
    return e instanceof DocFindError
      ? e
      : new DocFindError('unknown', String(e));
  }

  override toString() {
    return errorMessages[this.code];
  }

  public shouldLog() {
    return !silentErrors.has(this.code);
  }
}

// internal
const errorMessages = {
  'no-qt-version': 'Cannot locate Qt version',
  'no-doc-topic': 'No topic for the scopes',
  'missing-step': 'A previous step has no result',
  'no-qch-dir': 'Cannot open the QCH directory',
  'no-module-page': 'No module page',
  'no-type-page': 'No type page',
  'no-enum-entry': 'No index entry for the enum',
  'no-members-page': 'No members page',
  'no-member-link': 'No link in the members page',
  'no-doc-file': 'No such file',
  unknown: 'Unexpected error'
};

const silentErrors = new Set<DocFindErrorCode>([
  'no-qt-version',
  'no-doc-topic',
  'no-module-page',
  'no-member-link'
]);
