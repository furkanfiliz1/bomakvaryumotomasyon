import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

// Consume the one-shot navigation intent so Back does not reopen an editor.
export function useQuickEntry(open: () => void) {
  const { state, pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (state?.bomCreate) {
      open();
      navigate({ pathname, search, hash }, { replace: true, state: { ...state, bomCreate: false } });
    }
  }, [state, pathname, search, hash, navigate, open]);
}
