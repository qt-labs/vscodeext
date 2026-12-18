// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { fsFile } from '@/fs-utils';

export class QtProfilerDoc implements vscode.CustomDocument {
  constructor(private readonly _uri: vscode.Uri) {}

  // eslint-disable-next-line
  public dispose() {}

  get uri() {
    return this._uri;
  }

  // The "metadata" file of a Common Trace Format recording stands for the
  // folder it is in.
  public get isMetadataFile() {
    return path.basename(this._uri.fsPath) === 'metadata';
  }

  // Whether that file looks like CTF metadata, version 1 or 2, and not some
  // other file that happens to be called "metadata".
  public isCtfMetadata() {
    try {
      const fd = fs.openSync(this._uri.fsPath, 'r');
      try {
        const head = Buffer.alloc(32);
        const n = fs.readSync(fd, head, 0, head.length, 0);
        const text = head.subarray(0, n).toString('latin1');
        return (
          text.startsWith('\x1e{"type":"preamble"') || text.startsWith('/* CTF')
        );
      } finally {
        fs.closeSync(fd);
      }
    } catch {
      return false;
    }
  }

  // The folder or file that is the trace.
  public get tracePath() {
    return this.isMetadataFile
      ? path.dirname(this._uri.fsPath)
      : this._uri.fsPath;
  }

  // A trace that is a directory, such as a Common Trace Format recording.
  public get isFolder() {
    try {
      return fs.statSync(this.tracePath).isDirectory();
    } catch {
      return false;
    }
  }

  // Every file below the folder, with a path relative to it.
  public readFolder() {
    const root = this.tracePath;
    const files: { path: string; bytes: Uint8Array }[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) {
          walk(full);
        } else if (e.isFile()) {
          files.push({
            path: path.relative(root, full).split(path.sep).join('/'),
            bytes: new Uint8Array(fs.readFileSync(full))
          });
        }
      }
    };
    walk(root);
    return files;
  }

  public readAll() {
    return fsFile(this.uri.path).readAll();
  }
}
