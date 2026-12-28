// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as sinon from 'sinon';
import * as vscode from 'vscode';
import { expect } from 'chai';
import { QtProjectEvidence, QtProjectKind, telemetry } from 'qt-lib';

describe('qtProjectDetected telemetry', () => {
  let sb: sinon.SinonSandbox;
  let sendEvent: sinon.SinonStub;
  let folderCount = 0;

  // The reported folders are kept for the whole session, so every test uses
  // folders of its own.
  function newFolder(): vscode.WorkspaceFolder {
    const name = `qt-project-detected-${String(++folderCount)}`;
    return {
      uri: vscode.Uri.file(path.join(os.tmpdir(), name)),
      name,
      index: 0
    };
  }

  beforeEach(() => {
    sb = sinon.createSandbox();
    sendEvent = sb.stub(telemetry, 'sendEvent');
  });

  afterEach(() => {
    sb.restore();
  });

  it('sends the kind and the evidence', () => {
    telemetry.sendQtProjectDetected(
      newFolder(),
      QtProjectKind.Cpp,
      QtProjectEvidence.CMakeCodeModel
    );

    sinon.assert.calledOnceWithExactly(sendEvent, 'qtProjectDetected', {
      kind: 'cpp',
      evidence: 'cmakeCodeModel'
    });
  });

  it('sends a workspace folder only once per session', () => {
    const folder = newFolder();

    telemetry.sendQtProjectDetected(
      folder,
      QtProjectKind.Cpp,
      QtProjectEvidence.CMakeLists
    );
    telemetry.sendQtProjectDetected(
      folder,
      QtProjectKind.Cpp,
      QtProjectEvidence.CMakeCodeModel
    );

    sinon.assert.calledOnceWithExactly(sendEvent, 'qtProjectDetected', {
      kind: 'cpp',
      evidence: 'cmakeLists'
    });
  });

  it('sends every workspace folder', () => {
    for (const evidence of [
      QtProjectEvidence.PyProject,
      QtProjectEvidence.Interpreter
    ]) {
      telemetry.sendQtProjectDetected(
        newFolder(),
        QtProjectKind.Python,
        evidence
      );
    }

    expect(sendEvent.args).to.deep.equal([
      ['qtProjectDetected', { kind: 'python', evidence: 'pyproject' }],
      ['qtProjectDetected', { kind: 'python', evidence: 'interpreter' }]
    ]);
  });

  it('is suppressed by QT_SUPPRESS_TELEMETRY', () => {
    sendEvent.restore();
    sb.stub(process, 'env').value({
      ...process.env,
      QT_SUPPRESS_TELEMETRY: '1'
    });

    // The telemetry of the tests has no reporter, so sending would throw.
    expect(() => {
      telemetry.sendQtProjectDetected(
        newFolder(),
        QtProjectKind.Qml,
        QtProjectEvidence.QtFiles
      );
    }).to.not.throw();
  });

  it('asks for detection only where an event can still be sent', () => {
    const folder = newFolder();
    expect(telemetry.wantsQtProjectDetection(folder)).to.equal(
      vscode.env.isTelemetryEnabled
    );

    telemetry.sendQtProjectDetected(
      folder,
      QtProjectKind.Ui,
      QtProjectEvidence.QtFiles
    );

    expect(telemetry.wantsQtProjectDetection(folder)).to.be.false;
  });

  describe('by files', () => {
    const qmlFiles = '**/*.{qml,qmlproject}';
    let folder: vscode.WorkspaceFolder;

    function addFile(file: string) {
      const filePath = path.join(folder.uri.fsPath, file);
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, '');
    }

    beforeEach(() => {
      const directory = fs.mkdtempSync(
        path.join(os.tmpdir(), 'qt-project-detected-')
      );
      folder = { uri: vscode.Uri.file(directory), name: 'folder', index: 0 };
    });

    afterEach(() => {
      fs.rmSync(folder.uri.fsPath, { recursive: true, force: true });
    });

    it('sends the folders that contain a matching file', async () => {
      sb.stub(telemetry, 'wantsQtProjectDetection').returns(true);
      addFile(path.join('src', 'Main.qml'));

      await telemetry.sendQtProjectDetectedByFiles(
        folder,
        QtProjectKind.Qml,
        qmlFiles
      );

      sinon.assert.calledOnceWithExactly(sendEvent, 'qtProjectDetected', {
        kind: 'qml',
        evidence: 'qtFiles'
      });
    });

    it('does not send the folders without a matching file', async () => {
      sb.stub(telemetry, 'wantsQtProjectDetection').returns(true);
      addFile('main.py');

      await telemetry.sendQtProjectDetectedByFiles(
        folder,
        QtProjectKind.Qml,
        qmlFiles
      );

      sinon.assert.notCalled(sendEvent);
    });

    it('does not send where no event can be sent', async () => {
      sb.stub(telemetry, 'wantsQtProjectDetection').returns(false);
      addFile('Main.qml');

      await telemetry.sendQtProjectDetectedByFiles(
        folder,
        QtProjectKind.Qml,
        qmlFiles
      );

      sinon.assert.notCalled(sendEvent);
    });
  });
});
