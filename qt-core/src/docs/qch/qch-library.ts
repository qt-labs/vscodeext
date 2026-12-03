// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { fsDir } from '@/fs-utils';
import { QchReader } from '@/docs/qch/qch-reader';
import { ParamsObject } from 'sql.js';

export class QchLibrary {
  private constructor(
    private readonly _rootDir: string,
    private readonly _readers: QchReader[]
  ) {}

  public static async open(rootDir: string) {
    const files = fsDir(rootDir).findFiles('*.qch');
    const results = await Promise.allSettled(
      files.map(async (f) => QchReader.open(f))
    )

    const readers = results.flatMap((r) => {
      return (r.status === 'fulfilled') ? [r.value] : []
    });

    return new QchLibrary(rootDir, readers);
  }

  public get rootDir() {
    return this._rootDir;
  }

  public lookupIndex(name: string, fileNameLike?: string, anchor?: string) {
    const conds: string[] = [];
    const params: ParamsObject = {};

    function add(cond: string, pname: string, pvalue: string | undefined) {
      // note, '' is a valid value, e.g.
      // 'Anchor = ''' means the page itself, not a section
      if (pvalue !== undefined) {
        conds.push(cond);
        params[pname] = pvalue;
      }
    }

    add('Name = :name', ':name', name);
    add('Anchor = :anchor', ':anchor', anchor);
    add('FileName LIKE :fileNameLike', ':fileNameLike', fileNameLike);

    const table = 'IndexDetailView';
    const query = `
      SELECT *
        FROM ${table}
        WHERE ${conds.join(' AND ')}
      LIMIT 1
    `;

    for (const r of this._readers) {
      const hit = r.readIndexesFrom(query, params)[0];
      if (hit) {
        return hit;
      }
    }

    return undefined;
  }
}

// export function findQmlDocUri(docRoot: string, topic: QmlDocTopic) {
//   console.log(docRoot, topic);

//   // if (topic.kind === 'type') {

//   // }

//   return '';
//   // if (arg.kind === 'module') {
//   //   const { docPackage, entry } = await docs.findQmlModuleDocs(arg.moduleName);
//   //   if (!docPackage || !entry) {
//   //     return undefined;
//   //   }

//   //   return Uri.file(path.join(docPackage.fsPath, entry.filePathRel));
//   // }

//   // if (arg.kind === 'qtenum') {
//   //   const { docPackage, entry } = await docs.findIndexEntry(
//   //     `Qt::${arg.valueName}`
//   //   );
//   //   if (!docPackage || !entry) {
//   //     return undefined;
//   //   }

//   //   const docPath = path.join(docPackage.fsPath, entry.filePathRel);
//   //   return Uri.file(docPath).with({ fragment: entry.anchor ?? '' });
//   // }

//   // // 'T.Button' with 'import QtQuick.Templates as T' > 'Button'
//   // const typeName = arg.typeName.split('.').at(1) ?? '';
//   // const { docPackage, entry } = await docs.findQmlTypeDocs(typeName);
//   // if (!docPackage || !entry) {
//   //   return undefined;
//   // }

//   // if (arg.kind === 'attribute') {
//   //   return findMemberDocUri(
//   //     docPackage.fsPath,
//   //     entry.filePathRel,
//   //     arg.attributeName
//   //   );
//   // }

//   // return Uri.file(path.join(docPackage.fsPath, entry.filePathRel));
// }

// // import _ from 'lodash';
// // import * as path from 'path';
// // import { Uri } from 'vscode';

// // import { fsFile } from '@/fsutils';
// // import { type DocRoot } from '@/webview/qthelp/data/docroot';
// // import { type QmlTmScopeMatchResult } from './types';

// // // Finds the doc page of the hovered QML element in 'root'
// // export function resolveQmlDocUri(
// //   match: QmlTmScopeMatchResult,
// //   root: DocRoot
// // ): Uri | undefined {
// //   switch (match.kind) {
// //     case 'module':
// //       return findModulePage(root, match.moduleName);

// //     case 'qtenum':
// //       return root.findIndexEntry(`Qt::${match.valueName}`);

// //     case 'type':
// //       return root.findQmlTypePage(unqualified(match.typeName));

// //     case 'attribute': {
// //       const typePage = root.findQmlTypePage(unqualified(match.typeName));
// //       return typePage && findMemberUri(typePage, match.attributeName);
// //     }
// //   }
// // }

// // // helpers

// // // Not every import has its own module page, as 'QtQuick.Controls.Basic'
// // // (a style of 'QtQuick.Controls'), so fall back to the parent modules.
// // function findModulePage(root: DocRoot, moduleName: string) {
// //   const parts = moduleName.split('.');

// //   for (let n = parts.length; n > 0; n) {
// //     const page = root.findQmlModulePage(parts.slice(0, n).join('.'));
// //     if (page) {
// //       return page;
// //     }
// //   }

// //   return undefined;
// // }

// // // 'T.Button' with 'import QtQuick.Templates as T' > 'Button'
// // function unqualified(typeName: string) {
// //   return typeName.split('.').at(1) ?? '';
// // }

// // // The 'members.html' page links each attribute to its doc, which can be on
// // // the page of a base type
// // function findMemberUri(typePage: Uri, attributeName: string) {
// //   const membersPath = typePage.fsPath.replace(/\.html$/, 'members.html');
// //   const html = readFileIfExists(membersPath);
// //   if (html === undefined) {
// //     return typePage;
// //   }

// //   const href =
// //     findMemberLink(html, attributeName) ??
// //     findChangedPropertyLink(html, attributeName);
// //   if (!href) {
// //     return Uri.file(membersPath);
// //   }

// //   const [targetFile = '', fragment = ''] = href.split('#');
// //   const targetPath = path.resolve(path.dirname(membersPath), targetFile);

// //   return Uri.file(targetPath).with({ fragment });
// // }

// // // 'widthChanged' > 'width'
// // function findChangedPropertyLink(html: string, signalName: string) {
// //   const suffix = 'Changed';
// //   if (!signalName.endsWith(suffix)) {
// //     return undefined;
// //   }

// //   return findMemberLink(html, signalName.slice(0, suffix.length));
// // }

// // function findMemberLink(html: string, attributeName: string) {
// //   const name = _.escapeRegExp(attributeName);
// //   const linkPattern = new RegExp(`<a href="([^"]+)"[^>]*>${name}</a>`);

// //   return linkPattern.exec(html)?.[1];
// // }

// // function readFileIfExists(filePath: string) {
// //   const file = fsFile(filePath);
// //   return file.exists() ? file.readAll().toString() : undefined;
// // }
