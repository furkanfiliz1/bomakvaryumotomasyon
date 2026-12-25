import { Alert, Box, Button, CircularProgress, Stack } from '@mui/material';
import { onAuthStateChanged } from 'firebase/auth';
import { useEffect, useState, type ReactNode } from 'react';
import { useAppDispatch } from '@hooks';
import { authRedux, persistor } from '@store';
import { PersistGate } from 'redux-persist/integration/react';
import { checkTestAccess, checkTestRules, signOutTest, testAuth } from './testAuth';

function Gate({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let sequence = 0;
    let stop: () => void = () => undefined;
    const fail = (e: unknown) => {
      if (!active) return;
      dispatch(authRedux.logout());
      setError(e instanceof Error ? e.message : 'Test Firebase bağlantısı doğrulanamadı.');
      setReady(true);
    };
    checkTestRules()
      .then(() => {
        if (!active) return;
        stop = onAuthStateChanged(
          testAuth,
          async (user) => {
            const id = ++sequence;
            setReady(false);
            setError('');
            try {
              if (user) {
                await checkTestAccess();
                if (!active || id !== sequence) return;
                dispatch(
                  authRedux.login({
                    token: 'firebase-test-session',
                    user: { userName: user.email || 'Test', email: user.email || undefined },
                  }),
                );
              } else dispatch(authRedux.logout());
              if (active && id === sequence) setReady(true);
            } catch (e) {
              if (id === sequence) fail(e);
            }
          },
          fail,
        );
      })
      .catch(fail);
    return () => {
      active = false;
      stop();
    };
  }, [dispatch]);

  if (error)
    return (
      <Box minHeight="100dvh" display="grid" sx={{ placeItems: 'center', p: 2 }}>
        <Stack spacing={2} maxWidth={540}>
          <Alert severity="error">{error} · Test projesi: bomakvaryum-test</Alert>
          <Button variant="outlined" onClick={() => window.location.reload()}>
            Yeniden dene
          </Button>
          <Button
            onClick={async () => {
              await signOutTest();
              window.location.reload();
            }}
          >
            Çıkış yap ve yeniden gir
          </Button>
        </Stack>
      </Box>
    );
  if (!ready)
    return (
      <Box minHeight="100dvh" display="grid" sx={{ placeItems: 'center' }}>
        <CircularProgress aria-label="Test Firebase doğrulanıyor" />
      </Box>
    );
  return <>{children}</>;
}

export default function TestAuthGate({ children }: { children: ReactNode }) {
  return (
    <PersistGate persistor={persistor} loading={<CircularProgress aria-label="Oturum hazırlanıyor" />}>
      <Gate>{children}</Gate>
    </PersistGate>
  );
}
