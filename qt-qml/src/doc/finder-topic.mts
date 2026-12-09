// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { DocFindError } from './error.mts';
import {
  type DocFindResult,
  type QmlDocTopic,
  type QmlAttributeKind,
  type QmlGlobalKind
} from './types.mts';

export function fillDocTopic(r: DocFindResult) {
  const topic = parseQmlDocTopic(r.steps.tmScopes ?? []);
  if (!topic) {
    throw new DocFindError('no-doc-topic');
  }

  r.steps.docTopic = topic;
}

function parseQmlDocTopic(scopes: string[]) {
  return (
    parseModule(scopes) ??
    parseQtObject(scopes) ??
    parseEnumValue(scopes) ??
    parseAttribute(scopes) ??
    parseType(scopes)
  );
}

// parse
function parseModule(scopes: string[]): QmlDocTopic | undefined {
  const regex = /^meta\.doc\.module\.(.+)\.qml$/;
  const name = regex.exec(scopes.at(-1) ?? '')?.[1];
  if (!name) {
    return undefined;
  }

  return {
    kind: 'module',
    name
  };
}

function parseQtObject(scopes: string[]): QmlDocTopic | undefined {
  // 'Qt':           ... meta.doc.qt-object.qml
  // 'Qt.AlignLeft': ... meta.doc.qt-object.enum.AlignLeft.qml
  // 'qsTr':         ... meta.doc.qt-object.method.qsTr.qml
  const last = scopes.at(-1) ?? '';
  if (last === 'meta.doc.qt-object.qml') {
    return { kind: 'qt-object', name: 'Qt' };
  }

  const memberRegex =
    /^meta\.doc\.qt-object\.(enum|property|method)\.(.+)\.qml$/;
  const [, type = '', name = ''] = memberRegex.exec(last) ?? [];
  if (!type || !name) {
    return undefined;
  }

  return {
    kind: `qt-${type}` as QmlGlobalKind,
    name
  };
}

function parseEnumValue(scopes: string[]): QmlDocTopic | undefined {
  // Enum values have no anchors of their own. They are listed in the
  // documentation of the property they are assigned to, so use it.
  // Text { verticalAlignment: Text.AlignVCenter } -> Text.verticalAlignment
  if (!scopes.includes('variable.other.enummember.qml')) {
    return undefined;
  }

  const bindingRegex = /^meta\.doc\.binding\.(.+)\.qml$/;
  let bindingAt = -1;
  let binding: string | undefined;

  scopes.forEach((scope, i) => {
    const name = bindingRegex.exec(scope)?.[1];
    if (name) {
      bindingAt = i;
      binding = name;
    }
  });

  if (!binding) {
    return undefined;
  }

  // Layout.alignment: Text.AlignVCenter -> Layout.alignment
  const attached = /^([A-Z]\w*)\.(.+)$/.exec(binding);
  if (attached?.[1] && attached[2]) {
    return {
      kind: 'attached-prop',
      typeName: attached[1],
      name: attached[2]
    };
  }

  // the scopes outside the binding: the object and the group it belongs to
  const outer = scopes.slice(0, bindingAt);
  const typeName = findEnclosingTypeName(outer);
  if (!typeName) {
    return undefined;
  }

  return {
    kind: 'prop',
    typeName,
    name: prefixGroupIfAny(outer, binding)
  };
}

function parseAttribute(scopes: string[]): QmlDocTopic | undefined {
  const regex = /^meta\.doc\.member\.(.+)\.qml$/;
  const attr = regex.exec(scopes.at(-1) ?? '')?.[1];
  if (!attr) {
    return undefined;
  }

  const typeName = findEnclosingTypeName(scopes);
  if (!typeName) {
    return undefined;
  }

  return {
    kind: findAttributeKind(scopes),
    typeName,
    name: prefixGroupIfAny(scopes, attr)
  };
}

function parseType(scopes: string[]): QmlDocTopic | undefined {
  const typeRegex = /^meta\.doc\.type\.(.+)\.qml$/;
  const typeReferenceScopes = new Set([
    'entity.name.type.attached.qml', // 'Layout' in 'Layout.fillWidth'
    'storage.type.primitive.qml', // 'bool' in 'property bool x'
    'entity.name.type.qml' // 'Item' in 'property Item x', 'signal s(i: Item)'
  ]);

  const last = scopes.at(-1) ?? '';
  const isTypeReference = typeReferenceScopes.has(scopes.at(-2) ?? '');
  const referencedTypeName = typeRegex.exec(last)?.[1];
  if (isTypeReference && referencedTypeName) {
    return {
      kind: 'type',
      name: referencedTypeName
    };
  }

  if (last === 'entity.name.type.object.qml') {
    const name = findEnclosingTypeName(scopes);
    return name ? { kind: 'type', name } : undefined;
  }

  return undefined;
}

// helpers
function findEnclosingTypeName(scopes: string[]) {
  const types: string[] = [];
  const regex = /^meta\.doc\.type\.(.+)\.qml$/;

  for (const scope of scopes) {
    const name = regex.exec(scope)?.[1];
    if (name) {
      types.push(name);
    }
  }

  // Item { x: 100 }: 'x' belongs to the 'Item'
  // Item { Behavior on x { ... } }: 'x' belongs to the 'Item'
  const goUp = scopes.includes('meta.doc.on-target.qml');
  return goUp ? types.at(-2) : types.at(-1);
}

function findAttributeKind(scopes: string[]): QmlAttributeKind {
  const attached = isAttachedAttribute(scopes);
  if (scopes.includes('entity.name.function.handler.qml')) {
    return attached ? 'attached-signal-handler' : 'signal-handler';
  }

  return attached ? 'attached-prop' : 'prop';
}

function isAttachedAttribute(scopes: string[]) {
  // Layout.fillWidth: the attached type follows the attribute name scope
  // ... entity.other.attribute-name.qml meta.doc.type.Layout.qml ...
  const typeRegex = /^meta\.doc\.type\.(.+)\.qml$/;
  const attrNameAt = scopes.indexOf('entity.other.attribute-name.qml');
  return (
    attrNameAt >= 0 &&
    scopes.slice(attrNameAt + 1).some((s) => typeRegex.test(s))
  );
}

function prefixGroupIfAny(scopes: string[], attr: string) {
  // border { width: 2 }: width -> border.width

  let group: string | undefined;
  const typeRegex = /^meta\.doc\.type\.(.+)\.qml$/;
  const groupRegex = /^meta\.doc\.group\.(.+)\.qml$/;

  for (const scope of scopes) {
    if (typeRegex.test(scope)) {
      group = undefined; // a group belongs to the type before it
    }

    group = groupRegex.exec(scope)?.[1] ?? group;
  }

  return group === undefined || group === attr ? attr : `${group}.${attr}`;
}
