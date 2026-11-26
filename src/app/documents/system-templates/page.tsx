import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { paths } from 'src/routes/paths';

import { verifyAppToken, ACCESS_TOKEN_COOKIE } from 'src/lib/auth-token';

import { getHomePathForRole } from 'src/auth/utils/role-home-path';

export default async function Page() {
  const token = (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value;
  const caller = token ? verifyAppToken(token) : null;
  if (!caller) redirect(paths.auth.jwt.signIn);
  if (caller.role === 'master_admin') redirect(paths.master.systemDocumentTemplates);
  if (caller.role === 'school_admin') redirect(paths.admin.documents.templates);
  if (caller.role === 'teacher') redirect(paths.teacher.documents.templates);
  redirect(getHomePathForRole(caller.role));
}
