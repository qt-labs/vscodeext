// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

// A 'meta.doc.<kind>.<name>.qml' scope, added by the QML grammar to mark
// documentation targets: split it into the kind and the name, as doc info.
// The name may contain dots (e.g. 'QtQuick.Controls').
//
// Topic kinds, on a name: the innermost one becomes the topic.
//
// 'meta.doc.module.QtQuick.Controls.qml'
// 'meta.doc.type.Rectangle.qml'
// 'meta.doc.signal.clicked.qml'
// 'meta.doc.property.width.qml'
// 'meta.doc.enum.AlignHCenter.qml'
// 'meta.doc.qt-object.Qt.qml'
// 'meta.doc.qt-method.rgba.qml'
// 'meta.doc.qt-property.platform.qml'
// 'meta.doc.qt-enum.AlignTop.qml'
//
// Surrounding kinds, on a region around the cursor: never a topic, only the
// context for one (the enclosing type, group or binding).
//
// 'meta.doc.object.Rectangle.qml'
// 'meta.doc.group.font.qml'
// 'meta.doc.binding.width.qml'
// 'meta.doc.on-target.x.qml'

const topicKindNames = [
  'module',
  'type',
  'signal',
  'property',
  'enum',
  'qt-object',
  'qt-method',
  'qt-property',
  'qt-enum'
] as const;

export type QmlDocTopicKind = (typeof topicKindNames)[number];

export interface QmlDocTopic {
  kind: QmlDocTopicKind;
  name: string;
  owner: string;
  member: string;
}

export function isQmlDocTopicKind(x: unknown): x is QmlDocTopicKind {
  return (
    typeof x === 'string' && (topicKindNames as readonly string[]).includes(x)
  );
}
