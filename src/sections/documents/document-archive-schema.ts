import { z } from 'zod';

const locationText = z.string().trim().max(200);

export const DocumentArchiveLocationSchema = z.object({
  building: locationText,
  floor: locationText,
  room: locationText,
  other: locationText,
}).refine((location) => Object.values(location).some(Boolean), {
  path: ['other'],
  message: 'กรุณาระบุสถานที่จัดเก็บอย่างน้อยหนึ่งช่อง',
});

export type DocumentArchiveLocation = z.infer<typeof DocumentArchiveLocationSchema>;
export type ArchivedDocumentLocation = DocumentArchiveLocation & { archivedAt: string };

export const documentArchiveLabels = {
  building: 'อาคาร',
  floor: 'ชั้น',
  room: 'ห้อง',
  other: 'สถานที่อื่น ๆ',
} satisfies Record<keyof DocumentArchiveLocation, string>;
