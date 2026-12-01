import type { paths } from 'src/routes/paths';
import type { NavItemDataProps } from 'src/components/nav-section';

import {
  RiMailLine,
  RiBookOpenLine,
  RiFileChartLine,
  RiFileList3Line,
  RiFileSearchLine,
  RiCalendarScheduleLine,
} from 'src/components/remix-icon';

import { SCHOOL_DOCUMENT_TEMPLATES } from 'src/sections/documents/document-catalog';
import { DocumentWorkNavIcon } from 'src/sections/documents/components/document-work-nav-icon';

export function createDocumentNav(
  documents: Omit<typeof paths.admin.documents, 'all'>,
  schoolDocumentsPath?: string
): NavItemDataProps[] {
  const access = {
    featureKey: 'academic.documents',
    requiresDepartmentPermission: 'documents.access',
  };

  return [
    { ...access, title: 'งานของฉัน', path: documents.work, icon: <DocumentWorkNavIcon /> },
    {
      ...access,
      title: 'เอกสารของฉัน',
      path: documents.my,
      activePaths: [`${documents.root}/new`],
      icon: <RiFileList3Line />,
    },
    ...(schoolDocumentsPath
      ? [{ ...access, title: 'เอกสารในระบบ', path: schoolDocumentsPath, icon: <RiFileSearchLine /> }]
      : []),
    {
      ...access,
      title: 'หนังสือรับ–ส่งภายนอก',
      path: documents.externalCorrespondence,
      icon: <RiMailLine />,
    },
    {
      ...access,
      title: 'จองเลขเอกสาร',
      path: documents.reserve,
      icon: <RiCalendarScheduleLine />,
    },
    {
      ...access,
      title: 'แม่แบบและตัวอย่างเอกสาร',
      path: documents.templates,
      activePaths: SCHOOL_DOCUMENT_TEMPLATES.map((template) => documents.detail(template.slug)),
      icon: <RiFileSearchLine />,
    },
    {
      ...access,
      title: 'แบบฟอร์มงานทะเบียน',
      path: documents.registrarForms,
      icon: <RiFileChartLine />,
    },
    {
      ...access,
      title: 'คู่มือขั้นตอนงานเอกสาร',
      path: documents.workflowGuide,
      icon: <RiBookOpenLine />,
    },
  ];
}
