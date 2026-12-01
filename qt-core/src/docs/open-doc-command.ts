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
import { coreAPI } from '@/extension';
import { openDocViewer } from '@/webview/doc-viewer/controller';
import { type QmlDocTopic, isQmlDocTopic } from '@/docs/qml/doc-topic';
import { CoreApiAccessor } from '@/core-api/helper';

import { createWrappedLogger } from 'qt-lib';
import { getSqlJs } from './qch/sql';
import { QchLibrary } from './qch/qch-library';

export interface OpenDocArgs {
  language: 'qml'
  topic: QmlDocTopic;
  sourceUri: string;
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

      const absPath = await findDocPathAbs(context, arg);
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
async function findDocPathAbs(context: ExtensionContext, args: OpenDocArgs) {
  const uri = Uri.parse(args.sourceUri);
  const version = findCurrentQtVersion(uri);
  if (!version?.docsDir) {
    return undefined;
  }

  const topic = args.topic;
  const lib = new QchLibrary(await getSqlJs(context));
  lib.build(version.docsDir);

  if (topic.kind === 'module') {
    // Not every import has its own module page, as `QtQuick.Controls.Basic`
    // (a style of `QtQuick.Controls`), so fall back to the parent modules.
    const parts = topic.moduleName.split(".");

    for (let n = parts.length; n > 0; n--) {
      const name = parts.slice(0, n).join(".");
      const e = lib.readIndexes(`
        SELECT DISTINCT * FROM IndexDetailView
        WHERE Name = :name
          AND Anchor = ''
          AND FileName LIKE '%-qmlmodule.html'
        `,
        { ':name': name }
      );

      if (e) {
        return path.join(version.docsDir, e.filePathRel);
      }
    }
  }

  if (topic.kind === 'qt-enum') {
    const e = lib.readIndexes(`
      SELECT DISTINCT * FROM IndexDetailView
      WHERE Name = :name
      `,
      { ':name': `Qt::${topic.valueName}` }
    );

    const docPath = path.join(version.docsDir, e?.filePathRel ?? '');
    return Uri.file(docPath)
      .with({ fragment: e?.anchor ?? '' })
      .toString();
  }

  if (topic.kind === 'type' || topic.kind === 'attribute') {
    // 'T.Button' with 'import QtQuick.Templates as T' -> 'Button'
    const typeName = topic.typeName.split('.').at(-1) ?? '';
    const e = lib.readIndexes(`
      SELECT DISTINCT * FROM IndexDetailView
      WHERE Name = :name
        AND Anchor = ''
        AND FileName LIKE 'qml-%'
      `,
      { ':name': typeName }
    );

    if (!e) {
      return undefined;
    }

    if (topic.kind === 'type') {
      return path.join(version.docsDir, e.filePathRel);
    } else {
      return findMemberDocUri(
        version.docsDir,
        e.filePathRel,
        topic.attributeName
      ).toString();
    }
  }

  return undefined;
}

function findCurrentQtVersion(uri: Uri) {
  const qtcore = CoreApiAccessor.forUri(coreAPI, uri);
  const qtinfo = qtcore?.selectedQtPaths?.qtInfo;
  const qtworkspace = qtcore?.workspaceFeatures;

  if (qtworkspace?.isCMake && qtinfo) {
    return {
      version: qtinfo.version,
      docsDir: qtinfo.installDocs // should be like /.../Qt/Docs/Qt-6.11.1
    }
  }

  return undefined;
}

function findMemberDocUri(
  docRoot: string,
  typeDocPathRel: string,
  attributeName: string
) {
  const membersPathRel = typeDocPathRel.replace(/\.html$/, '-members.html');
  const membersPathAbs = path.join(docRoot, membersPathRel);

  const href =
    findMemberLink(membersPathAbs, attributeName) ??
    findChangedPropertyLink(membersPathAbs, attributeName);

  if (!href) {
    return Uri.file(membersPathAbs);
  }

  const [targetFile = '', fragment = ''] = href.split('#');
  const targetPath = path.resolve(path.dirname(membersPathAbs), targetFile);

  return Uri.file(targetPath).with({ fragment });
}

function findMemberLink(membersPath: string, attributeName: string) {
  const file = fsFile(membersPath);
  if (!file.exists()) {
    return undefined;
  }

  const html = file.readAll().toString();
  const name = _.escapeRegExp(attributeName);
  const linkPattern = new RegExp(`<a href="([^"]+)"[^>]*>${name}</a>`);

  return linkPattern.exec(html)?.[1];
}

function findChangedPropertyLink(membersPath: string, signalName: string) {
  // 'widthChanged' -> 'width'
  const suffix = 'Changed';
  if (!signalName.endsWith(suffix)) {
    return undefined;
  }

  const propertyName = signalName.slice(0, -suffix.length);
  return findMemberLink(membersPath, propertyName);
}

function isOpenDocsArgs(x: unknown): x is OpenDocArgs {
  if (typeof x !== 'object' || x === null) {
    return false;
  }

  const r = x as Record<string, unknown>;
  return (r.language === 'qml' && isQmlDocTopic(r.topic))
    && typeof r.sourceUri === 'string';
}
