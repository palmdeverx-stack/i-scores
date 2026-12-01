import { z } from 'zod';

import { requireRole } from 'src/lib/auth-token';

export function documentTypeSchoolScope(request: Request, masterOnly = false) {
  const caller = requireRole(request, ['school_admin', 'master_admin']);
  const schoolId = new URL(request.url).searchParams.get('schoolId');
  if (caller?.role === 'master_admin' && !caller.schoolId) {
    const scope = z.uuid().safeParse(schoolId);
    return scope.success ? scope.data : null;
  }
  return !masterOnly && caller?.role === 'school_admin' && !schoolId ? caller.schoolId : null;
}
