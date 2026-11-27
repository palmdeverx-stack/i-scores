'use client';

import { useQuery } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { RiArrowLeftLine } from 'src/components/remix-icon';

import { DocumentEditorForm } from '../components/document-editor-form';
import { DocumentEditorLoading } from '../components/document-editor-loading';
import {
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

  if (stored.isLoading) return <DocumentEditorLoading />;
  if (stored.error) {
    return (
      <Alert severity="error" action={<Button onClick={() => stored.refetch()}>ลองใหม่</Button>}>
        {stored.error.message}
      </Alert>
    );
  }
  if (sourceSlug && !template) return <Alert severity="info">ไม่พบแม่แบบติดระบบ</Alert>;

  return (
    <DocumentEditorForm
      key={slug ?? (copySlug ? `copy:${copySlug}` : 'new')}
      copyTitle={Boolean(copySlug)}
      adminEditorLayout
      systemTemplateEditor
      templateEditorSlug={slug}
      savedTemplate={template ?? undefined}
      defaultTemplateSlug="memo"
      school={{ id: '', name: '', document_prefix: null }}
      authorName=""
      heading={(action, title, description) => (
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, minWidth: 0 }}>
          <IconButton component={RouterLink} href={basePath} aria-label="กลับไปแม่แบบติดระบบ">
            <RiArrowLeftLine size={22} />
          </IconButton>
          <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
              <Typography component="h1" variant="h3">
                {title || 'สร้างแม่แบบติดระบบ'}
              </Typography>
              {action}
            </Box>
            {description && (
              <Typography color="text.secondary" noWrap title={description}>
                {description}
              </Typography>
            )}
          </Box>
        </Box>
      )}
      onTemplateCreated={(key) => router.replace(`${basePath}/${encodeURIComponent(key)}`)}
      onSaved={() => router.push(basePath)}
      onCancel={() => router.push(basePath)}
    />
  );
}
