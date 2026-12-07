import { useState } from 'react';
import { Alert, Avatar, Button, CloseButton, Group, Menu, Stack, Text, Tooltip } from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { IconBrandGoogleFilled, IconDeviceMobile, IconLogout } from '@tabler/icons-react';
import { backendKind } from '../backend';
import { useAccount, useGoogleAvailable } from '../backend/useAccount';
import { signInWithGoogle, signOut } from '../backend/supabase/auth';
import { useTripStore } from '../store/tripStore';

const NOTICE_DISMISSED_KEY = 'gtp:guestNoticeDismissed';

/**
 * Starts the Google redirect.
 *
 * Whether this *links* the current guest or *replaces* it turns on one thing:
 * does the guest have anything to lose? With trips in the list we link, so they
 * carry over. With an empty list there is nothing to preserve, and a plain
 * sign-in avoids the "already linked to another guest" dead end entirely.
 */
function useGoogleSignIn() {
  const hasTrips = useTripStore((s) => Object.keys(s.trips).length > 0);
  const [busy, setBusy] = useState(false);

  const start = () => {
    setBusy(true);
    signInWithGoogle({ keepGuestTrips: hasTrips }).catch((err: unknown) => {
      setBusy(false);
      notifications.show({
        color: 'red',
        title: "Couldn't start sign-in",
        message: err instanceof Error ? err.message : String(err),
        autoClose: false,
      });
    });
  };

  return { start, busy };
}

function confirmSignOut() {
  modals.openConfirmModal({
    title: 'Sign out?',
    centered: true,
    children: (
      <Text size="sm">
        Your trips stay on the server — sign back in with the same Google account to see them again.
      </Text>
    ),
    labels: { confirm: 'Sign out', cancel: 'Stay signed in' },
    onConfirm: () => {
      // A full reload is the honest way to swap accounts: it clears the trips
      // belonging to the old one out of the store instead of leaving them
      // on screen where the next save would fail.
      void signOut().finally(() => window.location.assign('/'));
    },
  });
}

/**
 * The account control in the header: an invitation to sign in while the visitor
 * is a guest, and their avatar once they have. Absent in local mode, where there
 * are no accounts.
 */
export function AccountMenu() {
  const account = useAccount();
  const googleAvailable = useGoogleAvailable();
  const { start, busy } = useGoogleSignIn();

  if (backendKind !== 'supabase' || !account) return null;

  if (account.isGuest) {
    if (!googleAvailable) return null;
    return (
      <Tooltip label="Reach your trips from any browser or phone" position="bottom" withArrow>
        <Button
          variant="light"
          size="compact-md"
          leftSection={<IconBrandGoogleFilled size={15} />}
          loading={busy}
          onClick={start}
        >
          Save my trips
        </Button>
      </Tooltip>
    );
  }

  const initial = (account.name ?? account.email ?? '?').trim().charAt(0).toUpperCase();

  return (
    <Menu position="bottom-end" withArrow shadow="md">
      <Menu.Target>
        <Tooltip label={account.name ?? account.email ?? 'Account'} position="bottom" withArrow>
          <Avatar
            src={account.avatarUrl}
            alt={account.name ?? 'Your account'}
            radius="xl"
            size="md"
            color="teal"
            style={{ cursor: 'pointer' }}
          >
            {initial}
          </Avatar>
        </Tooltip>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>
          <Stack gap={0}>
            {account.name && <Text size="sm" fw={600} c="var(--mantine-color-text)">{account.name}</Text>}
            {account.email && (
              <Text size="xs" c="dimmed">
                {account.email}
              </Text>
            )}
          </Stack>
        </Menu.Label>
        <Menu.Divider />
        <Menu.Item leftSection={<IconLogout size={16} />} onClick={confirmSignOut}>
          Sign out
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

/**
 * The warning that matters most in this app: a guest's trips are tied to this
 * browser's storage. Clear it, or open the app on a phone, and there is no way
 * back to them — not even the invite code, because the code is only visible from
 * inside the trip. Shown once the guest actually has something to lose.
 */
export function GuestTripsNotice() {
  const account = useAccount();
  const googleAvailable = useGoogleAvailable();
  const hasTrips = useTripStore((s) => Object.keys(s.trips).length > 0);
  const { start, busy } = useGoogleSignIn();
  const [dismissed, setDismissed] = useState(() => readDismissed());

  if (backendKind !== 'supabase' || !googleAvailable) return null;
  if (!account?.isGuest || !hasTrips || dismissed) return null;

  return (
    <Alert
      color="yellow"
      variant="light"
      icon={<IconDeviceMobile />}
      title="These trips only exist in this browser"
    >
      <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
        <Text size="sm" maw={620}>
          You're browsing as a guest. Clearing your browser data — or opening the app on your phone —
          starts you over with an empty list, and there's no way to get these trips back. Signing in
          with Google keeps them and makes them reachable from anywhere.
        </Text>
        <Group gap="xs" wrap="nowrap">
          <Button
            size="xs"
            leftSection={<IconBrandGoogleFilled size={14} />}
            loading={busy}
            onClick={start}
          >
            Sign in with Google
          </Button>
          <CloseButton
            aria-label="Dismiss"
            onClick={() => {
              setDismissed(true);
              writeDismissed();
            }}
          />
        </Group>
      </Group>
    </Alert>
  );
}

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(NOTICE_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function writeDismissed(): void {
  try {
    window.localStorage.setItem(NOTICE_DISMISSED_KEY, '1');
  } catch {
    // Storage blocked: the notice comes back next visit, which is no disaster.
  }
}
