import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Button } from '@mui/material';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';
import { Card, EmptyState } from '../components/ui';

export default function NotFound() {
  return (
    <Card>
      <EmptyState
        icon={SearchOffRounded}
        title="Page not found"
        headingComponent="h1"
        body="This address doesn’t match a page in XcelPay. It may have been mistyped or the link may be old."
        action={<Button variant="contained" component={RouterLink} to="/">Go to the dashboard</Button>}
      />
    </Card>
  );
}
