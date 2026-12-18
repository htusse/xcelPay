import React, { createContext, useCallback, useContext, useState } from 'react';
import { Snackbar } from '@mui/material';

const NotifyContext = createContext(() => {});

export function NotifyProvider({ children }) {
  const [msg, setMsg] = useState(null);
  const notify = useCallback((message) => setMsg({ message, key: Date.now() }), []);
  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <Snackbar
        key={msg?.key}
        open={Boolean(msg)}
        autoHideDuration={3500}
        onClose={() => setMsg(null)}
        message={msg?.message}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        // Above the tab bar and the invoice action bar on phones, and click-through so it can
        // never cover a button (MUI also pauses the timer while the pointer is over it).
        sx={{ bottom: { xs: 'calc(168px + env(safe-area-inset-bottom))', lg: 24 }, pointerEvents: 'none', '& .MuiSnackbarContent-root': { pointerEvents: 'none' } }}
      />
    </NotifyContext.Provider>
  );
}

export const useNotify = () => useContext(NotifyContext);
