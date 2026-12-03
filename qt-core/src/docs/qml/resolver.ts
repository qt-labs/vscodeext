// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import _ from 'lodash';
import * as path from 'path';
import { Uri } from 'vscode';

import { fsFile } from '@/fs-utils';
import { coreAPI } from '@/extension';
import { CoreApiAccessor } from '@/core-api/helper';
import { type QmlDocTopic } from './doc-topic';
import { QchLibrary } from './qch-library';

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

export function resolveDocPathAbs(lib: QchLibrary, topic: QmlDocTopic) {
  switch (topic.kind) {
    case 'module': {
      // Not every import has its own module page, as `QtQuick.Controls.Basic`
      // (a style of `QtQuick.Controls`), so fall back to the parent modules.
      const parts = topic.moduleName.split('.');

      for (let n = parts.length; n > 0; n--) {
        const name = parts.slice(0, n).join('.');
        const e = lib.lookupIndex(name, '%-qmlmodule.html');
        if (e) {
          return path.join(lib.rootDir, e.filePathRel);
        }
      }
      break;
    }

    case 'type':
    case 'attribute': {
      // 'T.Button' with 'import QtQuick.Templates as T' -> 'Button'
      const typeName = topic.typeName.split('.').at(-1) ?? '';
      const e = lib.lookupIndex(typeName, 'qml-%', '');
      if (!e) {
        return undefined;
      }

      const typeDocAbs = path.join(lib.rootDir, e.filePathRel);

      if (topic.kind === 'type') {
        return typeDocAbs;
      } else {
        const attr = normalizeAttrName(topic.attributeName);
        const membersDocAbs = typeDocAbs.replace(/\.html$/, '-members.html');
        return resolveAttrDoc(membersDocAbs, attr)?.toString();
      }
    }

    case 'qt-enum': {
      const e = lib.lookupIndex(`Qt::${topic.valueName}`);
      const docPath = path.join(lib.rootDir, e?.filePathRel ?? '');
      return Uri.file(docPath)
        .with({ fragment: e?.anchor ?? '' })
        .toString();
    }
  }

  return undefined;
}

// helpers
function normalizeAttrName(name: string) {
  name = _.escapeRegExp(name); // to handle the cases like 'font.pixelSize'

  // 'widthChanged' -> 'width'
  const changedSuffix = 'Changed';
  if (name.endsWith(changedSuffix)) {
    return name.slice(0, -changedSuffix.length);
  }

  return name;
}

function resolveAttrDoc(typeMembersDocAbs: string, attributeName: string) {
  // check existence
  const file = fsFile(typeMembersDocAbs);
  if (!file.exists()) {
    return undefined;
  }

  // find a link
  const regex = new RegExp(`<a href="([^"]+)"[^>]*>${attributeName}</a>`);
  const typeDocAll = file.readAll().toString();
  const hit = regex.exec(typeDocAll)?.[1];
  if (!hit) {
    return undefined;
  }

  // dealing with anchors if any
  const [baseRel = '', anchor = ''] = hit.split('#');
  const baseAbs = path.resolve(path.dirname(typeMembersDocAbs), baseRel);

  return Uri.file(baseAbs).with({ fragment: anchor });
}


