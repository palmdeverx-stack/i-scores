'use client';

import { useMemo } from 'react';

import { paths } from 'src/routes/paths';
import { usePathname } from 'src/routes/hooks';

import { DashboardLayout } from 'src/layouts/dashboard';
import { navData as adminNavData } from 'src/layouts/nav-config-dashboard';

import { SplashScreen } from 'src/components/loading-screen';

import { useSystemUiSettings } from 'src/sections/system-ui-settings/use-system-ui-settings';
import { SchoolSubscriptionGuard } from 'src/sections/school-subscription/school-subscription-guard';
import { applyDashboardExperimentalBadges } from 'src/sections/system-ui-settings/apply-experimental-menu-badges';
import {
  filterDashboardNav,
  useSchoolSubscription,
} from 'src/sections/school-subscription/use-school-subscription';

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
  const documentEditorPrefix = `${paths.admin.documents.my}/`;
  const documentId = pathname.startsWith(documentEditorPrefix)
    ? pathname.slice(documentEditorPrefix.length)
    : '';
  const correspondencePrefix = `${paths.admin.documents.externalCorrespondence}/`;
  const correspondenceId = pathname.startsWith(correspondencePrefix)
    ? pathname.slice(correspondencePrefix.length)
    : '';
  const isIncomingDetail =
    Boolean(correspondenceId && !correspondenceId.includes('/')) &&
    !['new', 'outgoing'].includes(correspondenceId);
  const workDetailPrefix = `${paths.admin.documents.work}/`;
  const workId = pathname.startsWith(workDetailPrefix)
    ? pathname.slice(workDetailPrefix.length)
    : '';
  const schoolDocumentPrefix = `${paths.admin.documents.all}/`;
  const isSchoolDocumentPreview =
    pathname.startsWith(schoolDocumentPrefix) &&
    /^[^/]+\/preview\/?$/.test(pathname.slice(schoolDocumentPrefix.length));
  const hideHeader =
    pathname === paths.admin.documents.detail('new') ||
    pathname === `${paths.admin.documents.registrarForms}/pp5` ||
    ['new', 'outgoing/new'].includes(correspondenceId) ||
    pathname.startsWith(`${paths.admin.documents.templates}/`) ||
    Boolean(documentId && !documentId.includes('/')) ||
    isIncomingDetail ||
    isSchoolDocumentPreview ||
    Boolean(workId && !workId.includes('/'));

  const subscriptionQuery = useSchoolSubscription(user?.school_id);
  const uiSettingsQuery = useSystemUiSettings(Boolean(user));
  const navData = useMemo(
    () =>
      applyDashboardExperimentalBadges(
        filterDashboardNav(
          adminNavData,
          subscriptionQuery.data?.subscription.enabled_features ?? []
        ),
        uiSettingsQuery.data?.experimentalMenuPaths ?? []
      ),
    [
      subscriptionQuery.data?.subscription.enabled_features,
      uiSettingsQuery.data?.experimentalMenuPaths,
    ]
  );

  return (
    <AuthGuard>
      <RoleRedirectGuard currentRole={user?.role} allowedRoles={['school_admin']}>
        <MustChangePasswordGuard mustChangePassword={user?.must_change_password}>
          <AcceptLegalGuard acceptedLegalAt={user?.accepted_legal_at}>
            <DashboardLayout hideHeader={hideHeader} slotProps={{ nav: { data: navData } }}>
              <SchoolSubscriptionGuard
                loadingFallback={<SplashScreen role="status" aria-label="กำลังโหลดข้อมูลโรงเรียน" />}
              >
                {children}
              </SchoolSubscriptionGuard>
            </DashboardLayout>
          </AcceptLegalGuard>
        </MustChangePasswordGuard>
      </RoleRedirectGuard>
    </AuthGuard>
  );
}
