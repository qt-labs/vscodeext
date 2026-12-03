// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { Uri } from 'vscode';

import { coreAPI } from '@/extension';
import { CoreApiAccessor } from '@/core-api/helper';

export function findCurrentQtFor(uri: Uri) {
  const qtcore = CoreApiAccessor.forUri(coreAPI, uri);
  const qtworkspace = qtcore?.workspaceFeatures;

  if (qtworkspace?.isCMake) {
    const qtinfo = qtcore?.selectedQtPaths?.qtInfo;
    const version = qtinfo?.version;
    const docsDir = qtinfo?.installDocs; // e.g. /.../Qt/Docs/Qt-6.11.1

    if (version && docsDir) {
      return { version, docsDir };
    }
  }

  // TODO: try fallback to the recent qt version

  return undefined;
}
