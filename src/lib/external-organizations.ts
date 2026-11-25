import { z } from 'zod';

export const EXTERNAL_ORGANIZATION_FIELDS =
  'id, code, name, name_en, description, details, sort_order, is_active, is_system';

export const EXTERNAL_ORGANIZATION_TYPES = {
  education_authority: 'หน่วยงานกำกับดูแลการศึกษา',
  educational_institution: 'สถานศึกษา',
  government: 'หน่วยงานราชการ',
  local_government: 'องค์กรปกครองส่วนท้องถิ่น',
  private: 'หน่วยงานเอกชน',
  other: 'อื่น ๆ',
};

export const ExternalOrganizationDetailsSchema = z.object({
  shortName: z.string().trim().max(200),
  organizationType: z
    .string()
    .refine((value) => Object.hasOwn(EXTERNAL_ORGANIZATION_TYPES, value), {
      error: 'กรุณาเลือกประเภทหน่วยงาน',
    }),
  recipientPosition: z.string().trim().max(200),
  department: z.string().trim().max(200),
  address: z.string().trim().max(1000),
  province: z.string().trim().max(100),
  district: z.string().trim().max(100).optional(),
  subdistrict: z.string().trim().max(100).optional(),
  postalCode: z
    .string()
    .trim()
    .regex(/^$|^\d{5}$/, { error: 'กรุณากรอกรหัสไปรษณีย์ 5 หลัก' }),
  phone: z.string().trim().max(50),
  email: z.union([z.literal(''), z.email({ error: 'อีเมลไม่ถูกต้อง' })]),
});

export type ExternalOrganizationDetails = z.infer<typeof ExternalOrganizationDetailsSchema>;

export const EMPTY_EXTERNAL_ORGANIZATION_DETAILS: ExternalOrganizationDetails = {
  shortName: '',
  organizationType: '',
  recipientPosition: '',
  department: '',
  address: '',
  province: '',
  district: '',
  subdistrict: '',
  postalCode: '',
  phone: '',
  email: '',
};

export const CreateExternalOrganizationSchema = z.object({
  nameTh: z.string().trim().min(1).max(200),
  nameEn: z.string().trim().max(200),
  description: z.string().trim().max(1000).optional(),
  details: ExternalOrganizationDetailsSchema.optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.int32().nonnegative(),
});

export const UpdateExternalOrganizationSchema = CreateExternalOrganizationSchema.extend({
  isActive: z.boolean(),
});

export type CreateExternalOrganizationInput = z.infer<typeof CreateExternalOrganizationSchema>;
export type UpdateExternalOrganizationInput = z.infer<typeof UpdateExternalOrganizationSchema>;

export type ExternalOrganizationItem = {
  id: string;
  code: string;
  name: string;
  name_en: string | null;
  description: string | null;
  details: ExternalOrganizationDetails | null;
  sort_order: number;
  is_active: boolean;
  is_system: boolean;
};
