// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

export type QtProfilerCommandReply =
  | { status: 'done' }
  | {
      isFolder: boolean;
      profilerDistUri: string;
    }
  | {
      filePath: string;
      files: { path: string; bytes: Uint8Array }[];
    }
  | {
      filePath: string;
      fileName: string;
      bytes: Uint8Array;
    };
