import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Center, Group, Loader, Stack, Text } from '@mantine/core';
import { IconAlertCircle, IconBrandGoogleFilled } from '@tabler/icons-react';
import { signInErrorFromUrl, signInWithGoogle, takeReturnPath } from '../backend/supabase/auth';

/**
 * Where Google sends the browser back to.
 *
 * By the time this renders, BackendGate has already waited for the session, so
 * on success there is nothing to do but go back to the page the user left. The
 * interesting case is failure: Supabase reports a refused *link* here rather
 * than at the moment we asked for it, and the usual reason is that this Google
 * account already belongs to a guest from another browser. That has a sensible
 * answer — sign in as that account instead — so we offer it rather than just
 * showing the error.
 */
export function AuthCallbackPage() {
  const navigate = useNavigate();
  const [problem, setProblem] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const message = signInErrorFromUrl();
    if (message) {
      setProblem(message);
      return;
    }
    navigate(takeReturnPath(), { replace: true });
  }, [navigate]);

  if (!problem) {
    return (
      <Center mih="60vh">
        <Stack align="center" gap="xs">
          <Loader />
          <Text c="dimmed" size="sm">
            Finishing sign-in…
          </Text>
        </Stack>
      </Center>
    );
  }

  return (
    <Center mih="60vh">
      <Card maw={520} padding="xl" withBorder>
        <Stack>
          <Alert color="orange" icon={<IconAlertCircle />} title="Couldn't connect that account">
            {problem}
          </Alert>
          <Group>
            <Button
              leftSection={<IconBrandGoogleFilled size={16} />}
              loading={retrying}
              onClick={() => {
                setRetrying(true);
                signInWithGoogle({ keepGuestTrips: false }).catch((err: unknown) => {
                  setRetrying(false);
                  setProblem(err instanceof Error ? err.message : String(err));
                });
              }}
            >
              Sign in with Google
            </Button>
            <Button variant="default" onClick={() => navigate('/', { replace: true })}>
              Keep using this browser's trips
            </Button>
          </Group>
          <Text size="xs" c="dimmed">
            Signing in shows the trips that Google account already has. Trips made as a guest in this
            browser stay here and won't be listed.
          </Text>
        </Stack>
      </Card>
    </Center>
  );
}
