// Copyright (C) 2026 The Qt Company Ltd.
// SPDX-License-Identifier: LicenseRef-Qt-Commercial OR LGPL-3.0-only

import { telemetry } from 'qt-lib';
import { OidcAuthError, SmsServiceError } from 'sms-api';

/*
 * The telemetry events of qt-sm. They go through qt-lib's reporter, so they
 * follow VS Code's telemetry.telemetryLevel like the other Qt extensions.
 * The walkthrough's usage data opt-in is the service's setting and does not
 * gate them.
 *
 * Privacy: no property carries a path, an email, a token, search text or an
 * error message (service messages name paths and package ids). Errors are
 * reported by their code only, see errorCode().
 */

// An operation that calls markStarted() also sends `<name>.started`, today
// only `package.install.started`.
export const EVENT = {
  activated: 'activated',
  activationFailed: 'activationFailed',
  packageInstall: 'package.install',
  packageRemove: 'package.remove',
  packageSearch: 'package.search',
  signIn: 'auth.signIn',
  signOut: 'auth.signOut',
  loginRenewal: 'auth.renewal',
  installationPath: 'installationPath.set',
  requiredExtensions: 'requiredExtensions.install',
  walkthroughOpened: 'walkthrough.opened',
  walkthroughStep: 'walkthrough.stepCompleted',
  walkthroughPrivacy: 'walkthrough.privacyOption',
  walkthroughDone: 'walkthrough.markedDone',
  walkthroughReset: 'walkthrough.reset',
  survey: 'survey.prompt'
} as const;

export type EventName = (typeof EVENT)[keyof typeof EVENT];

/**
 * How an operation ended.
 * - succeeded: it did what the user asked.
 * - cancelled: the user stopped it (a dialog, a cancel button, the browser).
 * - blocked: it did not start, for example not signed in, no installation
 *   path, another operation running, or nothing to install. `reason` says why.
 * - failed: an error, with `errorCode`.
 */
export type Result = 'succeeded' | 'cancelled' | 'blocked' | 'failed';

type Props = Record<string, string>;
type Measures = Record<string, number>;

/**
 * A short code for an error, safe to send: `sms.<ErrorCode>` for the
 * service, `oidc.<OidcError>` for the login server, otherwise `unknown`.
 */
export function errorCode(err: unknown): string {
  if (err instanceof SmsServiceError) {
    return `sms.${String(err.code)}`;
  }
  if (err instanceof OidcAuthError) {
    return `oidc.${String(err.code)}`;
  }
  return 'unknown';
}

/**
 * The code of an error from connecting to the service: its own code when it
 * has one, otherwise `serviceUnavailable`. Everything that fails there means
 * that the service could not be started or reached.
 */
export function connectErrorCode(err: unknown): string {
  const code = errorCode(err);
  return code === 'unknown' ? 'serviceUnavailable' : code;
}

/** Send one event. Values that are undefined are left out. */
export function sendEvent(
  name: EventName,
  props?: Record<string, string | boolean | undefined>,
  measures?: Measures
): void {
  telemetry.sendEvent(name, cleanProps(props), measures);
}

/** Count a command without an outcome, as `action.<name>.triggered`. */
export function sendAction(name: string): void {
  telemetry.sendAction(name);
}

function cleanProps(
  props?: Record<string, string | boolean | undefined>
): Props | undefined {
  if (!props) {
    return undefined;
  }
  const out: Props = {};
  for (const [key, value] of Object.entries(props)) {
    if (value !== undefined) {
      out[key] = String(value);
    }
  }
  return out;
}

/**
 * One operation, sent as a single event when it ends, with `result` and the
 * measure `durationMs`. An operation that never ends sends nothing, for
 * example when the window is closed first: see markStarted().
 *
 * Only the first end counts: a later call is ignored, so a catch block can
 * end the operation without checking whether a cancel already did.
 */
export class TrackedOperation {
  private readonly props: Props = {};
  private readonly measures: Measures = {};
  private readonly start = Date.now();
  private ended = false;

  constructor(
    private readonly name: EventName,
    props?: Record<string, string | boolean | undefined>
  ) {
    this.set(props);
  }

  /**
   * Send `<name>.started` with what is known so far. For long operations:
   * one that never ends, because the window was closed or reloaded, still
   * leaves this event. The final event then carries `started: true`, so
   * that the two can be counted against each other.
   */
  markStarted(): void {
    if (this.ended || this.props.started !== undefined) {
      return;
    }
    telemetry.sendEvent(
      `${this.name}.started`,
      { ...this.props },
      { ...this.measures }
    );
    this.props.started = 'true';
  }

  /** Add properties, for example once the package to install is known. */
  set(props?: Record<string, string | boolean | undefined>): this {
    Object.assign(this.props, cleanProps(props));
    return this;
  }

  /** Add measures, for example a download size. */
  measure(measures: Measures): this {
    Object.assign(this.measures, measures);
    return this;
  }

  succeed(props?: Record<string, string | boolean | undefined>): void {
    this.end('succeeded', props);
  }

  cancel(props?: Record<string, string | boolean | undefined>): void {
    this.end('cancelled', props);
  }

  /** It did not start. `reason` is a fixed code, never a message. */
  block(reason: string): void {
    this.end('blocked', { reason });
  }

  fail(
    err: unknown,
    props?: Record<string, string | boolean | undefined>
  ): void {
    this.end('failed', { errorCode: errorCode(err), ...props });
  }

  private end(
    result: Result,
    props?: Record<string, string | boolean | undefined>
  ): void {
    if (this.ended) {
      return;
    }
    this.ended = true;
    this.set({ ...props, result });
    this.measures.durationMs = Date.now() - this.start;
    telemetry.sendEvent(this.name, this.props, this.measures);
  }
}

/**
 * Run `fn` as one operation. When `fn` returns without ending it, it
 * succeeded; when `fn` throws, it failed and the error is thrown on. Early
 * exits call `op.block()` or `op.cancel()` themselves.
 */
export async function trackOperation<T>(
  name: EventName,
  props: Record<string, string | boolean | undefined> | undefined,
  fn: (op: TrackedOperation) => Promise<T>
): Promise<T> {
  const op = new TrackedOperation(name, props);
  try {
    const value = await fn(op);
    op.succeed();
    return value;
  } catch (err) {
    op.fail(err);
    throw err;
  }
}
