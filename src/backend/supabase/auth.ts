import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import { getSupabase } from './client';

/**
 * Who the current visitor is.
 *
 * Two kinds of account, and the difference matters:
 *
 * - A **guest** is an anonymous Supabase user created silently on first visit.
 *   It's a real signed-in user as far as the database is concerned, so the
 *   security rules apply normally. But it only exists in *this browser's*
 *   storage: clear site data, switch browsers or pick up your phone and you are
 *   a different person, with no way back to the trips you made.
 *
 * - A **signed-in account** (Google) is reachable from anywhere. Upgrading a
 *   guest with `linkIdentity` keeps the same user id, so every trip, car seat
 *   and receipt the guest created carries over untouched.
 */
export interface Account {
  userId: string;
  /** True while this is still a browser-only guest. */
  isGuest: boolean;
  name?: string;
  email?: string;
  avatarUrl?: string;
}

/** Where to send the browser back to after Google. */
const CALLBACK_PATH = '/auth/callback';
/** Remembers the page the user was on, so signing in doesn't lose their place. */
const RETURN_TO_KEY = 'gtp:returnTo';

export class ManualLinkingDisabledError extends Error {}
export class IdentityAlreadyLinkedError extends Error {}

/**
 * Makes sure there is a session, and returns who it belongs to.
 *
 * On a normal visit this reuses the stored session, or creates a guest if there
 * isn't one. When the browser has just come back from Google, it waits for that
 * session to be established first — otherwise we'd race it and mint a second
 * guest account, stranding the trips belonging to the first.
 */
export async function ensureSession(): Promise<Account> {
  const supabase = getSupabase();

  const existing = await supabase.auth.getSession();
  if (existing.data.session?.user) return accountFrom(existing.data.session.user);

  if (isReturningFromSignIn()) {
    const session = await waitForSession(supabase);
    if (session?.user) return accountFrom(session.user);
    // Falls through: the sign-in failed (the callback page reads the reason out
    // of the URL and shows it). A guest still lets them use the app meanwhile.
  }

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user) {
    throw new Error(
      `Could not start a guest session: ${error?.message ?? 'unknown error'}. ` +
        'Check that anonymous sign-ins are enabled in your Supabase project.',
    );
  }
  return accountFrom(data.user);
}

/**
 * Sends the browser to Google.
 *
 * `keepGuestTrips` picks between two genuinely different operations:
 *
 * - `true` → **link**. Attaches Google to the guest account already in this
 *   browser, keeping its user id and therefore its trips. Fails if that Google
 *   account is already attached to a different guest (you linked it on your
 *   laptop, and this is your phone) — see {@link IdentityAlreadyLinkedError}.
 * - `false` → **sign in**. Switches to the Google account outright. Anything the
 *   guest created in this browser stays behind, unreachable, so only do this
 *   when there is nothing to lose or the user has said they accept it.
 *
 * Returns only if the redirect couldn't be started; otherwise the page unloads.
 */
export async function signInWithGoogle({ keepGuestTrips }: { keepGuestTrips: boolean }): Promise<void> {
  const supabase = getSupabase();
  rememberReturnPath();

  const options = {
    redirectTo: `${window.location.origin}${CALLBACK_PATH}`,
    // Ask for a fresh account picker rather than silently reusing whichever
    // Google account the browser is already signed into.
    queryParams: { prompt: 'select_account' },
  };

  const current = await supabase.auth.getUser();
  const canLink = keepGuestTrips && current.data.user && isAnonymous(current.data.user);

  const { error } = canLink
    ? await supabase.auth.linkIdentity({ provider: 'google', options })
    : await supabase.auth.signInWithOAuth({ provider: 'google', options });

  if (error) {
    forgetReturnPath();
    if (/manual linking/i.test(error.message)) {
      throw new ManualLinkingDisabledError(
        'Linking accounts is turned off in this Supabase project. Enable manual linking under ' +
          'Authentication → Sign In / Providers before signing in with Google.',
      );
    }
    throw error;
  }
}

/** Ends the session. The next visit starts as a fresh guest. */
export async function signOut(): Promise<void> {
  await getSupabase().auth.signOut();
}

/** Calls back whenever the account changes (sign in, sign out, token refresh). */
export function onAccountChange(listener: (account: Account | null) => void): () => void {
  const { data } = getSupabase().auth.onAuthStateChange((_event, session) => {
    listener(session?.user ? accountFrom(session.user) : null);
  });
  return () => data.subscription.unsubscribe();
}

