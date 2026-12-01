'use client';

import type { DocumentContent } from '../document-content';
import type { SchoolDocumentTemplate } from '../document-catalog';

import { useMemo } from 'react';

import PdfDocumentPreview from 'src/components/pdf-document-preview/pdf-document-preview';

import { EditableDocumentPdf } from './editable-document-pdf';

export default function EditableDocumentPreview({
  content,
  template,
  title,
  label,
  hidePageLabels,
  showPrint,
  openInNewTab,
}: {
  content: DocumentContent;
  template?: SchoolDocumentTemplate;
  title: string;
  label?: string;
  hidePageLabels?: boolean;
  showPrint?: boolean;
  openInNewTab?: boolean;
}) {
  const pdfTitle = title.replace(/[\\/:*?"<>|]/g, '-');
  const document = useMemo(
    () => <EditableDocumentPdf content={content} template={template} title={pdfTitle} />,
    [content, template, pdfTitle]
  );
  return (
    <PdfDocumentPreview
      document={document}
      fileName={`${pdfTitle}.pdf`}
      label={label ?? template?.name ?? title}
      hidePageLabels={hidePageLabels}
      showPrint={showPrint}
      openInNewTab={openInNewTab}
    />
  );
}
