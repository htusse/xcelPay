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
        sx={{ bottom: { xs: 100, md: 24 } }}
      />
    </NotifyContext.Provider>
  );
}

export const useNotify = () => useContext(NotifyContext);
