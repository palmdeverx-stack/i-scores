'use client';

import { useQuery } from '@tanstack/react-query';

import { useAuthContext } from 'src/auth/hooks';

export const DOCUMENT_NUMBER_PERMISSION_QUERY_KEY = ['document-number-permission'];

export function useDocumentNumberPermission() {
  const { user } = useAuthContext();
  return useQuery({
    queryKey: [...DOCUMENT_NUMBER_PERMISSION_QUERY_KEY, user?.school_id, user?.id],
    enabled: Boolean(user?.school_id && user?.id),
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/documents/numbering-permission', {
        signal,
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('ตรวจสอบสิทธิ์ออกเลขไม่สำเร็จ');
      const { allowed } = await response.json();
      return allowed === true;
    },
  });
}
