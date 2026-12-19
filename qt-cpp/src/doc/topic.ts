// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

const topicKindNames = ['command', 'var-or-prop', 'policy', 'module'] as const;

export type CMakeDocTopicKind = (typeof topicKindNames)[number];

export interface CMakeDocTopic {
  kind: CMakeDocTopicKind;
  name: string;
}

export function isCMakeDocTopicKind(x: unknown): x is CMakeDocTopicKind {
  return (
    typeof x === 'string' && (topicKindNames as readonly string[]).includes(x)
  );
}
