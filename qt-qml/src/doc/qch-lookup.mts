// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as path from 'path';

import {
  fsFile,
  getCoreApi,
  type QchIndexQuery,
  type QchDirHandle,
  type QchIndexEntry
} from 'qt-lib';
import { type QmlDocTopic } from './topic.mts';

export async function lookupQchEntry(docsDir: string, topic: QmlDocTopic) {
  const core = await getCoreApi();
  const qchDir = await core?.services.qch.openDir(docsDir);
  if (!qchDir) {
    throw new Error(`Cannot open the QCH directory: ${docsDir}`);
  }

  const lookup = new QchLookup(qchDir, topic);
  return await lookup.lookupQch();
}

// internal
class QchLookup {
  constructor(
    private readonly _qch: QchDirHandle,
    private readonly _topic: QmlDocTopic
  ) {}

  async lookupQch(): Promise<QchIndexEntry | undefined> {
    switch (this._topic.kind) {
      case 'module':
        return await this._findModulePage(this._topic.name);

      case 'type':
      case 'qt-object':
        return await this._findTypePage(baseTypeName(this._topic.name));

      case 'signal':
      case 'property':
      case 'enum':
      case 'qt-method':
      case 'qt-property':
        return await this._findMemberPage(
          this._topic.owner,
          this._topic.member
        );

      case 'qt-enum':
        return await this._findQch({ keyword: `Qt::${this._topic.name}` });

      default:
        return undefined;
    }
  }

  private async _findModulePage(name: string) {
    const parts = name.split('.');

    for (let n = parts.length; n > 0; n--) {
      const keyword = parts.slice(0, n).join('.');
      const found = await this._findQch({
        keyword,
        fileNameLike: '%-qmlmodule.html'
      });

      if (found) {
        return found;
      }
    }

    return undefined;
  }

  private async _findTypePage(name: string) {
    return this._findQch({
      keyword: name,
      fileNameLike: 'qml-%',
      anchor: 'none'
    });
  }

  private async _findMemberPage(owner: string, member: string) {
    const attached = /^([A-Z]\w*)\.(.+)$/.exec(member);
    const typeName = baseTypeName(attached?.[1] ?? owner);
    const attr = (attached?.[2] ?? member).replace(/Changed$/, '');
    if (!typeName) {
      return undefined;
    }

    const type = await this._findTypePage(typeName);
    if (!type) {
      return undefined;
    }

    const membersRel = type.filePathRel.replace(/\.html$/, '-members.html');
    const file = fsFile(path.join(this._qch.rootDir, membersRel));
    if (!file.exists()) {
      return undefined;
    }

    const escaped = attr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`<a href="([^"]+)"[^>]*>${escaped}</a>`);
    const membersDocAll = file.readAll().toString();
    const hit = regex.exec(membersDocAll)?.[1];
    if (!hit) {
      return undefined;
    }

    const [linkRel = '', anchor = ''] = hit.split('#');
    const filePathRel = path.join(path.dirname(membersRel), linkRel);
    const title =
      filePathRel === type.filePathRel
        ? type.title
        : await this._findPageTitle(attr, filePathRel);

    return {
      name: attr,
      title,
      filePathRel,
      anchor
    } as QchIndexEntry;
  }

  private async _findPageTitle(keyword: string, filePathRel: string) {
    const found = await this._findQch({
      keyword,
      fileNameLike: path.basename(filePathRel)
    });

    return found?.title ?? '';
  }

  private async _findQch(query: QchIndexQuery) {
    return (await this._qch.findIndex(query, 1))[0];
  }
}

// helpers
function baseTypeName(typeName: string) {
  // drop the module qualifier from a type name, like:
  // 'T.Button'  -> 'Button'
  // 'Rectangle' -> 'Rectangle'

  return typeName.split('.').at(-1) ?? typeName;
}
