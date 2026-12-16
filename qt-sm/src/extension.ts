// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import * as vscode from 'vscode';

import {
  CoreAPI,
  getCoreApi,
  createLogger,
  initLogger,
  telemetry,
  compareVersions
} from 'qt-lib';
import {
  EXTENSION_ID,
  CONF_INSTALLATION_PATH,
  RESET_PASSWORD_URL,
  TELEMETRY_STATEMENT_URL,
  TROUBLESHOOT_URL
} from '@/constants';
import {
  searchPackages,
  installPackage,
  removePackage,
  setInstallationPath,
  onInstallationPathChanged,
  login,
  loginWithPersonalAccessToken,
  logout,
  resetTestState,
  setExtensionContext,
  setAuthProvider,
  syncInstalledPackages
} from '@/commands';
import { disconnect, setUsageDataConsent } from '@/service-connection';
import {
  EVENT,
  errorCode,
  sendAction,
  sendEvent,
  trackOperation
} from '@/telemetry-events';
import { QT_FRAMEWORK, listProductVersions } from '@/install-layout';
import { getInstallRoot, isInstallRootCustom } from '@/install-root';
import {
  registerAuthenticationProvider,
  type QtAccountAuthenticationProvider,
  type SignInState
} from '@/auth-provider';
import { registerAccountView } from '@/account-view';
import { initSurvey, disposeSurvey, shareFeedback } from '@/survey';
import {
  showWalkthroughPanel,
  getStepCompletion,
  registerWalkthroughSerializer,
  refreshWalkthrough,
  refreshLatestFrameworkState,
  markSignedOut,
  getUsageDataOptIn,
  isGetStartedDone
} from '@/walkthrough-panel';

import { installBootstrap } from '@/bootstrap';
import {
  onDidChangeInstalledVersions,
  watchInstalledPackagesOnDisk
} from '@/installed-packages-store';
import {
  loadInstalledPackagesAfter,
  refreshInstalledPackages,
  registerInstalledPackagesView,
  scheduleInstalledPackagesRefresh
} from '@/installed-packages-view';
import { publishQtToolsPaths, watchQtToolsOnDisk } from '@/qt-tools-store';
import { initLatestFrameworkState } from '@/latest-framework';

const logger = createLogger('extension');

// The part of the activation that is running, for the activationFailed event.
let activationStage = 'start';

const VERSIONED_EXTENSIONS: string[] = [];
const QT_PRERELEASE_EXTENSIONS = [
  'theqtcompany.qt-core',
  'theqtcompany.qt-cpp',
  'theqtcompany.qt-qml',
  'theqtcompany.qt-ui'
];
const OTHER_REQUIRED_EXTENSIONS = [
  'theqtcompany.qt-cpp-pack',
  'ms-vscode.cmake-tools',
  'ms-vscode.cpptools'
];

const MIN_CMAKE_TOOLS_VERSION = '1.22.16';
const REQUIRED_EXTENSIONS = [
  ...QT_PRERELEASE_EXTENSIONS,
  ...OTHER_REQUIRED_EXTENSIONS
];

// The Qt extensions that use what this extension shares through CoreAPI,
// such as the MinGW toolchains. They must be at least `requiredVersion`.
const MIN_VERSION_EXTENSIONS = ['theqtcompany.qt-core', 'theqtcompany.qt-cpp'];

function isOlderThanRequired(extId: string): boolean {
  const ext = vscode.extensions.getExtension(extId);
  if (!ext) {
    return false;
  }
  const installedVersion = String(
    (ext.packageJSON as Record<string, unknown>).version
  );
  return compareVersions(installedVersion, requiredVersion) < 0;
}

// Remembers which extensions a pre-release install was already tried for
// with the current `requiredVersion`. When the Marketplace pre-release is
// still older, installing it again and reloading would never end.
function installAttemptKey(extId: string): string {
  return `${EXTENSION_ID}.preReleaseInstallAttempt.${extId}`;
}

async function installPreRelease(
  context: vscode.ExtensionContext,
  extId: string
): Promise<void> {
  await vscode.commands.executeCommand(
    'workbench.extensions.installExtension',
    extId,
    { installPreReleaseVersion: true }
  );
  await context.globalState.update(installAttemptKey(extId), requiredVersion);
}

