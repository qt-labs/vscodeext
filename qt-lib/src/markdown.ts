// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { MarkdownString } from 'vscode';

export interface MarkdownLinkInfo {
  command: string;
  arg: unknown;
  label: string;
  prefix?: string;
  suffix?: string;
}

export function createMarkdownString(c: MarkdownLinkInfo) {
  const url = createCommandUrl(c.command, c.arg);
  const link = createMarkdownLink(c.label, url);
  const text = `${c.prefix ?? ''} ${link} ${c.suffix ?? ''}`.trim();

  const md = new MarkdownString(text);
  md.isTrusted = true;
  md.supportThemeIcons = true;

  return md;
}

export function createMarkdownLink(label: string, url: string) {
  return `[${label}](${url})`;
}

export function createCommandUrl(command: string, arg: unknown) {
  const cmdStr = `command:${command}`;
  const argStr = encodeURIComponent(JSON.stringify(arg));

  return [cmdStr, argStr].join('?');
}
