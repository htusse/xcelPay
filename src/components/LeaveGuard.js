import React, { useCallback, useEffect, useRef } from 'react';
import { useBlocker, useNavigate } from 'react-router-dom';
import { Button, Dialog, Stack, Typography } from '@mui/material';
import { tokens } from '../theme';

// Asks before leaving a page with unsaved changes: in-app navigation shows a dialog,
// closing or reloading the tab shows the browser's own prompt.
export function useLeaveGuard(when, { title = 'Leave without saving?', body = 'Your changes on this page haven’t been saved.' } = {}) {
  const whenRef = useRef(when);
  whenRef.current = when;
  const blocker = useBlocker(
    useCallback(({ currentLocation, nextLocation }) => whenRef.current && currentLocation.pathname !== nextLocation.pathname, [])
  );
  useEffect(() => {
    if (!when) return undefined;
    const onUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [when]);

  // Call before navigating away on purpose (after saving), so the guard doesn't ask.
  const allow = useCallback(() => {
    whenRef.current = false;
  }, []);

  const blocked = blocker.state === 'blocked';
  const dialog = (
    <Dialog
      open={blocked}
      onClose={() => blocked && blocker.reset()}
      aria-labelledby="leave-guard-title"
      PaperProps={{ sx: { width: 420, maxWidth: 'calc(100% - 32px)', p: 3 } }}
    >
      <Typography id="leave-guard-title" variant="h1" component="h2" sx={{ mb: 1 }}>{title}</Typography>
      <Typography sx={{ fontSize: 15, lineHeight: '22px', color: tokens.ink700 }}>{body}</Typography>
      <Stack direction="row" spacing={1.5} justifyContent="flex-end" sx={{ mt: 3 }}>
        <Button variant="outlined" onClick={() => blocker.reset()}>Keep editing</Button>
        <Button
          onClick={() => blocker.proceed()}
          sx={{ bgcolor: tokens.status.overdue.bg, color: tokens.status.overdue.fg, '&:hover': { bgcolor: '#F9D5D0' } }}
        >
          Discard changes
        </Button>
      </Stack>
    </Dialog>
  );
  return { dialog, allow };
}

// "Back" that stays inside the app: if the page was opened directly (no in-app history),
// go to a sensible page instead of leaving the site.
export function useSafeBack() {
  const navigate = useNavigate();
  return useCallback(
    (fallback) => {
      const idx = window.history.state && typeof window.history.state.idx === 'number' ? window.history.state.idx : 0;
      if (idx > 0) navigate(-1);
      else navigate(fallback, { replace: true });
    },
    [navigate]
  );
}