/**
 * Installs the pre-release of a Qt extension that is older than
 * `requiredVersion`, or that is missing when `installIfMissing` is set.
 * Returns whether it installed one, which takes a window reload to load.
 */
async function ensureExtensionVersion(
  context: vscode.ExtensionContext,
  extId: string,
  name: string,
  installIfMissing: boolean
): Promise<boolean> {
  const ext = vscode.extensions.getExtension(extId);
  if (ext) {
    const installedVersion = String(
      (ext.packageJSON as Record<string, unknown>).version
    );
    if (compareVersions(installedVersion, requiredVersion) >= 0) {
      logger.info(
        `Installed ${name} extension ${installedVersion} is at least ` +
          `${requiredVersion}, keeping it`
      );
      return false;
    }
    if (context.globalState.get(installAttemptKey(extId)) === requiredVersion) {
      logger.warn(
        `${name} extension ${installedVersion} is still older than ` +
          `${requiredVersion} after installing its pre-release, ` +
          'not trying again'
      );
      return false;
    }
  } else if (!installIfMissing) {
    return false;
  }

  logger.info(`Installing pre-release ${name} extension`);
  await installPreRelease(context, extId);
  return true;
}

/**
 * Makes sure that the Qt extensions in `MIN_VERSION_EXTENSIONS` are at least
 * `requiredVersion`.
 */
async function ensureRequiredVersions(
  context: vscode.ExtensionContext
): Promise<void> {
  const coreInstalled = await ensureExtensionVersion(
    context,
    'theqtcompany.qt-core',
    'Qt Core',
    true
  );
  // The walkthrough installs a missing Qt C++, so it is left to it here.
  const cppInstalled = await ensureExtensionVersion(
    context,
    'theqtcompany.qt-cpp',
    'Qt C++',
    false
  );
  if (coreInstalled || cppInstalled) {
    activationStage = 'reload';
    await vscode.commands.executeCommand('workbench.action.reloadWindow');
  }
}

function areRequiredExtensionsInstalled(requiredVersion: string): boolean {
  return REQUIRED_EXTENSIONS.every((extId) => {
    const ext = vscode.extensions.getExtension(extId);
    if (!ext) {
      return false;
    }
    if (MIN_VERSION_EXTENSIONS.includes(extId) && isOlderThanRequired(extId)) {
      return false;
    }
    if (VERSIONED_EXTENSIONS.includes(extId)) {
      const installedVersion = String(
        (ext.packageJSON as Record<string, unknown>).version
      );
      return installedVersion === requiredVersion;
    }
    return true;
  });
}

async function updateRequiredExtensionsContext(
  requiredVersion: string
): Promise<void> {
  await vscode.commands.executeCommand(
    'setContext',
    `${EXTENSION_ID}.requiredExtensionsInstalled`,
    areRequiredExtensionsInstalled(requiredVersion)
  );
}

export function getRequiredExtensionsContext() {
  return areRequiredExtensionsInstalled(requiredVersion);
}

async function installRequiredExtensions(
  context: vscode.ExtensionContext
): Promise<void> {
  const requiredVersion = String(
    (context.extension.packageJSON as Record<string, unknown>).version
  );

  // The operation ends before the reload prompt below: reloading the window
  // restarts the extension host, and an event sent after that is lost.
  const reloadNeeded = await trackOperation(
    EVENT.requiredExtensions,
    undefined,
    async (op) => {
      await installMissingExtensions(context);
      await updateRequiredExtensionsContext(requiredVersion);
      // An extension that was already loaded keeps its old version until
      // the window reloads, and the walkthrough step stays open until then.
      const reload = MIN_VERSION_EXTENSIONS.some(isOlderThanRequired);
      // "succeeded" says that no install threw. Whether every required
      // extension is there is `installed`. VS Code can list a new extension
      // a moment after its install returned, so false is not a failure.
      op.set({
        reloadNeeded: reload,
        installed: areRequiredExtensionsInstalled(requiredVersion)
      });
      return reload;
    }
  );

  if (reloadNeeded) {
    const reload = 'Reload Window';
    const choice = await vscode.window.showInformationMessage(
      'Reload the window to load the updated Qt extensions.',
      reload
    );
    if (choice === reload) {
      await vscode.commands.executeCommand('workbench.action.reloadWindow');
    }
    return;
  }
  if (areRequiredExtensionsInstalled(requiredVersion)) {
    void vscode.window.showInformationMessage(
      'Required extensions installed successfully.'
    );
  }
}

