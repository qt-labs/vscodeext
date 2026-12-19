// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

export * from 'qt-lib/src/constants';
export const EXTENSION_ID = 'qt-sm';
export const CONF_INSTALLATION_PATH = 'installationPath';
export const CLIENT_AUTHOR = 'The Qt Company';
// TODO: CONF_USER_AGENT will be `vscode-qtcore` when we migrate to qt-core
export const CONF_USER_AGENT = 'vscode-sms';
export const CONF_USER_AGENT_NAME = 'Qt Software Management VS Code';
export const CONF_RESET_LICENSE_AFTER_INSTALL = 'resetLicenseBeforeInstall';
// Whether a removal also takes the packages nothing else needs any more
// (the autoRemove option of packages/remove).
export const CONF_AUTO_REMOVE_UNNEEDED = 'autoRemoveUnneeded';
// Global flag (ConfigurationTarget.Global) that the "Get Started with Qt"
// walkthrough sets when the user marks it done. Other extensions (e.g. qt-core)
// read it via workspace.getConfiguration('qt-sm').get('getStartedDone').
export const CONF_GET_STARTED_DONE = 'getStartedDone';
export const DEFAULT_BACKEND_URL = 'https://api.install.qt.io';
// Qt Account "Forgot password" page, opened from the walkthrough sign-in step.
export const RESET_PASSWORD_URL = 'https://login.qt.io/forgot';
// Sign-in troubleshooting page. Same placeholder as the C++ installer, no
// hosted page exists yet.
export const TROUBLESHOOT_URL = 'https://login.qt.io/troubleshoot';
// Telemetry statement linked from the "Privacy & data" opt-in.
export const TELEMETRY_STATEMENT_URL =
  'https://www.qt.io/terms-conditions/telemetry-statement-2026-03-25';
// Where users manage personal access tokens for windowless sign-in.
export const PERSONAL_ACCESS_TOKEN_URL =
  'https://login.qt.io/personal-access-tokens';

// OIDC client of the browser sign-in when the extension runs from source or
// in tests. Installed builds use `qt-pif-sms` (OIDC_DEFAULTS).
// QT_ACCOUNT_OIDC_* environment variables override both.
export const OIDC_STAGING_CLIENT_ID = 'qt-pif-sms-staging';

// Browser sign-in timings: report a stalled hand-off after 2 minutes without
// a result, give up after 10 minutes. Both are measured from the last time
// the browser was opened. The Qt offline installer reports the stall after
// 25 seconds, which is too early for creating an account in the browser.
export const SIGN_IN_STALL_MS = 2 * 60_000;
export const SIGN_IN_EXPIRY_MS = 10 * 60_000;

// Survey popup constants
export const SURVEY_URL = 'https://install.qt.io/beta-survey';
// TODO: Make this 30 minutes before the alpha release
export const SURVEY_DELAY_MS = 30 * 60 * 1000; // 30 minutes

// State keys for survey
export const STATE_SURVEY_COMPLETED = 'surveyCompleted';
export const STATE_SURVEY_DISMISSED = 'surveyDismissed';
export const STATE_SURVEY_LAST_PROMPT = 'surveyLastPrompt';

// State keys for the walkthrough
export const STATE_WALKTHROUGH_FIRST_APP_DONE = 'walkthroughFirstAppDone';
// Set when the user pressed Continue on the signed-in card; cleared by
// sign-out and by resetting the walkthrough.
export const STATE_WALKTHROUGH_SIGN_IN_ACKNOWLEDGED =
  'walkthroughSignInAcknowledged';
// The two "Privacy & data" opt-ins of the signed-in card.
export const STATE_PRIVACY_USAGE_DATA = 'privacyUsageDataOptIn';
export const STATE_PRIVACY_CRASH_DUMPS = 'privacyCrashDumpsOptIn';
// Telemetry of the walkthrough: the steps already reported as completed, so
// each is sent once, and when the walkthrough was first opened.
export const STATE_TELEMETRY_REPORTED_STEPS = 'telemetryReportedSteps';
export const STATE_TELEMETRY_WALKTHROUGH_FIRST_OPENED =
  'telemetryWalkthroughFirstOpened';

// Newest available Qt Framework version last reported by the service.
export const STATE_LATEST_FRAMEWORK_VERSION = 'latestFrameworkVersion';
