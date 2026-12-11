// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { Disposable } from 'vscode';

import {
  CoreKey,
  QchService,
  QchDirHandle,
  QchKeywordFilter,
  QtWorkspaceConfigMessage
} from 'qt-lib';
import { coreAPI } from '@/extension';
import { getSqlJs } from './sqljs';
import { QchDirReader } from './dir-reader';

export function createQchService() {
  return new QchServiceImpl();
}

// internal
class QchServiceImpl implements QchService {
  private readonly _readers = new Map<string, Promise<QchDirReader>>();
  private _coreWatcher: Disposable | undefined;

  public async openDir(rootDir: string) {
    this._ensureCoreWatched();
    return Promise.resolve(new QchDirHandleImpl(rootDir, this));
  }

  public async readerOf(rootDir: string) {
    let reader = this._readers.get(rootDir);
    if (!reader) {
      reader = getSqlJs().then((sqlJs) => QchDirReader.open(sqlJs, rootDir));
      reader.catch(() => {
        this._readers.delete(rootDir);
      });

      this._readers.set(rootDir, reader);
    }

    return reader;
  }

  private _ensureCoreWatched() {
    if (this._coreWatcher || !coreAPI) {
      return;
    }

    this._coreWatcher = coreAPI.onValueChanged(
      (msg: QtWorkspaceConfigMessage) => {
        if (msg.config.has(CoreKey.SELECTED_QT_PATHS)) {
          this._disposeAllReaders();
        }
      }
    );
  }

  private _disposeAllReaders() {
    for (const reader of this._readers.values()) {
      reader.then(
        (dirReader) => {
          dirReader.dispose();
        },
        () => undefined
      );
    }

    this._readers.clear();
  }
}

class QchDirHandleImpl implements QchDirHandle {
  constructor(
    public readonly rootDir: string,
    private readonly _service: QchServiceImpl
  ) {}

  public async findIndexByKeyword(keyword: string, filter?: QchKeywordFilter) {
    try {
      const reader = await this._service.readerOf(this.rootDir);
      return reader.findIndexByKeyword(keyword, filter);
    } catch {
      return undefined;
    }
  }
}
