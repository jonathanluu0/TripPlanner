import { useEffect, useState } from 'react';
import { backendKind } from './index';
import { currentAccount, isGoogleEnabled, onAccountChange, type Account } from './supabase/auth';

/**
 * The signed-in account, kept current as it changes.
 *
 * Always null in local mode — there are no accounts to speak of when everything
 * lives in this browser, so the account UI simply doesn't appear.
 */
export function useAccount(): Account | null {
  const [account, setAccount] = useState<Account | null>(null);

  useEffect(() => {
    if (backendKind !== 'supabase') return;

    let cancelled = false;
    void currentAccount()
      .then((found) => {
        if (!cancelled) setAccount(found);
      })
      .catch(() => {
        /* BackendGate already reports setup problems. */
      });

    const stopListening = onAccountChange((next) => {
      if (!cancelled) setAccount(next);
    });

    return () => {
      cancelled = true;
      stopListening();
    };
  }, []);

  return account;
}

/**
 * Whether to offer "Sign in with Google": true only once the Supabase project
 * has confirmed the Google provider is on. False while checking, in local mode,
 * and if the check fails — so the button never appears just to error.
 */
export function useGoogleAvailable(): boolean {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (backendKind !== 'supabase') return;

    let cancelled = false;
    void isGoogleEnabled().then((enabled) => {
      if (!cancelled) setAvailable(enabled);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return available;
}
