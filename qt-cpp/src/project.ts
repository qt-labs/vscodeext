// Copyright (C) 2024 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as vscode from 'vscode';
import * as cmakeApi from 'vscode-cmake-tools';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { isEmpty, isEqual } from 'lodash';

import { WorkspaceStateManager } from '@/state';
import { coreAPI, kitManager, projectManager } from '@/extension';
import {
  CoreKey,
  createLogger,
  findQtPathsInInstallationPath,
  host,
  QtProjectEvidence,
  QtProjectKind,
  QtWorkspaceConfigMessage,
  QtWorkspaceFeatures,
  searchForQtPathsInVCPKG,
  telemetry
} from 'qt-lib';
import { Project, ProjectManager } from 'qt-lib';
import {
  getActiveFolder,
  getQtInsRoot,
  getQtPathsExe,
  getSelectedKit,
  IsQtKit
} from '@cmd/register-qt-path';
import { analyzeKit, Kit as CMakeKit } from '@/kit-manager';
import * as cmakeFileApi from '@/cmake-file-api';
import { QtVersionFromKit, isValidAndString } from '@/util/util';
import { cmakeListsUseQt, hasCMakeSources } from '@/util/cmake-sources';

const logger = createLogger('project');

interface target {
  name: string;
  filePath: string;
}

export async function createCppProject(
  folder: vscode.WorkspaceFolder,
  context: vscode.ExtensionContext
) {
  logger.info('Creating project:"' + folder.uri.fsPath + '"');
  const api = await cmakeApi.getCMakeToolsApi(cmakeApi.Version.latest);
  let cmakeProject: cmakeApi.Project | undefined;
  if (api) {
    cmakeProject = await api.getProject(folder.uri);
  }
  const buildDir = await cmakeProject?.getBuildDirectory();
  if (!cmakeProject) {
    logger.error('CMake project is not found for folder: ' + folder.uri.fsPath);
    throw new Error(
      'CMake project is not found for folder: ' + folder.uri.fsPath
    );
  }

  return Promise.resolve(
    new CppProject(folder, context, cmakeProject, buildDir)
  );
}

export async function getActiveProject() {
  const activeFolder = await getActiveFolder();
  if (!activeFolder) {
    return undefined;
  }
  return projectManager.getProject(activeFolder);
}

export enum CppProjectType {
  Kit = 'Kit',
  Presets = 'CMakePresets'
}

