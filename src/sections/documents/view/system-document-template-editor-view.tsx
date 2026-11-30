'use client';

import { useQuery } from '@tanstack/react-query';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';

import { loadCertificateContent } from '../certificate-template';
import { DocumentEditorForm } from '../components/document-editor-form';
import { DocumentEditorHeading } from '../components/document-editor-heading';
import { DocumentEditorLoading } from '../components/document-editor-loading';
import { MEETING_MINUTES_TEMPLATE_CONTENT } from '../meeting-minutes-template';
import {
  loadDirectiveRegulationContent,
  alignDirectiveRegulationSignature,
} from '../directive-regulation-template';
import {
  copyTemplateAttachments,
  getSavedDocumentTemplate,
  SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY,
} from '../document-template-actions';

export function SystemDocumentTemplateEditorView({
  slug,
  copySlug,
}: {
  slug: string | null;
  copySlug?: string;
}) {
  const router = useRouter();
  const sourceSlug = slug ?? copySlug;
  const basePath = paths.master.systemDocumentTemplates;
  const stored = useQuery({
    queryKey: [SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY, 'master', sourceSlug],
    queryFn: ({ signal }) => getSavedDocumentTemplate(sourceSlug!, signal, true),
    enabled: Boolean(sourceSlug),
  });
  const template = stored.data?.draft ?? stored.data?.published;

  const files = template?.content.attachmentFiles;
  const version = stored.data?.draft ? 'draft' : 'published';
  const attachments = useQuery({
    queryKey: ['system-template-attachment-copy', copySlug, version, files],
    queryFn: ({ signal }) => copyTemplateAttachments(copySlug!, files!, version, signal, true),
    enabled: Boolean(!slug && copySlug && files?.length),
  });

  const needsDefaultContent = Boolean(template) && !template?.content.bodyHtml?.trim();
  const loadDefaultContent =
    slug === 'directive-documents'
      ? loadDirectiveRegulationContent
      : slug === 'certificate'
        ? loadCertificateContent
        : undefined;
  const generated = useQuery({
    queryKey: ['system-template-default-content', slug],
    queryFn: ({ signal }) => loadDefaultContent!(signal),
    enabled: Boolean(needsDefaultContent && loadDefaultContent),
  });

  if (stored.isLoading || attachments.isLoading || generated.isLoading)
    return <DocumentEditorLoading />;
  const error = stored.error ?? attachments.error ?? (needsDefaultContent ? generated.error : null);
  if (error) {
    return (
      <Alert
        severity="error"
        action={
          <Button
            onClick={() => {
              if (stored.error) void stored.refetch();
              else if (attachments.error) void attachments.refetch();
              else void generated.refetch();
            }}
          >
            ลองใหม่
          </Button>
        }
      >
        {error.message}
      </Alert>
    );
  }
  if (sourceSlug && !template) return <Alert severity="info">ไม่พบแม่แบบติดระบบ</Alert>;

  const defaultContent =
    slug === 'meeting-minutes' && needsDefaultContent
      ? MEETING_MINUTES_TEMPLATE_CONTENT
      : needsDefaultContent
        ? generated.data
        : undefined;
  const templateContent = defaultContent
    ? { ...template?.content, ...defaultContent }
    : template?.content;
  const bodyHtml = templateContent?.bodyHtml;

  return (
    <DocumentEditorForm
      key={slug ?? (copySlug ? `copy:${copySlug}` : 'new')}
      copyTitle={Boolean(copySlug)}
      adminEditorLayout
      systemTemplateEditor
      templateEditorSlug={slug}
      savedTemplate={
        template && templateContent
          ? {
              ...template,
              content: {
                ...templateContent,
                bodyHtml:
                  slug === 'directive-documents' && bodyHtml
                    ? alignDirectiveRegulationSignature(bodyHtml)
                    : bodyHtml,
              },
            }
          : undefined
      }
      copiedAttachments={attachments.data}
      defaultTemplateSlug="memo"
      school={{ id: '', name: '', document_prefix: null }}
      authorName=""
      heading={(action, title, description, onTitleClick, titleDisabled) => (
        <DocumentEditorHeading
          backPath={basePath}
          backLabel="กลับไปแม่แบบติดระบบ"
          action={action}
          title={title}
          description={description}
          onTitleClick={onTitleClick}
          titleDisabled={titleDisabled}
        />
      )}
      onTemplateCreated={(key) => router.replace(`${basePath}/${encodeURIComponent(key)}`)}
      onSaved={() => router.push(basePath)}
      onCancel={() => router.push(basePath)}
    />
  );
}
