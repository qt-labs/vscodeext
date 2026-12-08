// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

// import _ from 'lodash';
import * as path from 'path';
import { Uri } from 'vscode';

import { fsFile, getCoreApi } from 'qt-lib';
import { type QmlDocTopic } from './topic.mts';

export async function resolveDocPathAbs(rootDir: string, topic: QmlDocTopic) {
  const core = await getCoreApi();
  const qch = core?.services.qch;
  if (!qch) {
    return undefined;
  }

  switch (topic.kind) {
    case 'module': {
      // Not every import has its own module page, as `QtQuick.Controls.Basic`
      // (a style of `QtQuick.Controls`), so fall back to the parent modules.
      const parts = topic.moduleName.split('.');

      for (let n = parts.length; n > 0; n--) {
        const name = parts.slice(0, n).join('.');
        const all = await qch.lookupIndex(rootDir, name, '%-qmlmodule.html');
        const first = all[0];
        if (first) {
          return path.join(rootDir, first.filePathRel);
        }
      }
      break;
    }

    case 'type':
    case 'attribute': {
      // 'T.Button' with 'import QtQuick.Templates as T' -> 'Button'
      const typeName = topic.typeName.split('.').at(-1) ?? '';
      const all = await qch.lookupIndex(rootDir, typeName, 'qml-%', '');
      const first = all[0];
      if (!first) {
        return undefined;
      }

      const typeDocAbs = path.join(rootDir, first.filePathRel);

      if (topic.kind === 'type') {
        return typeDocAbs;
      } else {
        const attr = normalizeAttrName(topic.attributeName);
        const membersDocAbs = typeDocAbs.replace(/\.html$/, '-members.html');
        return resolveAttrDoc(membersDocAbs, attr)?.toString();
      }
    }

    case 'qt-enum': {
      const all = await qch.lookupIndex(rootDir, `Qt::${topic.valueName}`);
      const first = all[0];
      const docPath = path.join(rootDir, first?.filePathRel ?? '');
      return Uri.file(docPath)
        .with({ fragment: first?.anchor ?? '' })
        .toString();
    }
  }

  return undefined;
}

// helpers
function normalizeAttrName(name: string) {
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
