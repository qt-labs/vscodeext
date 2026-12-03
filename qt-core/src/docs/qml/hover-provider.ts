// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { Position, TextDocument, HoverProvider, Uri } from 'vscode';
import _ from 'lodash';
import * as path from 'path';

import { fsFile } from '@/fs-utils';

import { coreAPI } from '@/extension';
import { type TmContext } from '@/textmate/context';
import { TmScopesFinder } from '@/textmate/scopes-finder';
import { CoreApiAccessor } from '@/core-api/helper';
import { type OpenDocArgs } from '@/docs/open-doc-command';
import { createMarkdownHover } from '@/docs/utils';
import { identifyQmlDocTopic, type QmlDocTopic } from './doc-topic';
import { QchLibrary } from '../qch/qch-library';

export class QmlHoverProvider implements HoverProvider {
  private readonly _scopesFinder: TmScopesFinder;

  constructor(tm: TmContext) {
    this._scopesFinder = new TmScopesFinder(tm, 'source.qml');
  }

  async provideHover(doc: TextDocument, pos: Position) {
    const qt = findCurrentQtFor(doc.uri);
    if (!qt) {
      console.log('Cannot find the current Qt version for', doc.uri);
      return undefined;
    }

    const scopes = (await this._scopesFinder.find(doc, pos)) ?? [];
    const topic = identifyQmlDocTopic(scopes);
    if (!topic) {
      return undefined;
    }

    // // TODO: do not load .qch files repeatedly
    // // TODO: fetch library from somewhere else.
    const lib = await QchLibrary.open(qt.docsDir);
    const docPathAbs = findDocPathAbs(lib, topic);
    if (!docPathAbs) {
      return undefined;
    }

    const arg: OpenDocArgs = {
      qt,
      topic,
      scopes,
      sourceDoc: {
        uri: doc.uri.toString(),
        word: doc.getText(doc.getWordRangeAtPosition(pos)),
        line: doc.lineAt(pos.line).text
      },
      resolvedDocPathAbs: docPathAbs
    };


    return createMarkdownHover({
      command: 'qt-core.openQtHelpFromEditor',
      arg,
      label: createLinkTextFor(topic),
      prefix: '$(book) Qt help: '
    });
  }
}

// helpers
function findCurrentQtFor(uri: Uri) {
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

  // try fallback to the recent qt version

  return undefined;
}

function createLinkTextFor(topic: QmlDocTopic) {
  switch (topic.kind) {
    case 'module':
      return `${topic.moduleName} QML module`;

    case 'qt-enum':
      return `Qt.${topic.valueName}`;

    case 'type':
      return `${topic.typeName} QML type`;

    case 'attribute': {
      const signal = topic.signalHandler ? ' signal' : '';
      const attached = topic.attached ? ' (attached)' : '';
      return `${topic.typeName}.${topic.attributeName}${signal}${attached}`;
    }
  }
}

function findDocPathAbs(lib: QchLibrary, topic: QmlDocTopic) {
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


