// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as path from 'path';

import {
  fsFile,
  getCoreApi,
  type QchDirHandle,
  type QchIndexEntry
} from 'qt-lib';
import { DocFindError } from './error.mts';
import { type DocFindResult, type QmlDocTopic } from './types.mts';

export async function fillQchEntry(r: DocFindResult) {
  if (!r.steps.qt || !r.steps.docTopic) {
    throw new DocFindError('missing-step', 'qt, docTopic');
  }

  r.steps.qchEntry = await lookupQchEntry(r.steps.qt.docsDir, r.steps.docTopic);
}

// internal
async function lookupQchEntry(
  rootDir: string,
  topic: QmlDocTopic
): Promise<QchIndexEntry> {
  const core = await getCoreApi();
  const qch = await core?.services.qch.openDir(rootDir);
  if (!qch) {
    throw new DocFindError('no-qch-dir', rootDir);
  }

  switch (topic.kind) {
    case 'module': {
      // Not every import has its own module page, as `QtQuick.Controls.Basic`
      // (a style of `QtQuick.Controls`), so fall back to the parent modules.
      const parts = topic.name.split('.');

      for (let n = parts.length; n > 0; n--) {
        const name = parts.slice(0, n).join('.');
        const found = await qch.findIndexByKeyword(name, {
          fileNameLike: '%-qmlmodule.html'
        });

        if (found) {
          return found;
        }
      }

      throw new DocFindError('no-module-page', topic.name);
    }

    case 'type':
      return lookupTypeEntry(qch, topic.name);

    case 'prop':
    case 'attached-prop':
    case 'signal-handler':
    case 'attached-signal-handler': {
      const typeEntry = await lookupTypeEntry(qch, topic.typeName);
      const attr = normalizeAttrName(topic.name);
      return lookupAttrEntry(qch, typeEntry, attr);
    }

    case 'qt-object':
      // the 'Qt' object is documented as a QML type page
      return lookupTypeEntry(qch, 'Qt');

    case 'qt-enum': {
      // 'Qt.AlignLeft' is documented as the C++ enum value 'Qt::AlignLeft'
      const keyword = `Qt::${topic.name}`;
      const found = await qch.findIndexByKeyword(keyword);
      if (!found) {
        throw new DocFindError('no-enum-entry', keyword);
      }

      return found;
    }

    case 'qt-property':
    case 'qt-method': {
      const typeEntry = await lookupTypeEntry(qch, 'Qt');
      return lookupAttrEntry(qch, typeEntry, topic.name);
    }
  }
}

async function lookupTypeEntry(qch: QchDirHandle, typeName: string) {
  // 'T.Button' with 'import QtQuick.Templates as T' -> 'Button'
  const name = typeName.split('.').at(-1) ?? '';
  const found = await qch.findIndexByKeyword(name, {
    fileNameLike: 'qml-%',
    anchor: 'none'
  });

  if (!found) {
    throw new DocFindError('no-type-page', name);
  }

  return found;
}

function normalizeAttrName(name: string) {
  // 'widthChanged' -> 'width'
  const changedSuffix = 'Changed';
  if (name.endsWith(changedSuffix)) {
    return name.slice(0, -changedSuffix.length);
  }

  return name;
}

async function lookupAttrEntry(
  qch: QchDirHandle,
  typeEntry: QchIndexEntry,
  attributeName: string
): Promise<QchIndexEntry> {
  // 'qtquick/qml-qtquick-text.html' -> 'qtquick/qml-qtquick-text-members.html'
  const membersRel = typeEntry.filePathRel.replace(/\.html$/, '-members.html');

  // check existence
  const file = fsFile(path.join(qch.rootDir, membersRel));
  if (!file.exists()) {
    throw new DocFindError('no-members-page', membersRel);
  }

  // find a link
  const regex = new RegExp(`<a href="([^"]+)"[^>]*>${attributeName}</a>`);
  const membersDocAll = file.readAll().toString();
  const hit = regex.exec(membersDocAll)?.[1];
  if (!hit) {
    throw new DocFindError(
      'no-member-link',
      `${attributeName} in ${membersRel}`
    );
  }

  // the link is relative to the members page, and may have an anchor
  const [linkRel = '', anchor = ''] = hit.split('#');
  const filePathRel = path.join(path.dirname(membersRel), linkRel);
  const title = await findPageTitle(qch, typeEntry, filePathRel, attributeName);

  return {
    name: attributeName,
    title,
    filePathRel,
    anchor
  };
}

async function findPageTitle(
  qch: QchDirHandle,
  typeEntry: QchIndexEntry,
  filePathRel: string,
  attributeName: string
) {
  if (filePathRel === typeEntry.filePathRel) {
    return typeEntry.title;
  }

  // An inherited attribute links to the page of the base type, as 'width' of
  // 'ApplicationWindow' links to 'qml-qtquick-window.html'. A title belongs to
  // a page, so any index entry of that page has it.
  const fileName = path.basename(filePathRel);
  const found = await qch.findIndexByKeyword(attributeName, {
    fileNameLike: fileName
  });

  return found?.title ?? '';
}
