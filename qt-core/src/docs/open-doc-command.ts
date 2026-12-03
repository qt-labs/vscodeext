// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import {
  commands,
  Uri,
  ExtensionContext
} from 'vscode';
import _ from 'lodash';
import * as path from 'path';

import { fsFile } from '@/fs-utils';
import { openDocViewer } from '@/webview/doc-viewer/controller';
import { type QmlDocTopic, isQmlDocTopic } from '@/docs/qml/doc-topic';

import { createWrappedLogger } from 'qt-lib';
import { getSqlJs } from './qch/sql';
import { QchLibrary } from './qch/qch-library';

export interface OpenDocArgs {
  topic: QmlDocTopic;
  scopes: string[];
  sourceDoc: {
    uri: string;
    word: string;
    line: string;
  },
  qt: {
    version: string;
    docsDir: string;
  }
}

const Command = 'qt-core.openQtHelpFromEditor';
const logger = createWrappedLogger('qt-core.docs');

export function registerOpenQtHelpCommand(context: ExtensionContext) {
  context.subscriptions.push(
    commands.registerCommand(Command, async (arg: unknown) => {
      if (!isOpenDocsArgs(arg)) {
        logger.text('Invalid argument')
          .data({ cmd: Command, arg })
          .info();

        return;
      }

      // TODO: do not load .qch files repeatedly
      // TODO: fetch library from somewhere else
      const lib = new QchLibrary(await getSqlJs());
      lib.build(arg.qt.docsDir);

      const absPath = findDocPathAbs(lib, arg);
      if (absPath) {
        void openDocViewer(Uri.parse(absPath), {
          origin: 'qt-help',
          syncPanelTitle: true
        });
      }
    })
  );
}

// helpers
function findDocPathAbs(lib: QchLibrary, args: OpenDocArgs) {
  const qt = args.qt;
  const topic = args.topic;

  switch (topic.kind) {
    case 'module': {
      // Not every import has its own module page, as `QtQuick.Controls.Basic`
      // (a style of `QtQuick.Controls`), so fall back to the parent modules.
      const parts = topic.moduleName.split(".");

      for (let n = parts.length; n > 0; n--) {
        const name = parts.slice(0, n).join(".");
        const e = lib.lookupIndex(name, '%-qmlmodule.html');
        if (e) {
          return path.join(qt.version, e.filePathRel);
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

      const typeDocAbs = path.join(qt.docsDir, e.filePathRel);

      if (topic.kind === 'type') {
        return typeDocAbs;
      } else {
        const attr = normalizeAttrName(topic.attributeName)
        const membersDocAbs = typeDocAbs.replace(/\.html$/, '-members.html')
        return resolveAttrDoc(membersDocAbs, attr)?.toString();
      }
    }

    case 'qt-enum': {
      const e = lib.lookupIndex(`Qt::${topic.valueName}`);
      const docPath = path.join(qt.docsDir, e?.filePathRel ?? '');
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

function isOpenDocsArgs(x: unknown): x is OpenDocArgs {
  if (!isValidObject(x)) {
    return false;
  }

  return isQmlDocTopic(x.topic)
    && Array.isArray(x.scopes)
    && x.scopes.every(e => typeof e === 'string')
    && isValidObject(x.sourceDoc)
    && typeof x.sourceDoc.uri === 'string'
    && typeof x.sourceDoc.word === 'string'
    && typeof x.sourceDoc.line === 'string'
    && isValidObject(x.qt)
    && typeof x.qt.version === 'string'
    && typeof x.qt.docsDir === 'string';
}

function isValidObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}
