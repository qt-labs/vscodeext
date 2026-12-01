// // Copyright (C) 2026 The Qt Company Ltd.
// // SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

// import _ from 'lodash';
// import * as path from 'path';
// import { Uri } from 'vscode';

// import { fsFile } from '@/fs-utils';
// import { type DocRoot } from '@/webview/qt-help/data/doc-root';
// import { type QmlTmScopeMatchResult } from './types';

// // Finds the doc page of the hovered QML element in 'root'
// export function resolveQmlDocUri(
//   match: QmlTmScopeMatchResult,
//   root: DocRoot
// ): Uri | undefined {
//   switch (match.kind) {
//     case 'module':
//       return findModulePage(root, match.moduleName);

//     case 'qt-enum':
//       return root.findIndexEntry(`Qt::${match.valueName}`);

//     case 'type':
//       return root.findQmlTypePage(unqualified(match.typeName));

//     case 'attribute': {
//       const typePage = root.findQmlTypePage(unqualified(match.typeName));
//       return typePage && findMemberUri(typePage, match.attributeName);
//     }
//   }
// }

// // helpers

// // Not every import has its own module page, as 'QtQuick.Controls.Basic'
// // (a style of 'QtQuick.Controls'), so fall back to the parent modules.
// function findModulePage(root: DocRoot, moduleName: string) {
//   const parts = moduleName.split('.');

//   for (let n = parts.length; n > 0; n--) {
//     const page = root.findQmlModulePage(parts.slice(0, n).join('.'));
//     if (page) {
//       return page;
//     }
//   }

//   return undefined;
// }

// // 'T.Button' with 'import QtQuick.Templates as T' -> 'Button'
// function unqualified(typeName: string) {
//   return typeName.split('.').at(-1) ?? '';
// }

// // The '-members.html' page links each attribute to its doc, which can be on
// // the page of a base type
// function findMemberUri(typePage: Uri, attributeName: string) {
//   const membersPath = typePage.fsPath.replace(/\.html$/, '-members.html');
//   const html = readFileIfExists(membersPath);
//   if (html === undefined) {
//     return typePage;
//   }

//   const href =
//     findMemberLink(html, attributeName) ??
//     findChangedPropertyLink(html, attributeName);
//   if (!href) {
//     return Uri.file(membersPath);
//   }

//   const [targetFile = '', fragment = ''] = href.split('#');
//   const targetPath = path.resolve(path.dirname(membersPath), targetFile);

//   return Uri.file(targetPath).with({ fragment });
// }

// // 'widthChanged' -> 'width'
// function findChangedPropertyLink(html: string, signalName: string) {
//   const suffix = 'Changed';
//   if (!signalName.endsWith(suffix)) {
//     return undefined;
//   }

//   return findMemberLink(html, signalName.slice(0, -suffix.length));
// }

// function findMemberLink(html: string, attributeName: string) {
//   const name = _.escapeRegExp(attributeName);
//   const linkPattern = new RegExp(`<a href="([^"]+)"[^>]*>${name}</a>`);

//   return linkPattern.exec(html)?.[1];
// }

// function readFileIfExists(filePath: string) {
//   const file = fsFile(filePath);
//   return file.exists() ? file.readAll().toString() : undefined;
// }