/** The current account, or null if there's no session yet. */
export async function currentAccount(): Promise<Account | null> {
  const { data } = await getSupabase().auth.getUser();
  return data.user ? accountFrom(data.user) : null;
}

/**
 * Why a sign-in attempt failed, read out of the URL Google sent us back to.
 * Supabase reports link failures this way — the error happens on its side,
 * after Google has already handed the user back.
 */
export function signInErrorFromUrl(): string | null {
  const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const fromQuery = new URLSearchParams(window.location.search);
  const description = fromHash.get('error_description') ?? fromQuery.get('error_description');
  const code = fromHash.get('error') ?? fromQuery.get('error');
  if (!description && !code) return null;

  const text = description ?? code ?? '';
  if (/already.*(linked|registered|exists)/i.test(text)) {
    return 'That Google account is already connected to a different guest — probably from another browser or phone. ' +
      'Sign in with it instead to reach the trips it already has.';
  }
  if (/manual linking/i.test(text)) {
    return 'Linking accounts is turned off in this Supabase project (Authentication → Sign In / Providers → manual linking).';
  }
  return text;
}

/** The page to return to after signing in, consumed once. */
export function takeReturnPath(): string {
  try {
    const path = window.sessionStorage.getItem(RETURN_TO_KEY);
    forgetReturnPath();
    return path && path.startsWith('/') && !path.startsWith(CALLBACK_PATH) ? path : '/';
  } catch {
    return '/';
  }
}

function rememberReturnPath(): void {
  try {
    window.sessionStorage.setItem(RETURN_TO_KEY, window.location.pathname + window.location.search);
  } catch {
    // Private browsing with storage blocked: we just land on the home page.
  }
}

function forgetReturnPath(): void {
  try {
    window.sessionStorage.removeItem(RETURN_TO_KEY);
  } catch {
    /* nothing to clean up */
  }
}

function accountFrom(user: User): Account {
  const meta = user.user_metadata ?? {};
  const name = pickString(meta.full_name, meta.name, user.email);
  return {
    userId: user.id,
    isGuest: isAnonymous(user),
    name,
    email: user.email ?? undefined,
    avatarUrl: pickString(meta.avatar_url, meta.picture),
  };
}

function pickString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') return value;
  }
  return undefined;
}

/** `is_anonymous` is the authoritative flag; no linked identities is the fallback. */
function isAnonymous(user: User): boolean {
  if (typeof user.is_anonymous === 'boolean') return user.is_anonymous;
  return (user.identities?.length ?? 0) === 0;
}

/** Does the current URL carry the result of a sign-in attempt? */
function isReturningFromSignIn(): boolean {
  const { hash, search, pathname } = window.location;
  if (pathname.startsWith(CALLBACK_PATH)) return true;
  return /[#?&](access_token|code|error|error_description)=/.test(hash + search);
}

/**
 * Waits for the client to finish turning the URL into a session. supabase-js
 * does this on load; we just need to not race it.
 */
function waitForSession(supabase: SupabaseClient, timeoutMs = 10_000): Promise<Session | null> {
  return new Promise((resolve) => {
    let settled = false;
    let unsubscribe: (() => void) | undefined;

    const finish = (session: Session | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribe?.();
      resolve(session);
    };

    const timer = setTimeout(() => finish(null), timeoutMs);

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) finish(session);
    });
    unsubscribe = () => data.subscription.unsubscribe();
    if (settled) unsubscribe();
  });
}

let googleEnabled: Promise<boolean> | null = null;

/**
 * Whether Google sign-in is turned on for this Supabase project (Authentication
 * → Sign In / Providers). Asked once per page load. Any failure counts as "no",
 * so a misconfigured project hides the Google buttons instead of offering one
 * that errors.
 */
export function isGoogleEnabled(): Promise<boolean> {
  googleEnabled ??= (async () => {
    try {
      const url = import.meta.env.VITE_SUPABASE_URL;
      const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
      if (!url || !key) return false;
      const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
      if (!res.ok) return false;
      const settings = (await res.json()) as { external?: { google?: boolean } };
      return settings.external?.google === true;
    } catch {
      return false;
    }
  })();
  return googleEnabled;
}
