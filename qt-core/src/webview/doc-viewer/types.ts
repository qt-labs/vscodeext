// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

const DocViewerOpenOriginNames = [
  'unspecified',
  'qt-help',
  'ex-browser',
  'code-editor'
] as const;

export type DocViewerOpenOrigin = (typeof DocViewerOpenOriginNames)[number];

export interface DocViewerOpenOptions {
  origin: DocViewerOpenOrigin;
  homeUri?: string;
  preserveFocus?: boolean;
  syncPanelTitle?: boolean;
  forceNewWindow?: boolean;
}

// type guard functions
export function isOpenOrigin(x: unknown): x is DocViewerOpenOrigin {
  return (
    typeof x === 'string' &&
    (DocViewerOpenOriginNames as readonly string[]).includes(x)
  );
}

export function isOpenOptions(x: unknown): x is DocViewerOpenOptions {
  if (!isValidObject(x)) {
    return false;
  }

  return (
    isOpenOrigin(x.origin) &&
    (x.homeUri === undefined || typeof x.homeUri === 'string') &&
    (x.preserveFocus === undefined || typeof x.preserveFocus === 'boolean') &&
    (x.syncPanelTitle === undefined || typeof x.syncPanelTitle === 'boolean') &&
    (x.forceNewWindow === undefined || typeof x.forceNewWindow === 'boolean')
  );
}

function isValidObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}
