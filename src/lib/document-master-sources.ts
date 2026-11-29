import { paths } from 'src/routes/paths';

type DocumentMasterSource = {
  label: string;
  table: string;
  activeOnly: boolean;
  staffCategory?: 'position' | 'academic_rank' | 'employment_status';
  menu?: { title: string; path: string };
};

const sources = {
  'document-types': {
    label: 'ประเภทเอกสาร',
    table: 'school_document_types',
    activeOnly: true,
    menu: { title: 'ประเภทเอกสาร', path: paths.admin.masterData.documentTypes },
  },
  'external-organizations': {
    label: 'หน่วยงานภายนอก',
    table: 'school_external_organizations',
    activeOnly: true,
    menu: { title: 'หน่วยงานภายนอก', path: paths.admin.masterData.externalOrganizations },
  },
  'contact-groups': {
    label: 'กลุ่มรายชื่อผู้รับหนังสือ',
    table: 'school_document_contact_groups',
    activeOnly: true,
    menu: { title: 'หนังสือส่งออกเรียน', path: paths.admin.masterData.documentContactGroups },
  },
  'proposal-types': {
    label: 'ประเภทการเสนอหนังสือ',
    table: 'school_document_proposal_types',
    activeOnly: true,
    menu: { title: 'ประเภทการเสนอหนังสือ', path: paths.admin.masterData.documentProposalTypes },
  },
  'directive-types': {
    label: 'ประเภทการเกษียน / สั่งการ',
    table: 'school_document_directive_types',
    activeOnly: true,
    menu: {
      title: 'ประเภทการเกษียน / สั่งการ',
      path: paths.admin.masterData.documentDirectiveTypes,
    },
  },
  'signature-roles': {
    label: 'หน้าที่ในการลงนาม',
    table: 'school_document_signature_roles',
    activeOnly: true,
    menu: { title: 'หน้าที่ในการลงนาม', path: paths.admin.masterData.documentSignatureRoles },
  },
  departments: {
    label: 'ฝ่าย / หน่วยงานในโรงเรียน',
    table: 'departments',
    activeOnly: false,
  },
  positions: {
    label: 'ตำแหน่ง',
    table: 'staff_master_items',
    activeOnly: true,
    staffCategory: 'position',
  },
  'academic-ranks': {
    label: 'วิทยฐานะ',
    table: 'staff_master_items',
    activeOnly: true,
    staffCategory: 'academic_rank',
  },
  'employment-statuses': {
    label: 'สถานะปฏิบัติงาน',
    table: 'staff_master_items',
    activeOnly: true,
    staffCategory: 'employment_status',
  },
} satisfies Record<string, DocumentMasterSource>;

export type DocumentMasterSourceKey = keyof typeof sources;
export const DOCUMENT_MASTER_SOURCES: Record<DocumentMasterSourceKey, DocumentMasterSource> =
  sources;

export function isDocumentMasterSource(value: unknown): value is DocumentMasterSourceKey {
  return typeof value === 'string' && Object.hasOwn(DOCUMENT_MASTER_SOURCES, value);
}

export const DOCUMENT_MASTER_MENU_ITEMS = Object.values(DOCUMENT_MASTER_SOURCES).flatMap(
  ({ menu }) => (menu ? [menu] : [])
);
