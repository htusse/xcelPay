import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Typography, Button, Dialog, Stack } from '@mui/material';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { tokens } from '../theme';
import { Sheet, useDialogMode } from './ui';
import { useStore } from '../lib/store';
import { formatMoney } from '../lib/format';
import { totals, displayStatus, STATUS_LABEL } from '../lib/invoice';
import { useNotify } from './Notify';

export const dangerSx = { bgcolor: tokens.status.overdue.bg, color: tokens.status.overdue.fg, '&:hover': { bgcolor: '#F9D5D0' } };

export default function ConfirmDelete({ open, invoice, onClose, afterDelete }) {
  const desktop = useDialogMode();
  const { dispatch } = useStore();
  const navigate = useNavigate();
  const notify = useNotify();
  if (!invoice) return null;
  const label = invoice.number || 'this draft';
  const status = STATUS_LABEL[displayStatus(invoice)].toLowerCase();
  const doDelete = () => {
    dispatch({ type: 'deleteInvoice', id: invoice.id });
    onClose();
    notify(`${invoice.number || 'Draft'} deleted`);
    if (afterDelete) navigate(afterDelete);
  };
  const content = (
    <Stack spacing={2} alignItems={desktop ? 'flex-start' : 'center'} sx={{ textAlign: desktop ? 'left' : 'center' }}>
      <Box sx={{ width: 52, height: 52, borderRadius: 999, bgcolor: tokens.status.overdue.bg, color: tokens.status.overdue.fg, display: 'grid', placeItems: 'center' }}>
        <DeleteOutlineRounded />
      </Box>
      <Typography id="confirm-delete-title" variant="h1" component="h2">Delete {label}?</Typography>
      <Typography sx={{ fontSize: 15, lineHeight: '22px', color: tokens.ink700 }}>
        This {status} {invoice.kind === 'quote' ? 'quote' : 'invoice'} for {invoice.client?.name || 'no client'} ({formatMoney(totals(invoice).total, invoice.currency)}) will be removed from this device. You can’t undo this.
      </Typography>
    </Stack>
  );
  if (desktop) {
    return (
      <Dialog open={open} onClose={onClose} aria-labelledby="confirm-delete-title" PaperProps={{ sx: { width: 440, p: 3.5 } }}>
        {content}
        <Stack direction="row" spacing={1.5} justifyContent="flex-end" sx={{ mt: 3 }}>
          <Button variant="outlined" onClick={onClose}>Keep invoice</Button>
          <Button onClick={doDelete} sx={dangerSx}>Delete</Button>
        </Stack>
      </Dialog>
    );
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      labelledBy="confirm-delete-title"
      actions={[
        <Button key="k" variant="outlined" fullWidth onClick={onClose}>Keep invoice</Button>,
        <Button key="d" fullWidth onClick={doDelete} sx={dangerSx}>Delete invoice</Button>,
      ]}
    >
      {content}
    </Sheet>
  );
}
