'use client';

import { useQuery } from '@tanstack/react-query';

import { hasWorkspacePermission } from 'src/lib/workspace-access';

import { useAuthContext } from 'src/auth/hooks';

type DocumentWorkCounts = { pending: number; sent: number; completed: number };

export function useDocumentWorkCounts() {
  const { user } = useAuthContext();
  return useQuery({
    queryKey: ['document-work', user?.school_id, user?.id, 'counts'],
    enabled: Boolean(
      user?.id && user?.school_id && hasWorkspacePermission(user, 'documents.access')
    ),
    refetchInterval: 30_000,
    staleTime: 15_000,
    queryFn: async ({ signal }): Promise<DocumentWorkCounts> => {
      const response = await fetch('/api/documents/work?counts=1', { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('โหลดจำนวนงานไม่สำเร็จ');
      return response.json();
    },
  });
}