// Project class represents a workspace folder in the extension.
export class CppProject implements Project {
  private readonly _type: CppProjectType | undefined;
  private readonly _disposables: vscode.Disposable[] = [];
  private readonly _stateManager: WorkspaceStateManager;
  private readonly _cmakeProject: cmakeApi.Project | undefined;
  private _buildDir: string | undefined;
  constructor(
    private readonly _folder: vscode.WorkspaceFolder,
    readonly _context: vscode.ExtensionContext,
    cmakeProject: cmakeApi.Project,
    buildDir: string | undefined
  ) {
    this._cmakeProject = cmakeProject;
    this._stateManager = new WorkspaceStateManager(_context, _folder);
    this._buildDir = buildDir;

    const usePresets = this._cmakeProject.useCMakePresets;

    if (usePresets) {
      logger.info('Using CMake presets');
      telemetry.sendConfig('UsingCMakePresets');
      this._type = CppProjectType.Presets;
    } else {
      logger.info('Using Kit configuration');
      telemetry.sendConfig('UsingKitConfiguration');
      this._type = CppProjectType.Kit;
    }
    logger.info(
      `Project type for ${this._folder.uri.fsPath} is ${this._type.toString()}`
    );
    const onSelectedConfigurationChangedHandler =
      this._cmakeProject.onSelectedConfigurationChanged(
        async (configurationType: cmakeApi.ConfigurationType) => {
          await this.onSelectedConfigurationChanged(configurationType);
        }
      );
    const onCodeModelChangedHandler = this._cmakeProject.onCodeModelChanged(
      async () => {
        await this.onCodeModelChanged();
      }
    );

    this._disposables.push(onCodeModelChangedHandler);
    this._disposables.push(onSelectedConfigurationChangedHandler);
    void this.reportQtInCMakeLists();
  }
  private async onCodeModelChanged() {
    if (!this._cmakeProject) {
      throw new Error('CMake project is not defined');
    }
    const prevbuildDir = this._buildDir;
    const currentBuildDir = await this._cmakeProject.getBuildDirectory();
    if (prevbuildDir !== currentBuildDir) {
      logger.info('Build directory changed:', currentBuildDir ?? 'undefined');
      this._buildDir = currentBuildDir;
      const message = new QtWorkspaceConfigMessage(this.folder);
      coreAPI?.setValue(this.folder, CoreKey.BUILD_DIR, currentBuildDir);
      message.config.add(CoreKey.BUILD_DIR);
      logger.info(`Notifying coreAPI with message: ${message.toString()}`);
      coreAPI?.notify(message);
    }
    // Obtain used Qt modules if telemetry is enabled
    if (vscode.env.isTelemetryEnabled) {
      await this.obtainUsedQtModules();
      // Fall back to CMakeLists.txt where the code model shows no Qt.
      await this.reportQtInCMakeLists();
    }
  }
  private async onSelectedConfigurationChanged(
    configurationType: cmakeApi.ConfigurationType
  ) {
    logger.info(
      `Selected configuration changed: ${configurationType.toString()} for project: ${this._folder.uri.fsPath}`
    );
    logger.info(
      `useCMakePresets: ${String(this._cmakeProject?.useCMakePresets ?? '')} for project: ${this._folder.uri.fsPath}`
    );
    switch (configurationType) {
      case cmakeApi.ConfigurationType.Kit:
        await this.onKitConfigurationChanged();
        break;
      case cmakeApi.ConfigurationType.ConfigurePreset:
        await this.onConfigurePresetsChanged();
        break;
      case cmakeApi.ConfigurationType.BuildPreset:
        // Do nothing for build preset change
        break;
    }
  }
  get type() {
    return this._type;
  }
  private async onConfigurePresetsChanged() {
    if (!this._cmakeProject?.configurePreset) {
      throw new Error('Configure preset is not defined');
    }
    const message = new QtWorkspaceConfigMessage(this.folder);
    const configEntries: [string, string | undefined][] = [
      [CoreKey.SELECTED_QT_PATHS, await this.getQtPathsExeFromPreset()],
      [CoreKey.BUILD_DIR, await this._cmakeProject.getBuildDirectory()]
    ];
    for (const [key, value] of configEntries) {
      coreAPI?.setValue(this.folder, key, value);
      message.config.add(key);
      logger.info(
        `Setting ${key} for ${this.folder.uri.fsPath} to ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`
      );
    }
    coreAPI?.notify(message);
  }
  async getToolchainFile() {
    if (this._type === CppProjectType.Kit) {
      const kit = await getSelectedKit(this._folder);
      if (kit) {
        return kit.toolchainFile;
      }
    } else if (this._type === CppProjectType.Presets) {
      const presets = this._cmakeProject?.configurePreset;
      if (!presets) {
        return undefined;
      }
      const toolchainFile =
        presets.toolchainFile ??
        presets.cacheVariables?.CMAKE_TOOLCHAIN_FILE ??
        presets.environment?.CMAKE_TOOLCHAIN_FILE;
      if (toolchainFile && typeof toolchainFile === 'string') {
        return toolchainFile;
      }
    }
    return undefined;
  }

  /**
   * The C++ compiler that the selected configure preset names, or its C
   * compiler without one. Undefined when the preset leaves the compiler to
   * CMake.
   */
  getCompilerFromPreset() {
    const cacheVariables = this._cmakeProject?.configurePreset?.cacheVariables;
    for (const key of ['CMAKE_CXX_COMPILER', 'CMAKE_C_COMPILER']) {
      const variable = cacheVariables?.[key];
      const value =
        variable && typeof variable === 'object' ? variable.value : variable;
      if (value && typeof value === 'string') {
        return value;
      }
    }
    return undefined;
  }

