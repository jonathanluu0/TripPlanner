import { backendKind, repository } from './index';
import { startRepositorySync } from './sync';
import { ensureSession } from './supabase/auth';
import { useTripStore } from '../store/tripStore';

/**
 * Prepares the backend before the app renders.
 *
 * local mode:    nothing to do — the store loads from this browser.
 * supabase mode: establish the session (a returning Google account, the guest
 *                already in this browser, or a new guest), then load the trips
 *                that account belongs to. Those replace whatever is in the
 *                store, so the trip list always reflects the server — which is
 *                also why signing in as a different account swaps the list.
 */
export async function initBackend(): Promise<void> {
  if (backendKind !== 'supabase') {
    startRepositorySync({ pushExisting: true });
    return;
  }

  await ensureSession();
  const trips = await repository.listTrips();
  useTripStore.getState().replaceAllTrips(trips);

  // The repository already has these trips, so don't push them back up.
  startRepositorySync({ pushExisting: false });
}
