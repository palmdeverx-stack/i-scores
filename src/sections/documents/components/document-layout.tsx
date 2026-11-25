import type { ReactNode } from 'react';

import { DashboardContent } from 'src/layouts/dashboard';

export function DocumentLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardContent maxWidth={false} sx={{ minWidth: 0, px: { lg: 3 }, pb: 6 }}>
      {children}
    </DashboardContent>
  );
}
