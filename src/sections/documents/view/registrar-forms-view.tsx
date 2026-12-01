'use client';

import { useQuery } from '@tanstack/react-query';

import { useAuthContext } from 'src/auth/hooks';
import { DepartmentPermissionGuard } from 'src/auth/guard';

import { DocumentListView } from './document-list-view';
import {
  getSavedDocumentTemplate,
  PP5_REGISTRAR_TEMPLATE_SLUG,
  DOCUMENT_TEMPLATES_QUERY_KEY,
} from '../document-template-actions';

export function RegistrarFormsView({
  pp5Path,
  manage = false,
}: {
  pp5Path: string;
  manage?: boolean;
}) {
  const { user } = useAuthContext();
  const { data } = useQuery({
    queryKey: [
      DOCUMENT_TEMPLATES_QUERY_KEY,
      user?.school_id,
      PP5_REGISTRAR_TEMPLATE_SLUG,
      user?.role,
    ],
    queryFn: ({ signal }) => getSavedDocumentTemplate(PP5_REGISTRAR_TEMPLATE_SLUG, signal),
    enabled: Boolean(user?.school_id),
  });
  const pp5Template = data?.published;
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <DocumentListView
        allowGrid
        showPaper={false}
        showMyDocuments={false}
        pageTitle={manage ? 'แม่แบบฟอร์มงานทะเบียน' : 'แบบฟอร์มงานทะเบียน'}
        pageDescription={
          manage
            ? 'แก้ไขแม่แบบสำหรับสร้างเอกสารงานทะเบียน'
            : 'เลือกแบบฟอร์มเพื่อพรีวิว จัดทำ และส่งเอกสารลงนาม'
        }
        itemLabel="แบบฟอร์ม"
        templates={[
          {
            slug: 'pp5',
            code: 'ปพ.5',
            name: pp5Template?.title ?? 'ปพ.5 แบบบันทึกผลการพัฒนาคุณภาพผู้เรียน',
            description: pp5Template?.purpose ?? 'เลือกผลการเรียนรายวิชาเพื่อจัดทำ ปพ.5',
            paper: 'A4 แนวนอน',
            source: 'ภาคเรียน ห้องเรียน รายวิชา และผลการเรียน',
            sections: [],
            action: {
              href: pp5Path,
              label: manage ? 'แก้ไขแม่แบบฟอร์ม' : 'ใช้แบบฟอร์ม',
              create: manage ? { href: `${pp5Path}?create=1`, label: 'ใช้แบบฟอร์ม' } : undefined,
              preview: { href: `${pp5Path}?preview=1`, label: 'พรีวิวแบบฟอร์ม' },
            },
          },
        ]}
      />
    </DepartmentPermissionGuard>
  );
}
