// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

export type QmlDocTopic =
  | { kind: 'module'; moduleName: string } // 'import QtQuick.Layouts'
  | { kind: 'type'; typeName: string } // 'Item'
  | {
      kind: 'attribute';
      typeName: string;
      attributeName: string;
      attached: boolean; // 'fillWidth' in 'Layout.fillWidth'
      signalHandler: boolean; // 'onClicked': attributeName is 'clicked'
    }
  | { kind: 'qt-enum'; valueName: string }; // 'Qt.AlignLeft' -> 'AlignLeft'

export function isQmlDocTopic(x: unknown): x is QmlDocTopic {
  if (typeof x !== 'object' || x === null) {
    return false;
  }

  const r = x as Record<string, unknown>;

  switch (r.kind) {
    case 'type':
      return typeof r.typeName === 'string';

    case 'attribute':
      return (
        typeof r.typeName === 'string' &&
        typeof r.attributeName === 'string' &&
        typeof r.attached === 'boolean' &&
        typeof r.signalHandler === 'boolean'
      );

    case 'module':
      return typeof r.moduleName === 'string';

    case 'qt-enum':
      return typeof r.valueName === 'string';

    default:
      return false;
  }
}

export function identifyQmlDocTopic(scopes: string[]) {
  return (
    identifyModule(scopes) ??
    identifyQtEnum(scopes) ??
    identifyAttribute(scopes) ??
    identifyType(scopes)
  );
}

// identify
function identifyModule(scopes: string[]): QmlDocTopic | undefined {
  const regex = /^meta\.doc\.module\.(.+)\.qml$/;
  const moduleName = regex.exec(scopes.at(-1) ?? '')?.[1];
  if (!moduleName) {
    return undefined;
  }

  return {
    kind: 'module',
    moduleName
  };
}

function identifyQtEnum(scopes: string[]): QmlDocTopic | undefined {
  const regex = /^meta\.doc\.qt-enum\.(.+)\.qml$/;
  const valueName = regex.exec(scopes.at(-1) ?? '')?.[1];
  if (!valueName) {
    return undefined;
  }

  return {
    kind: 'qt-enum',
    valueName
  };
}

function identifyAttribute(scopes: string[]): QmlDocTopic | undefined {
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
    kind: 'attribute',
    typeName,
    attributeName: prefixGroupIfAny(scopes, attr),
    attached: isAttachedAttribute(scopes),
    signalHandler: scopes.includes('entity.name.function.handler.qml')
  };
}

function identifyType(scopes: string[]): QmlDocTopic | undefined {
  const typeRegex = /^meta\.doc\.type\.(.+)\.qml$/;
  const typeReferenceScopes = new Set([
    'entity.name.type.attached.qml', // 'Layout' in 'Layout.fillWidth'
    'storage.type.primitive.qml', // 'bool' in 'property bool x'
    'entity.name.type.qml', // 'Item' in 'property Item x', 'signal s(i: Item)'
    'support.class.qt.qml' // 'Qt' in 'Qt.rgba()'
  ]);

  const last = scopes.at(-1) ?? '';
  const isTypeReference = typeReferenceScopes.has(scopes.at(-2) ?? '');
  const referencedTypeName = typeRegex.exec(last)?.[1];
  if (isTypeReference && referencedTypeName) {
    return {
      kind: 'type',
      typeName: referencedTypeName
    };
  }

  if (last === 'entity.name.type.object.qml') {
    const typeName = findEnclosingTypeName(scopes);
    return typeName ? { kind: 'type', typeName } : undefined;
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
  // font { family: qsTr("x") }: qsTr -> Qt.qsTr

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
