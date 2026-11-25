import type { DocumentContent } from 'src/sections/documents/document-content';

import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { allowsExternalOrganizations } from 'src/lib/document-types';

type DocumentMasterReferences = Pick<
  DocumentContent,
  'documentTypeId' | 'documentTypeName' | 'externalOrganizationId' | 'externalOrganizationName'
>;

export async function resolveDocumentType(
  content: DocumentContent,
  schoolId: string,
  previous?: DocumentMasterReferences | null
) {
  let sourceRule: string | undefined;
  let historicalType = false;

  if (!content.documentTypeId) {
    delete content.documentTypeName;
  } else {
    const { data, error } = await supabaseAdmin
      .from('school_document_types')
      .select('name, source_rule')
      .eq('school_id', schoolId)
      .eq('id', content.documentTypeId)
      .eq('is_active', true)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ message: 'ตรวจสอบประเภทเอกสารไม่สำเร็จ' }, { status: 500 });
    }

    if (data) {
      sourceRule = data.source_rule;
      content.documentTypeName = data.name;
    } else if (content.documentTypeId === previous?.documentTypeId && previous.documentTypeName) {
      historicalType = true;
      content.documentTypeName = previous.documentTypeName;
    } else {
      return NextResponse.json({ message: 'ประเภทเอกสารนี้ไม่พร้อมใช้งาน' }, { status: 400 });
    }
  }

  if (content.externalOrganizationId && !allowsExternalOrganizations(sourceRule)) {
    const sameOrganization = content.externalOrganizationId === previous?.externalOrganizationId;
    if (!sameOrganization) {
      return NextResponse.json(
        { message: 'ประเภทเอกสารนี้ไม่รองรับหน่วยงานภายนอก' },
        { status: 400 }
      );
    }
    if (!historicalType) {
      delete content.externalOrganizationId;
      content.source = 'internal';
    }
  }

  if (content.externalOrganizationId) {
    const { data, error } = await supabaseAdmin
      .from('school_external_organizations')
      .select('name')
      .eq('school_id', schoolId)
      .eq('id', content.externalOrganizationId)
      .eq('is_active', true)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ message: 'ตรวจสอบหน่วยงานภายนอกไม่สำเร็จ' }, { status: 500 });
    }

    if (data) {
      content.externalOrganizationName = data.name;
    } else if (
      content.externalOrganizationId === previous?.externalOrganizationId &&
      previous.externalOrganizationName
    ) {
      content.externalOrganizationName = previous.externalOrganizationName;
    } else {
      return NextResponse.json({ message: 'หน่วยงานภายนอกนี้ไม่พร้อมใช้งาน' }, { status: 400 });
    }
    content.source = 'external';
  } else {
    delete content.externalOrganizationName;
    if (sourceRule === 'internal' || sourceRule === 'external') content.source = sourceRule;
  }

  if (content.source === 'internal') delete content.organizationLogoUrl;
  return null;
}