  async getInstallationPathFromPreset() {
    const preset = this._cmakeProject?.configurePreset;
    if (!preset) {
      return undefined;
    }
    const qtInstallationPath = CppProject.getVendorValue(
      this._cmakeProject.configurePreset,
      'VSCODE_QT_INSTALLATION'
    ) as string | undefined;
    if (qtInstallationPath) {
      if (isValidAndString(qtInstallationPath)) {
        return qtInstallationPath;
      }
    }
    const keys = [
      'CMAKE_PREFIX_PATH',
      'QT_ADDITIONAL_PACKAGES_PREFIX_PATH',
      'QT_PACKAGES_PREFIX_PATH',
      'Qt6_ROOT',
      'Qt_ROOT',
      'QTDIR'
    ];

    for (const key of keys) {
      const value = preset.cacheVariables?.[key];
      if (value && typeof value === 'string') {
        return value;
      }
    }
    if (preset.environment) {
      for (const key of keys) {
        const value = preset.environment[key];
        if (value && typeof value === 'string') {
          return value;
        }
      }
    }

    for (const version of ['Qt6', 'Qt5']) {
      const dirKey = `${version}_DIR`;
      // Example D:/Qt/6.7.2/msvc2019_64/lib/cmake/Qt6
      // /home/orkun/Qt/6.9.0/gcc_64/lib/cmake/Qt6
      const isValidQtDir = (dir: string) => {
        if (dir && typeof dir === 'string') {
          if (dir.endsWith(pathToRemove)) {
            return dir.slice(0, dir.length - pathToRemove.length - 1);
          }
        }
        return undefined;
      };

      const pathToRemove = path.join('lib', 'cmake', version);
      const dirValue = preset.cacheVariables?.[dirKey];
      if (dirValue && typeof dirValue === 'string') {
        const validDir = isValidQtDir(dirValue);
        if (validDir) {
          return validDir;
        }
      }
      if (preset.environment) {
        const envDirValue = preset.environment[dirKey];
        if (envDirValue && typeof envDirValue === 'string') {
          if (envDirValue.endsWith(pathToRemove)) {
            return envDirValue.slice(
              0,
              envDirValue.length - pathToRemove.length - 1
            );
          }
        }
      }
    }
    // Try to find Qt installation from toolchain file
    const officialToolchainFileName = 'qt.toolchain.cmake';
    const toolchainFile = await this.getToolchainFile();
    if (toolchainFile) {
      const toolchainFileName = path.basename(toolchainFile);
      if (toolchainFileName === officialToolchainFileName) {
        const pathToRemove = path.join('lib', 'cmake', 'Qt6');
        const toolchainDir = path.dirname(toolchainFile);
        const installationPath = toolchainDir.slice(
          0,
          toolchainDir.length - pathToRemove.length - 1
        );
        return installationPath;
      }
    }

    return undefined;
  }

  private async onKitConfigurationChanged() {
    const kit = await getSelectedKit(this.folder);
    if (vscode.env.isTelemetryEnabled && kit) {
      analyzeKit(kit);
    }
    const message = new QtWorkspaceConfigMessage(this.folder);

    const selectedQtPaths = await this.getQtPaths(kit);
    coreAPI?.setValue(this.folder, CoreKey.SELECTED_QT_PATHS, selectedQtPaths);
    message.config.add(CoreKey.SELECTED_QT_PATHS);
    logger.info(`Notifying coreAPI with message: ${message.toString()}`);
    coreAPI?.notify(message);
  }

