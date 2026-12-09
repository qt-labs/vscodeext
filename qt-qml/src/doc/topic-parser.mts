// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { QmlDocTopic, isQmlDocTopicKind } from './topic.mts';

interface MetaDocScope {
  kind: string;
  name: string;
}

interface ParsingContext {
  enclosingTypes: string[];
  enclosingGroup: string | undefined;
  bindingTarget:
    | {
        owner: string;
        member: string;
      }
    | undefined;
}

export function parseQmlDocTopic(tmScopes: string[]): QmlDocTopic | undefined {
  // note,
  // textmate scopes are expected to be ordered
  // from the outermost to the innermost like,
  // ['source.qml', 'meta.object.qml', ...]

  const scopes = createMetaDocScopes(tmScopes);
  const context = createParsingContext(scopes);
  const innermost = scopes.at(-1);
  if (!innermost || !isQmlDocTopicKind(innermost.kind)) {
    return undefined;
  }

  const kind = innermost.kind;
  const name = innermost.name;
  let owner = context.enclosingTypes.at(-1) ?? '';
  let member = groupedName(context.enclosingGroup, innermost.name);

  if (kind === 'enum' && context.bindingTarget) {
    // an enum value in a binding refers to the bound property,
    // where the value is documented:
    // e.g. 'AlignHCenter' in 'Label { horizontalAlignment: Text.AlignHCenter }'
    //   -> { owner: 'Label', member: 'horizontalAlignment' }
    owner = context.bindingTarget.owner;
    member = context.bindingTarget.member;
  }

  if (kind === 'qt-method' || kind === 'qt-property') {
    owner = 'Qt';
    member = name;
  }

  return { kind, name, owner, member };
}

// internal
function createMetaDocScopes(tmScopes: string[]): MetaDocScope[] {
  return tmScopes
    .filter((s) => s.startsWith('meta.doc.') && s.endsWith('.qml'))
    .map((s) => {
      const parts = s.split('.');
      return {
        kind: parts[2] ?? '',
        name: parts.slice(3, -1).join('.')
      };
    });
}

function createParsingContext(docScopes: MetaDocScope[]): ParsingContext {
  const enclosingTypes: string[] = [];
  let enclosingGroup: string | undefined;
  let bindingTarget: ParsingContext['bindingTarget'];

  for (const scope of docScopes) {
    switch (scope.kind) {
      case 'object':
        enclosingTypes.push(scope.name);
        enclosingGroup = undefined;
        break;

      case 'group':
        enclosingGroup = scope.name;
        break;

      case 'on-target':
        enclosingTypes.pop();
        break;

      case 'binding':
        bindingTarget = {
          owner: enclosingTypes.at(-1) ?? '',
          member: groupedName(enclosingGroup, scope.name)
        };
        break;

      default:
        break;
    }
  }

  return {
    enclosingTypes,
    enclosingGroup,
    bindingTarget
  };
}

function groupedName(group: string | undefined, attr: string) {
  // prefix the attribute with its property group, unless it has none,
  // is the group itself, or already starts with a type name.
  //
  // groupedName(undefined, 'width')       -> 'width'
  // groupedName('font', 'pixelSize')      -> 'font.pixelSize'
  // groupedName('font', 'font')           -> 'font'
  // groupedName('font', 'Foo.bar')        -> 'Foo.bar'

  const hasType = /^[A-Z]\w*\./.test(attr);

  return group === undefined || group === attr || hasType
    ? attr
    : `${group}.${attr}`;
}
