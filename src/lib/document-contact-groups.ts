import { z } from 'zod';

export const DocumentContactGroupNameSchema = z
  .string()
  .trim()
  .min(1, 'กรุณากรอกชื่อกลุ่ม')
  .max(200, 'ชื่อกลุ่มต้องไม่เกิน 200 ตัวอักษร');

export const DocumentContactPeopleSchema = z
  .array(
    z.object({
      name: z.string().trim().min(1, 'กรุณากรอกชื่อบุคคล').max(200, 'ชื่อต้องไม่เกิน 200 ตัวอักษร'),
    })
  )
  .max(100, 'เพิ่มได้ไม่เกิน 100 คนต่อกลุ่ม')
  .refine(
    (people) =>
      new Set(people.map(({ name }) => name.toLocaleLowerCase('th'))).size === people.length,
    'มีชื่อบุคคลซ้ำในกลุ่มนี้'
  );

export const DocumentContactGroupInputSchema = z.object({
  nameTh: DocumentContactGroupNameSchema,
  people: DocumentContactPeopleSchema,
  isActive: z.boolean().default(true),
});

export type DocumentContactPerson = z.infer<typeof DocumentContactPeopleSchema>[number];

export type DocumentContactGroup = {
  id: string;
  name: string;
  people: DocumentContactPerson[];
  is_active: boolean;
};

export const DOCUMENT_CONTACT_GROUP_FIELDS = 'id, name, people, is_active';
export const DOCUMENT_CONTACT_GROUP_OPTIONS_QUERY_KEY = ['document-contact-group-options'];