/** Install the required extensions that are missing or too old. */
async function installMissingExtensions(
  context: vscode.ExtensionContext
): Promise<void> {
  for (const extId of QT_PRERELEASE_EXTENSIONS) {
    logger.info(`Installing pre-release extension: ${extId}`);
    await installPreRelease(context, extId);
  }
  for (const extId of OTHER_REQUIRED_EXTENSIONS) {
    const ext = vscode.extensions.getExtension(extId);
    if (ext) {
      if (extId === 'ms-vscode.cmake-tools') {
        const version = String(
          (ext.packageJSON as Record<string, unknown>).version
        );
        if (compareVersions(version, MIN_CMAKE_TOOLS_VERSION) < 0) {
          logger.info(
            `Updating ${extId} from ${version} to >= ${MIN_CMAKE_TOOLS_VERSION}`
          );
          await vscode.commands.executeCommand(
            'workbench.extensions.installExtension',
            extId
          );
        }
      }
      continue;
    }
    logger.info(`Installing required extension: ${extId}`);
    await vscode.commands.executeCommand(
      'workbench.extensions.installExtension',
      extId
    );
  }
}

export let coreAPI: CoreAPI | undefined;
const requiredVersion = '1.17.2';

let loggedIn = false;
function setLoggedIn(value: boolean) {
  loggedIn = value;
  void vscode.commands.executeCommand(
    'setContext',
    `${EXTENSION_ID}.isLoggedIn`,
    value
  );
}

export function getLoggedIn() {
  return loggedIn;
}

// Account label (email) of the active session, shown in the walkthrough's
// sign-in step. Kept in sync with the account view's session.
let accountLabel: string | undefined;

export function getAccountLabel(): string | undefined {
  return accountLabel;
}

// Progress of the browser sign-in, rendered by the walkthrough's sign-in step.
let authProviderRef: QtAccountAuthenticationProvider | undefined;

export function getSignInState(): SignInState {
  return authProviderRef?.signInState ?? { phase: 'idle' };
}

export async function activate(context: vscode.ExtensionContext) {
  initLogger(EXTENSION_ID);
  logger.info(`Activating ${context.extension.id}`);
  telemetry.activate(context);

  try {
    return await activateExtension(context);
  } catch (err) {
    // The window reloading under the activation is not a failed activation.
    if (activationStage !== 'reload') {
      // Where it failed and the code of the error, never its message.
      sendEvent(EVENT.activationFailed, {
        stage: activationStage,
        errorCode: errorCode(err)
      });
    }
    throw err;
  }
}

/**
 * The state at activation, sent with the `activated` event: what the user
 * has set up so far, as booleans and a count, never a path or an account.
 */
function sendActivated(): void {
  const installRoot = getInstallRoot();
  sendEvent(
    EVENT.activated,
    {
      signedIn: loggedIn,
      requiredExtensionsInstalled:
        areRequiredExtensionsInstalled(requiredVersion),
      customInstallationPath: isInstallRootCustom(),
      walkthroughDone: isGetStartedDone()
    },
    {
      // The version folders in the installation root. The service is not
      // asked, it may not be running yet.
      qtVersionsOnDisk: installRoot
        ? listProductVersions(installRoot, QT_FRAMEWORK).length
        : 0
    }
  );
}