  private async obtainUsedQtModules() {
    if (!this._cmakeProject) {
      throw new Error('CMake project is not defined');
    }
    if (!this._cmakeProject.codeModel) {
      throw new Error('Code model is not defined');
    }
    // Obtain used Qt modules
    const buildDir = await this._cmakeProject.getBuildDirectory();
    if (!buildDir) {
      logger.warn(
        'Build directory is not defined. Cannot obtain used Qt modules.'
      );
      return;
    }
    const buildType = await this._cmakeProject.getActiveBuildType();
    if (!buildType) {
      logger.warn('Build type is not defined. Cannot obtain used Qt modules.');
      return;
    }

    const configurations = this._cmakeProject.codeModel.configurations;
    // Get all projects from configurations
    const projects = configurations.flatMap((c) => c.projects);

    // Filter out targets which are not UTILITY, and assign wtih name as string
    const targets: string[] = [];
    for (const project of projects) {
      targets.push(
        ...project.targets
          .filter((t) => t.type !== 'UTILITY')
          .map((t) => t.name)
      );
    }

    // .cmake/api/v1/reply
    const cmakeFileApiPath = path.join(
      buildDir,
      '.cmake',
      'api',
      'v1',
      'reply'
    );
    // Filter out json files in cmakeFileApiPath
    const jsonFiles = await vscode.workspace.fs.readDirectory(
      vscode.Uri.file(cmakeFileApiPath)
    );

    // Filter out json files starting with "target-<targetName>-<buildType>"
    const targetJsonFiles: target[] = [];
    for (const file of jsonFiles) {
      for (const target of targets) {
        if (file[0].startsWith(`target-${target}-${buildType}`)) {
          targetJsonFiles.push({
            name: target,
            filePath: path.join(cmakeFileApiPath, file[0])
          });
        }
      }
    }
    // macOS framework names (e.g. QtCore) do not contain the major version
    const majorVersion = host.isMacOS
      ? await this.getMajorQtVersion()
      : undefined;
    if (host.isMacOS && !majorVersion) {
      logger.warn('Cannot determine the major Qt version for Qt modules.');
    }
    let changed = false;
    for (const t of targetJsonFiles) {
      let modules = CppProject.parseCmakeFileApi(t.filePath, buildType);
      if (isEmpty(modules)) {
        continue;
      }
      modules = modules.map((module) =>
        CppProject.refineModuleName(module, majorVersion)
      );
      // Remove duplicates
      modules = [...new Set(modules)];

      const qtModules = modules.filter((module) => module.startsWith('Qt'));
      if (qtModules.length > 0) {
        telemetry.sendConfig('CppProjectUsedQtModules', {
          qtmodules: qtModules.join(',')
        });
        telemetry.sendQtProjectDetected(
          this.folder,
          QtProjectKind.Cpp,
          QtProjectEvidence.CMakeCodeModel
        );
      }

      const prevModules = this.getStateManager().getModules();
      const targetModules = prevModules.get(t.name);
      // First time setting modules or modules changed
      if (!targetModules || !isEqual(targetModules, modules)) {
        prevModules.set(t.name, modules);
        const targetId = crypto
          .createHash('sha1')
          .update(this.folder.uri.fsPath + t.name)
          .digest('hex');

        telemetry.sendEvent('QtModules', {
          targetId: targetId,
          qtmodules: modules.join(',')
        });
        changed = true;
        await this.getStateManager().setModules(prevModules);
      }
    }
    if (changed) {
      await this.CleanupTargetsForTelemetry(targets);
    }
  }
  /**
   * Report that the project uses Qt if its CMakeLists.txt files show it.
   * This covers the projects that the code model does not: the ones that
   * CMake Tools has not configured yet or cannot configure.
   */
  private async reportQtInCMakeLists() {
    if (
      !telemetry.wantsQtProjectDetection(this.folder) ||
      !this.hasCMakeSources()
    ) {
      return;
    }
    const usesQt = await cmakeListsUseQt(
      this.folder.uri.fsPath,
      this.getConfiguredSourceDirectory()
    );
    if (usesQt) {
      telemetry.sendQtProjectDetected(
        this.folder,
        QtProjectKind.Cpp,
        QtProjectEvidence.CMakeLists
      );
    }
  }
  private async CleanupTargetsForTelemetry(targets: string[]) {
    // Delete non-existing targets from state
    const currentModules = this.getStateManager().getModules();
    const currentTargets = Array.from(currentModules.keys());
    const targetsToDelete = currentTargets.filter(
      (target) => !targets.includes(target)
    );
    for (const target of targetsToDelete) {
      currentModules.delete(target);
    }
    if (targetsToDelete.length > 0) {
      await this.getStateManager().setModules(currentModules);
    }
  }
  async getMajorQtVersion(silent = true) {
    let version: string | undefined;
    if (this._type === CppProjectType.Presets) {
      const qtpaths = await this.getQtPaths();
      if (qtpaths) {
        version = coreAPI?.getQtInfoFromPath(qtpaths).info?.get('QT_VERSION');
      }
    } else {
      // CppProjectType.Kit
      const kit = await getSelectedKit(this.folder, silent);
      if (kit && IsQtKit(kit)) {
        version = QtVersionFromKit(kit);
      }
    }
    return version?.split('.')[0];
  }
  private static refineModuleName(name: string, majorVersion?: string) {
    let refinedName = name;
    // Remove "lib" prefix
    if (refinedName.startsWith('lib')) {
      refinedName = refinedName.slice(3);
    }
    // Remove architecture suffix
    const architectureSuffixes = [
      '_arm64-v8a',
      '_armeabi-v7a',
      '_x86_64',
      '_x86'
    ];
    for (const suffix of architectureSuffixes) {
      if (refinedName.endsWith(suffix)) {
        refinedName = refinedName.slice(0, -suffix.length);
        break;
      }
    }
    // Qt6Xml_TP should be refined to Qt6Xml
    // We should remove any trailing suffixes after an underscore
    const underscoreIndex = refinedName.indexOf('_');
    if (underscoreIndex !== -1) {
      refinedName = refinedName.slice(0, underscoreIndex);
    }
    if (majorVersion) {
      // Skip names that already have a version (Qt6Core), but not Qt3DCore
      refinedName = refinedName.replace(/^Qt(?![56])/, `Qt${majorVersion}`);
    }
    return refinedName;
  }
  private static parseCmakeFileApi(file: string, buildType: string) {
    try {
      const fileContent = fs.readFileSync(file, 'utf8');
      const jsonContent = JSON.parse(fileContent) as cmakeFileApi.Target;
      let frameworks: string[] = [];
      if (host.isMacOS) {
        frameworks = CppProject.parseCmakeFileApiContentMacOS(jsonContent);
      } else if (host.isLinux) {
        frameworks = CppProject.parseCmakeFileApiContentLinux(jsonContent);
      } else if (host.isWindows) {
        frameworks = CppProject.parseCmakeFileApiContentWindows(
          jsonContent,
          buildType
        );
      }
      return frameworks;
    } catch (error) {
      logger.info(
        `Cannot parse CMake file API JSON file: ${file}. ${String(error)}`
      );
      return [];
    }
  }
  private static parseCmakeFileApiContentLinux(content: cmakeFileApi.Target) {
    try {
      const frameworks: string[] = [];
      for (const commandFragment of content.link.commandFragments) {
        if (commandFragment.role !== 'libraries') {
          continue;
        }
        const splitFragment = commandFragment.fragment.split(',');
        const filteredFragment = splitFragment.filter((fragment) => {
          return fragment.includes('libQt');
        });
        if (filteredFragment.length === 0) {
          continue;
        }
        const refinedFragments = filteredFragment.map((fragment) => {
          // Remove the path and extension and get the name without lib prefix
          const name = path.parse(fragment).name;
          const refinedName = name.replace('lib', '');
          // Cut until the first dot
          const dotIndex = refinedName.indexOf('.');
          const finalName =
            dotIndex !== -1 ? refinedName.slice(0, dotIndex) : refinedName;
          return finalName;
        });
        frameworks.push(...refinedFragments);
      }
      return frameworks;
    } catch (error) {
      logger.warn(
        `Error parsing CMake file API JSON content. Error: ${String(error)}`
      );
      return [];
    }
  }
  private static parseCmakeFileApiContentWindows(
    content: cmakeFileApi.Target,
    buildType: string
  ) {
    try {
      const frameworks: string[] = [];
      for (const commandFragment of content.link.commandFragments) {
        if (commandFragment.role !== 'libraries') {
          continue;
        }
        const splitFragment = commandFragment.fragment.split(',');
        const filteredFragment = splitFragment.filter((fragment) => {
          return fragment.includes('Qt6') || fragment.includes('Qt5');
        });
        const refinedFragments = filteredFragment.map((fragment) => {
          // Remove the path and extension
          const name = path.parse(fragment).name;
          // Remove debug suffix
          if (
            (buildType === 'Debug' || buildType === 'RelWithDebInfo') &&
            name.endsWith('d')
          ) {
            return name.slice(0, -1);
          }
          return name;
        });
        frameworks.push(...refinedFragments);
      }
      return frameworks;
    } catch (error) {
      logger.warn(
        `Error parsing CMake file API JSON content. Error: ${String(error)}`
      );
      return [];
    }
  }
  private static parseCmakeFileApiContentMacOS(content: cmakeFileApi.Target) {
    try {
      const frameworks: string[] = [];
      for (const compileGroup of content.compileGroups) {
        for (const framework of compileGroup.frameworks) {
          if (framework.path) {
            const name = path.parse(framework.path).name;
            // Check if the framework is a Qt module
            if (name.startsWith('Qt')) {
              frameworks.push(name);
            }
          }
        }
      }
      return frameworks;
    } catch (error) {
      logger.warn(
        `Error parsing CMake file API JSON content. Error: ${String(error)}`
      );
      return [];
    }
  }
  async getInstallationPathFromKit(kit?: CMakeKit) {
    kit ??= await getSelectedKit(this.folder, true);
    if (!kit) {
      return undefined;
    }
    const installationPath = getQtInsRoot(kit);
    if (installationPath) {
      return installationPath;
    }
    return undefined;
  }
  async getInstallationPath() {
    if (this._type === CppProjectType.Kit) {
      const selectedKitPath = await this.getInstallationPathFromKit();
      if (selectedKitPath) {
        return selectedKitPath;
      }
    } else if (this._type === CppProjectType.Presets) {
      return this.getInstallationPathFromPreset();
    }
    return undefined;
  }
  async getSourceDirectory(): Promise<string | undefined> {
    const installationPath = await this.getInstallationPath();
    if (!installationPath) {
      return undefined;
    }
    const versionDir = path.dirname(installationPath);
    return path.join(versionDir, 'Src');
  }
  async getQtPathsExeFromKit(kit?: CMakeKit) {
    kit ??= await getSelectedKit(this.folder, true);
    if (!kit) {
      return undefined;
    }
    const qtPathsExe = getQtPathsExe(kit);
    if (qtPathsExe) {
      return qtPathsExe;
    }
    return undefined;
  }
  private static getVendorValue(preset: cmakeApi.ConfigurePreset, key: string) {
    const qtCppVendor = preset.vendor?.['qt-cpp'] as
      | cmakeApi.VendorType
      | undefined;
    if (qtCppVendor) {
      const value = qtCppVendor[key] as unknown;
      return value;
    }
    return undefined;
  }
  async getQtPathsExeFromPreset() {
    const presets = this._cmakeProject?.configurePreset;
    if (!presets) {
      return undefined;
    }
    // Example:
    //"configurePresets": [
    //   {
    //    "vendor": {
    //       "qt-cpp": {
    //           "VSCODE_QT_INSTALLATION": "/home/orkun/qt_work/qt5/build/qtbase",
    //            or
    //           "VSCODE_QT_QTPATHS_EXE": "/home/orkun/Qt/6.7.3/gcc_64/bin/qtpaths"
    //       },
    //    }
    // ]
    const qtpathsVendor = CppProject.getVendorValue(
      this._cmakeProject.configurePreset,
      'VSCODE_QT_QTPATHS_EXE'
    ) as string | undefined;
    if (qtpathsVendor) {
      if (isValidAndString(qtpathsVendor)) {
        return qtpathsVendor;
      }
    }
    // Try to find Qt paths from cacheVariables and environment variables
    const installationPath = await this.getInstallationPathFromPreset();
    if (installationPath) {
      const qtpaths = findQtPathsInInstallationPath(installationPath);
      if (qtpaths) {
        return qtpaths;
      }
    }
    const vcpkgToolchain = await this.getToolchainFile();
    if (
      isValidAndString(vcpkgToolchain) &&
      vcpkgToolchain.endsWith('vcpkg.cmake')
    ) {
      // Examples:
      // /home/<username>/vcpkg/scripts/buildsystems/vcpkg.cmake
      // D:/vcpkg/scripts/buildsystems/vcpkg.cmake
      // Extract vcpkg root from toolchain file path
      const pathToRemove = path.join('scripts', 'buildsystems', 'vcpkg.cmake');
      const vcpkgRootFromToolchain = vcpkgToolchain.slice(
        0,
        vcpkgToolchain.length - pathToRemove.length - 1
      );
      const qtPaths = searchForQtPathsInVCPKG(vcpkgRootFromToolchain);
      if (qtPaths) {
        return qtPaths;
      }
    }
    return undefined;
  }
  /**
   * Resolve the `qtpaths` executable for this project.
   *
   * For kit-based projects the selected kit can be passed in to avoid
   * resolving it again. Each resolution goes through `cmake.buildKit`, which
   * may prompt the user when no kit is active, so callers that already hold
   * the kit should hand it over instead of triggering another lookup.
   */
  async getQtPaths(kit?: CMakeKit) {
    if (this._type === CppProjectType.Kit) {
      kit ??= await getSelectedKit(this.folder, true);
      if (!kit) {
        return undefined;
      }
      const qtPathsExe = await this.getQtPathsExeFromKit(kit);
      if (qtPathsExe) {
        return qtPathsExe;
      }
      const installationPath = await this.getInstallationPathFromKit(kit);
      if (installationPath) {
        const qtpaths = findQtPathsInInstallationPath(installationPath);
        if (qtpaths) {
          return qtpaths;
        }
      }
    } else if (this._type === CppProjectType.Presets) {
      const qtPathsExe = await this.getQtPathsExeFromPreset();
      if (qtPathsExe) {
        return qtPathsExe;
      }
    }
    return undefined;
  }
  /**
   * Whether the folder contains a CMake project. CMake Tools returns a
   * project for every workspace folder, including folders without any CMake
   * sources, so this checks the source directories CMake Tools would use.
   */
  hasCMakeSources() {
    if (this._cmakeProject?.useCMakePresets) {
      return true;
    }
    const config = vscode.workspace.getConfiguration('cmake', this.folder.uri);
    return hasCMakeSources(
      this.folder.uri.fsPath,
      this.getConfiguredSourceDirectory(),
      config.get<boolean>('autoDetectSourceDirectory', true)
    );
  }
  /**
   * The explicitly set `cmake.sourceDirectory`. The default does not count,
   * it disables the auto-detection.
   */
  private getConfiguredSourceDirectory() {
    const sourceDirectory = vscode.workspace
      .getConfiguration('cmake', this.folder.uri)
      .inspect<string | string[]>('sourceDirectory');
    return (
      sourceDirectory?.workspaceFolderValue ??
      sourceDirectory?.workspaceValue ??
      sourceDirectory?.globalValue
    );
  }
  /**
   * Publish the configuration again if the folder became a CMake project or
   * stopped being one, for example after CMake Tools detected a source
   * directory and stored it in cmake.sourceDirectory.
   */
  async refreshCMakeSources() {
    const features = coreAPI?.getValue<QtWorkspaceFeatures>(
      this.folder,
      CoreKey.WORKSPACE_FEATURES
    );
    if ((features?.projectTypes.cmake === true) !== this.hasCMakeSources()) {
      await this.initConfigValues();
    }
  }
  async initConfigValues() {
    if (!coreAPI) {
      throw new Error('CoreAPI is not initialized');
    }

    if (!this._cmakeProject) {
      throw new Error('CMake project is not defined');
    }
    const folder = this.folder;
    let features = coreAPI.getValue<QtWorkspaceFeatures>(
      folder,
      CoreKey.WORKSPACE_FEATURES
    );
    features ??= { projectTypes: {} };
    features.projectTypes.cmake = this.hasCMakeSources();
    const message = new QtWorkspaceConfigMessage(this.folder);
    const configEntries: [string, string | undefined | QtWorkspaceFeatures][] =
      [];
    // Without CMake sources there is no kit or build directory to publish,
    // and querying the kit could prompt the user to select one.
    if (features.projectTypes.cmake) {
      configEntries.push(
        [CoreKey.SELECTED_QT_PATHS, await this.getQtPaths()],
        [CoreKey.BUILD_DIR, await this._cmakeProject.getBuildDirectory()]
      );
    } else {
      logger.info(`No CMake sources found in ${this.folder.uri.fsPath}`);
    }
    configEntries.push([CoreKey.WORKSPACE_FEATURES, features]);
    for (const [key, value] of configEntries) {
      coreAPI.setValue(this.folder, key, value);
      message.config.add(key);
      logger.info(
        `Setting ${key} for ${this.folder.uri.fsPath} to ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`
      );
    }
    coreAPI.notify(message);
  }
  public getStateManager() {
    return this._stateManager;
  }
  get folder() {
    return this._folder;
  }
  get buildDir() {
    return this._buildDir;
  }

  dispose() {
    logger.info('Disposing project:', this._folder.uri.fsPath);
    for (const d of this._disposables) {
      d.dispose();
    }
  }
}

export class CppProjectManager extends ProjectManager<CppProject> {
  constructor(override readonly context: vscode.ExtensionContext) {
    super(context, createCppProject);

    this._disposables.push(
      this.onProjectAdded(async (project: CppProject) => {
        logger.info('Adding project:', project.folder.uri.fsPath);
        await project.initConfigValues();
        kitManager.addProject(project);
        void kitManager.checkForQtInstallations(project);
      })
    );

    this._disposables.push(
      this.onProjectRemoved((project: CppProject) => {
        kitManager.removeProject(project);
      })
    );
  }
  initConfigValues() {
    for (const project of this.getProjects()) {
      void project.initConfigValues();
    }
  }
}
