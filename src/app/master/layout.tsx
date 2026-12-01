'use client';

import { useMemo } from 'react';

import { containerClasses } from '@mui/material/Container';

import { paths } from 'src/routes/paths';
import { usePathname } from 'src/routes/hooks';

import { DashboardLayout } from 'src/layouts/dashboard';
import { navData as masterNavData } from 'src/layouts/nav-config-master';

import { useSystemUiSettings } from 'src/sections/system-ui-settings/use-system-ui-settings';
import { applyDashboardExperimentalBadges } from 'src/sections/system-ui-settings/apply-experimental-menu-badges';

import { useAuthContext } from 'src/auth/hooks';
import {
  AuthGuard,
  AcceptLegalGuard,
  RoleRedirectGuard,
  MustChangePasswordGuard,
} from 'src/auth/guard';

// ----------------------------------------------------------------------

type Props = {
  children: React.ReactNode;
};

export default function Layout({ children }: Props) {
  const { user } = useAuthContext();
  const pathname = usePathname();
  const uiSettingsQuery = useSystemUiSettings(Boolean(user));
  const navData = useMemo(
    () =>
      applyDashboardExperimentalBadges(
        masterNavData,
        uiSettingsQuery.data?.experimentalMenuPaths ?? []
      ),
    [uiSettingsQuery.data?.experimentalMenuPaths]
  );

  return (
    <AuthGuard>
      <RoleRedirectGuard currentRole={user?.role} allowedRoles={['master_admin']}>
        <MustChangePasswordGuard mustChangePassword={user?.must_change_password}>
          <AcceptLegalGuard acceptedLegalAt={user?.accepted_legal_at}>
            <DashboardLayout
              hideHeader={pathname.startsWith(`${paths.master.systemDocumentTemplates}/`)}
              slotProps={{
                nav: { data: navData },
                main: {
                  sx: {
                    [`& .${containerClasses.root}:not(.${containerClasses.root} .${containerClasses.root})`]:
                      { maxWidth: 'none' },
                  },
                },
              }}
            >
              {children}
            </DashboardLayout>
          </AcceptLegalGuard>
        </MustChangePasswordGuard>
      </RoleRedirectGuard>
    </AuthGuard>
  );
}