async function activateExtension(context: vscode.ExtensionContext) {
  setExtensionContext(context);
  setUsageDataConsent(getUsageDataOptIn(context));
  initLatestFrameworkState(context);

  activationStage = 'requiredVersions';
  await ensureRequiredVersions(context);

  await updateRequiredExtensionsContext(requiredVersion);

  // Re-check when extensions are installed/uninstalled
  context.subscriptions.push(
    vscode.extensions.onDidChange(() => {
      void updateRequiredExtensionsContext(requiredVersion);
      // Re-sync both directions: required extensions may have been installed
      // or uninstalled, so the step can go forward or backward.
      refreshWalkthrough();
    })
  );

  // The framework step of the walkthrough follows the Qt versions the
  // service lists: re-render it whenever a new answer changes them, for
  // example after an install or a removal.
  context.subscriptions.push(
    onDidChangeInstalledVersions(() => {
      refreshWalkthrough();
    })
  );

  // Qt versions appeared or disappeared in the installation root on disk
  // (installs/uninstalls outside the extension). Recompute the cached
  // "latest installed" gate, so removing the newest (or only) version
  // re-enables "Get latest Qt Framework".
  watchInstalledPackagesOnDisk(context, () => {
    void refreshLatestFrameworkState();
    // An install or removal made outside the extension changed the
    // service's records too; re-read them once the events settle.
    scheduleInstalledPackagesRefresh();
  });

  // The Installed Packages view lists what the service has installed. Start
  // the service now, without blocking the activation: the view shows a
  // progress bar until the service is connected and has answered.
  activationStage = 'installedPackages';
  registerInstalledPackagesView(context);
  loadInstalledPackagesAfter(installBootstrap());

  activationStage = 'coreApi';
  coreAPI = await getCoreApi();
  if (!coreAPI) {
    const msg = 'Failed to get CoreAPI';
    logger.error(msg);
    throw new Error(msg);
  }

  // Detect the bundled build tools (CMake, Ninja) and inform qt-core/qt-cpp via
  // CoreAPI. Done at activation because the installation root may have changed
  // (e.g. via QtCreator) while qt-sm was not running. Also keep watching the
  // folders of the tools so external installs/uninstalls propagate live.
  activationStage = 'buildTools';
  publishQtToolsPaths();
  watchQtToolsOnDisk(context, publishQtToolsPaths);

  activationStage = 'auth';
  const authProvider = registerAuthenticationProvider(context);
  setAuthProvider(authProvider);
  authProviderRef = authProvider;

  // Activity bar account view
  const accountViewProvider = registerAccountView(context);

  // Update both the account view and the walkthrough's account label.
  const setAccountSession = (
    session: vscode.AuthenticationSession | undefined
  ) => {
    accountLabel = session?.account.label;
    accountViewProvider.setSession(session);
  };

  // Check login status at startup. The session comes from the shared Qt.ini,
  // so a login made by another Qt tool counts too.
  const sessions = await authProvider.getSessions();
  if (sessions.length > 0 && sessions[0]) {
    logger.info(`Already logged in as ${sessions[0].account.label}`);
    setLoggedIn(true);
    setAccountSession(sessions[0]);
  } else {
    logger.info('No stored credentials found, user is not logged in');
    setLoggedIn(false);
    setAccountSession(undefined);
  }

  // Keep context key and account view in sync when sessions change
  context.subscriptions.push(
    authProvider.onDidChangeSessions(async (e) => {
      logger.info('Authentication sessions changed');
      if (e.added && e.added.length > 0) {
        setLoggedIn(true);
        const currentSessions = await authProvider.getSessions();
        setAccountSession(currentSessions[0]);
        // Re-render (after the account label is known) so the sign-in step
        // shows the signed-in account and its Sign Out action.
        refreshWalkthrough();
      } else if (e.removed && e.removed.length > 0) {
        setLoggedIn(false);
        setAccountSession(undefined);
        // Signed out: the sign-in step (and everything gated behind it)
        // reverts, so re-render the walkthrough.
        markSignedOut(context);
      } else if (e.changed && e.changed.length > 0) {
        const currentSessions = await authProvider.getSessions();
        setAccountSession(currentSessions[0]);
      }
    }),
    // The sign-in card follows the browser hand-off (signing, stalled, failed).
    authProvider.onDidChangeSignInState(() => {
      refreshWalkthrough();
    })
  );

  // Renew an expired login in the background; a revoked one signs out.
  void authProvider.startBackgroundRenewal();

  activationStage = 'commands';

  context.subscriptions.push(
    vscode.commands.registerCommand(
      `${EXTENSION_ID}.searchPackages`,
      searchPackages
    ),
    vscode.commands.registerCommand(
      `${EXTENSION_ID}.installPackage`,
      installPackage
    ),
    vscode.commands.registerCommand(
      `${EXTENSION_ID}.setInstallationPath`,
      setInstallationPath
    ),
    vscode.commands.registerCommand(`${EXTENSION_ID}.login`, async () =>
      login(authProvider)
    ),
    vscode.commands.registerCommand(`${EXTENSION_ID}.logout`, async () =>
      logout(authProvider)
    ),
    vscode.commands.registerCommand(
      `${EXTENSION_ID}.loginWithPersonalAccessToken`,
      async () => loginWithPersonalAccessToken(authProvider)
    ),
    vscode.commands.registerCommand(`${EXTENSION_ID}.reopenSignIn`, () => {
      sendAction('reopenSignIn');
      authProvider.reopenBrowser();
    }),
    vscode.commands.registerCommand(`${EXTENSION_ID}.cancelSignIn`, () => {
      sendAction('cancelSignIn');
      authProvider.cancelSignIn();
    }),
    vscode.commands.registerCommand(
      `${EXTENSION_ID}.openTroubleshooting`,
      () => {
        sendAction('openTroubleshooting');
        return vscode.env.openExternal(vscode.Uri.parse(TROUBLESHOOT_URL));
      }
    ),
    vscode.commands.registerCommand(
      `${EXTENSION_ID}.openTelemetryStatement`,
      () => {
        sendAction('openTelemetryStatement');
        return vscode.env.openExternal(
          vscode.Uri.parse(TELEMETRY_STATEMENT_URL)
        );
      }
    ),
    vscode.commands.registerCommand(
      `${EXTENSION_ID}.shareFeedback`,
      shareFeedback
    ),
    vscode.commands.registerCommand(`${EXTENSION_ID}.resetPassword`, () => {
      sendAction('resetPassword');
      return vscode.env.openExternal(vscode.Uri.parse(RESET_PASSWORD_URL));
    }),
    // The browser sign-in opens on its Create Account tab, and the new
    // account is signed in when the browser comes back.
    vscode.commands.registerCommand(`${EXTENSION_ID}.createAccount`, async () =>
      login(authProvider, { signUp: true })
    ),
    vscode.commands.registerCommand(
      `${EXTENSION_ID}.removePackage`,
      removePackage
    ),
    vscode.commands.registerCommand(
      `${EXTENSION_ID}.refreshInstalledPackages`,
      async () => {
        sendAction('refreshInstalledPackages');
        await refreshInstalledPackages();
      }
    ),
    vscode.commands.registerCommand(
      `${EXTENSION_ID}.installRequiredExtensions`,
      async () => installRequiredExtensions(context)
    ),
    vscode.commands.registerCommand(`${EXTENSION_ID}.openWalkthrough`, () => {
      const completion = getStepCompletion(
        context,
        loggedIn,
        areRequiredExtensionsInstalled(requiredVersion)
      );
      // print completion state for testing purposes
      logger.info(
        `Walkthrough completion state: ${JSON.stringify(completion)}`
      );
      showWalkthroughPanel(context, completion);
    }),
    vscode.commands.registerCommand(
      `${EXTENSION_ID}.resetTestState`,
      resetTestState
    ),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(`${EXTENSION_ID}.${CONF_INSTALLATION_PATH}`)) {
        void onInstallationPathChanged();
        // The new root may contain a different set of installed Qt versions.
        // The framework step goes forward or backward with the answer.
        syncInstalledPackages();
        // The new root may also bundle different build tools; re-detect and
        // re-publish them to qt-core/qt-cpp.
        publishQtToolsPaths();
      }
    }),
    // Restore the walkthrough tab after a window reload.
    registerWalkthroughSerializer(context)
  );

  // Initialize survey popup (shows after 30 minutes)
  initSurvey(context);

  sendActivated();

  return {};
}

export function deactivate() {
  logger.info(`Deactivating ${EXTENSION_ID}`);
  disposeSurvey();
  disconnect();
  telemetry.dispose();
}
