'use client';

import { useMemo } from 'react';

import Box from '@mui/material/Box';

import { paths } from 'src/routes/paths';
import { usePathname } from 'src/routes/hooks';

import { navData as teacherNavData } from 'src/layouts/nav-config-teacher';
import { DashboardLayout, SchoolHeaderIdentity } from 'src/layouts/dashboard';

import { SplashScreen } from 'src/components/loading-screen';

import { useSystemUiSettings } from 'src/sections/system-ui-settings/use-system-ui-settings';
import { SchoolSubscriptionGuard } from 'src/sections/school-subscription/school-subscription-guard';
import { applyDashboardExperimentalBadges } from 'src/sections/system-ui-settings/apply-experimental-menu-badges';
import { PersonalWorkspaceImportBanner } from 'src/sections/personal-workspace-import/personal-workspace-import-banner';
import {
  filterDashboardNav,
  useSchoolSubscription,
} from 'src/sections/school-subscription/use-school-subscription';
import {
  dedupeTeacherNav,
  filterNavByDepartment,
  groupPersonalWorkspaceNav,
} from 'src/sections/teacher-department/filter-nav-by-department';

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
  const hideHeader =
    pathname === paths.teacher.documents.detail('new') ||
    [paths.teacher.documents.work, paths.teacher.documents.my].some((basePath) => {
      const prefix = `${basePath}/`;
      if (!pathname.startsWith(prefix)) return false;
      const id = pathname.slice(prefix.length);
      return Boolean(id && !id.includes('/'));
    });
  const subscriptionQuery = useSchoolSubscription(user?.school_id);
  const uiSettingsQuery = useSystemUiSettings(Boolean(user));
  const navData = useMemo(() => {
    const workspaceNav = user?.is_personal_workspace
      ? teacherNavData.map((group) => ({
          ...group,
          subheader: group.subheader === 'ภาพรวม' ? 'พื้นที่ส่วนตัว' : group.subheader,
          items: group.items.filter((item) => !item.path.endsWith('/lesson-plan-reviews')),
        }))
      : teacherNavData;
    const licensedNav = filterDashboardNav(
      workspaceNav,
      subscriptionQuery.data?.subscription.enabled_features ?? []
    );
    const navWithExperimentalBadge = applyDashboardExperimentalBadges(
      licensedNav,
      uiSettingsQuery.data?.experimentalMenuPaths ?? ['/teacher/lesson-plans']
    );
    if (user?.is_personal_workspace) {
      return groupPersonalWorkspaceNav(dedupeTeacherNav(navWithExperimentalBadge));
    }

    return dedupeTeacherNav(
      filterNavByDepartment(
        navWithExperimentalBadge,
        user?.departments ?? [],
        user?.department_permissions ?? [],
        !!user?.is_school_director,
        user?.manage_permissions ?? []
      )
    );
  }, [
    subscriptionQuery.data?.subscription.enabled_features,
    uiSettingsQuery.data?.experimentalMenuPaths,
    user?.departments,
    user?.department_permissions,
    user?.manage_permissions,
    user?.is_school_director,
    user?.is_personal_workspace,
  ]);

  return (
    <AuthGuard>
      <RoleRedirectGuard currentRole={user?.role} allowedRoles={['teacher']}>
        <MustChangePasswordGuard mustChangePassword={user?.must_change_password}>
          <AcceptLegalGuard acceptedLegalAt={user?.accepted_legal_at}>
            <DashboardLayout
              hideHeader={hideHeader}
              compactMobileHeader
              tabletHorizontalNav
              tabletQuery="sm"
              cssVars={{
                '--layout-nav-bg': '#FFFFFF',
                '--layout-nav-horizontal-bg': '#FFFFFF',
              }}
              slotProps={{
                nav: {
                  data: navData,
                  headerIdentity: <SchoolHeaderIdentity />,
                  mobileBottom: true,
                },
                header: {
                  sx: {
                    bgcolor: '#FFFFFF',
                    color: 'grey.900',
                  },
                },
              }}
            >
              <SchoolSubscriptionGuard
                loadingFallback={<SplashScreen role="status" aria-label="กำลังโหลดข้อมูลโรงเรียน" />}
              >
                {!user?.is_personal_workspace && (
                  <Box sx={{ px: { xs: 2, sm: 3 }, pt: 2 }}>
                    <PersonalWorkspaceImportBanner />
                  </Box>
                )}
                {children}
              </SchoolSubscriptionGuard>
            </DashboardLayout>
          </AcceptLegalGuard>
        </MustChangePasswordGuard>
      </RoleRedirectGuard>
    </AuthGuard>
  );
}
