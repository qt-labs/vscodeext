// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { coreAPI } from '@/extension';
// import { CoreKey, QtWorkspaceFeatures } from 'qt-lib';
// import {
//   getCurrentGlobalAdditionalQtPaths,
//   getCurrentGlobalQtInstallationRoot
// } from '@/installation-root';
import {
  // workspace,
  Uri
} from 'vscode';

// import { findDocRoots } from "@/webview/qt-help/data/doc-discovery";
import { CoreApiAccessor } from '@/core-api/helper';

export function findCurrentQtVersion(uri: Uri) {
  // const roots = findDocRoots({
  //   purpose: 'qt-help',
  //   coreApi: coreAPI,
  //   insRoot: getCurrentGlobalQtInstallationRoot(),
  //   additionalQtpathsList: getCurrentGlobalAdditionalQtPaths()
  // });

  const qtcore = CoreApiAccessor.forUri(coreAPI, uri);
  const qtinfo = qtcore?.selectedQtPaths?.qtInfo;
  const qtworkspace = qtcore?.workspaceFeatures;

  if (qtworkspace?.isCMake && qtinfo) {
    const r = {
      version: qtinfo.version,
      docsDir: qtinfo.installDocs // should be like /.../Qt/Docs/Qt-6.11.1
    }

    console.log(r);
  }

    // const target = qtpaths ? docTargetFromQtpaths(qtpaths) : undefined;
    // if (target) {
    //   return target;
    // }
  // }

  // if (features?.projectTypes.pyside) {
  //   const env = coreAPI.getValue<PySideEnvData>(
  //     folder,
  //     CoreKey.PYSIDE_ENV_DATA
  //   );
  //   const version = env?.qmlImportPath
  //     ? readPySideVersion(env.qmlImportPath)
  //     : undefined;
  //   if (version) {
  //     return { version };
  //   }
  // }


  return '-';
}
