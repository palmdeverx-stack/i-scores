'use client';

import type { EditorOptions, Editor as TiptapEditor } from '@tiptap/core';
import type { DocumentTemplatePageLayout } from '../document-template-schema';

import dynamic from 'next/dynamic';
import { useRef, useState } from 'react';
import { TextSelection } from '@tiptap/pm/state';
import { useSearchParams } from 'next/navigation';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Dialog from '@mui/material/Dialog';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Container from '@mui/material/Container';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import LinearProgress from '@mui/material/LinearProgress';

import { escapeHtml } from 'src/lib/escape-html';
import { DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER } from 'src/lib/document-signature-slot';

import { toast } from 'src/components/snackbar';
import { SplashScreen } from 'src/components/loading-screen';
import { editorClasses } from 'src/components/editor/classes';
import { BackButton } from 'src/components/back-button/back-button';
import { documentBodyTypographySx } from 'src/components/editor/styles';

import {
  isDocumentSignatureLine,
  templateDocumentContent,
  formatMarketplaceSignatureBlocks,
} from '../document-content';

const Editor = dynamic(
  () => import('src/components/editor/editor').then((module) => module.Editor),
  {
    ssr: false,
    loading: () => <SplashScreen role="status" aria-label="กำลังโหลดตัวแก้ไขเอกสาร" />,
  }
);
const Preview = dynamic(() => import('./editable-document-preview'), {
  ssr: false,
  loading: () => <LinearProgress aria-label="กำลังเตรียม PDF" />,
});

const SIGNER_NAME_PLACEHOLDER = '[ชื่อ–นามสกุลผู้ลงนาม]';
const SIGNER_POSITION_PLACEHOLDER = '[ตำแหน่ง]';

const placeholderEditorProps: EditorOptions['editorProps'] = {
  decorations(state) {
    const blocks = findSignatureFields(state.doc).flatMap(({ from, name }) => {
      if (!name.text.includes(SIGNER_NAME_PLACEHOLDER)) return [];
      const paragraph = state.doc.nodeAt(from);
      return paragraph
        ? [
            Decoration.node(from, from + paragraph.nodeSize, {
              'data-marketplace-signature': 'true',
            }),
          ]
        : [];
    });
    return DecorationSet.create(state.doc, blocks);
  },
  handleClick(view, position, event) {
    if (!view.editable || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) {
      return false;
    }

    const { state } = view;
    const clicked = state.doc.resolve(position);
    if (!clicked.parent.isTextblock) return false;

    const text = clicked.parent.textBetween(0, clicked.parent.content.size, '', '\uFFFC');
    for (const match of text.matchAll(/\[[^[\]\uFFFC]+\]/g)) {
      const start = match.index;
      const end = start + match[0].length;
      if (clicked.parentOffset < start || clicked.parentOffset >= end) continue;

      const selection = TextSelection.create(
        state.doc,
        clicked.start() + start,
        clicked.start() + end
      );
      view.dispatch(state.tr.setSelection(selection));
      return true;
    }
    return false;
  },
};

function findSignatureFields(doc: TiptapEditor['state']['doc']) {
  const fields: {
    from: number;
    to: number;
    name: { from: number; text: string };
    position: { from: number; text: string };
  }[] = [];

  doc.descendants((node, offset, parent, index) => {
    if (node.type.name !== 'paragraph') return;
    const lines = [{ from: offset + 1, text: '' }];
    node.forEach((child, childOffset) => {
      if (child.type.name === 'hardBreak') {
        lines.push({ from: offset + childOffset + child.nodeSize + 1, text: '' });
      } else {
        lines[lines.length - 1].text += child.textContent;
      }
    });
    const signatureIndex = lines.findIndex(({ text }) => isDocumentSignatureLine(text));
    if (signatureIndex < 0) return;

    const name = lines[signatureIndex + 1];
    const position = lines[signatureIndex + 2];
    if (name && position) {
      fields.push({ from: offset, to: offset + node.nodeSize, name, position });
      return;
    }

    const legacyName = parent?.maybeChild(index + 1);
    const legacyPosition = parent?.maybeChild(index + 2);
    if (legacyName?.type.name !== 'paragraph' || legacyPosition?.type.name !== 'paragraph') return;
    const nameFrom = offset + node.nodeSize + 1;
    fields.push({
      from: offset,
      to: offset + node.nodeSize + legacyName.nodeSize + legacyPosition.nodeSize,
      name: { from: nameFrom, text: legacyName.textContent },
      position: { from: nameFrom + legacyName.nodeSize, text: legacyPosition.textContent },
    });
  });

  return fields;
}

export function MarketplaceFreeDocumentEditor({
  initial,
  template,
  templateName,
  returnHref,
}: {
  initial: {
    id?: string;
    revision?: number;
    title: string;
    html: string;
    layout: DocumentTemplatePageLayout;
  };
  template: string;
  templateName: string;
  returnHref: string;
}) {
  const id = useRef(initial.id);
  const bodyEditor = useRef<TiptapEditor | null>(null);
  const [signatureFields, setSignatureFields] = useState<ReturnType<typeof findSignatureFields>>(
    []
  );
  const [activeSignature, setActiveSignature] = useState<{
    index: number | null;
    name: string;
    position: string;
  } | null>(null);
  const [revision, setRevision] = useState(initial.revision);
  const [title, setTitle] = useState(initial.title);
  const [html, setHtml] = useState(() => formatMarketplaceSignatureBlocks(initial.html));
  const [layout, setLayout] = useState(initial.layout);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const searchParams = useSearchParams();
  const isPreview = searchParams.get('preview') === 'pdf';

  function openPreview() {
    if (saving || isPreview) return;
    const url = new URL(window.location.href);
    url.searchParams.set('preview', 'pdf');
    window.history.pushState({ marketplaceDocumentPreview: true }, '', url);
  }

  function closePreview() {
    if (window.history.state?.marketplaceDocumentPreview) {
      window.history.back();
      return;
    }

    const url = new URL(window.location.href);
    url.searchParams.delete('preview');
    window.history.replaceState(null, '', url);
  }

  function updateLayout(changes: DocumentTemplatePageLayout) {
    setLayout((current) => ({ ...current, ...changes }));
  }

  function updateSignature(name: string, position: string) {
    const editor = bodyEditor.current;
    if (!editor?.isEditable || editor.isDestroyed || !activeSignature) return;
    if (activeSignature.index === null) {
      const block = formatMarketplaceSignatureBlocks(
        [
          DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER,
          `(${name || SIGNER_NAME_PLACEHOLDER})`,
          position || SIGNER_POSITION_PLACEHOLDER,
        ]
          .map((line) => `<p>${escapeHtml(line)}</p>`)
          .join('')
      );
      if (editor.commands.insertContentAt(editor.state.doc.content.size, block)) {
        setActiveSignature(null);
      }
      return;
    }

    const target = findSignatureFields(editor.state.doc)[activeSignature.index];
    if (!target) return;

    const { tr } = editor.state;
    tr.insertText(
      position || SIGNER_POSITION_PLACEHOLDER,
      target.position.from,
      target.position.from + target.position.text.length
    );
    tr.insertText(
      `(${name || SIGNER_NAME_PLACEHOLDER})`,
      target.name.from,
      target.name.from + target.name.text.length
    );
    editor.view.dispatch(tr);
    setActiveSignature(null);
  }

  async function save() {
    if (saving || !title.trim()) return;
    id.current ??= crypto.randomUUID();
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/account/free-documents', {
        method: revision ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id.current, title, bodyHtml: html, revision, template, layout }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? 'บันทึกเอกสารไม่สำเร็จ');
      setRevision(result.document.revision);
      toast.success('บันทึกเอกสารแล้ว', {
        id: `free-document-saved-${result.document.id}`,
        duration: 6000,
        closeButton: false,
        style: { gap: 8 },
        action: {
          label: (
            <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
              ดูเอกสารของฉัน
            </Box>
          ),
          onClick: () => window.location.assign(returnHref),
        },
      });
      window.history.replaceState(
        null,
        '',
        `/account/free-documents?id=${encodeURIComponent(result.document.id)}`
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'บันทึกเอกสารไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Container
      component="main"
      maxWidth={false}
      sx={{
        px: { xs: 1.5, sm: 3 },
        pt: { xs: 1.5, sm: 2 },
        pb: { xs: isPreview ? 1.5 : 'calc(80px + env(safe-area-inset-bottom, 0px))', sm: 2 },
        minWidth: 0,
      }}
    >
      {isPreview && (
        <Stack spacing={2}>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <BackButton onClick={closePreview} label="กลับไปแก้ไขเอกสาร" />
            <Typography
              component="h1"
              variant="h4"
              sx={{ typography: { xs: 'h6', sm: 'h4' }, overflowWrap: 'anywhere' }}
            >
              พรีวิว PDF
            </Typography>
          </Stack>
          <Preview
            hidePageLabels
            openInNewTab
            title={title.trim() || templateName}
            content={{
              ...templateDocumentContent(undefined),
              bodyHtml: html,
              ...layout,
            }}
          />
        </Stack>
      )}
      <Stack spacing={2} sx={{ display: isPreview ? 'none' : undefined }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          alignItems={{ sm: 'center' }}
          justifyContent="space-between"
          sx={(theme) => ({
            [theme.breakpoints.down('sm')]: {
              position: 'sticky',
              top: 0,
              zIndex: theme.zIndex.appBar,
              bgcolor: 'background.paper',
              mx: -1.5,
              px: 1.5,
              pt: 'calc(8px + env(safe-area-inset-top, 0px))',
              pb: 1,
              borderBottom: 1,
              borderColor: 'divider',
            },
          })}
        >
          <Stack direction="row" spacing={1.5} alignItems="center">
            <BackButton href={returnHref} label="กลับไปที่เอกสารของฉันใน Marketplace" />
            <Box sx={{ minWidth: 0 }}>
              <Typography
                component="h1"
                variant="h4"
                sx={{ typography: { xs: 'h6', sm: 'h4' }, overflowWrap: 'anywhere' }}
              >
                {templateName}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                เอกสารส่วนตัว
              </Typography>
            </Box>
          </Stack>
          <Stack
            role="group"
            aria-label="การดำเนินการเอกสาร"
            direction="row"
            spacing={1}
            sx={(theme) => ({
              [theme.breakpoints.down('sm')]: {
                position: 'fixed',
                inset: 'auto 0 0',
                zIndex: theme.zIndex.appBar,
                px: 1.5,
                pt: 1,
                pb: 'calc(8px + env(safe-area-inset-bottom, 0px))',
                bgcolor: 'background.paper',
                borderTop: 1,
                borderColor: 'divider',
                '& > .MuiButton-root': { flex: 1, minHeight: 44 },
              },
            })}
          >
            <Button variant="outlined" disabled={saving} onClick={openPreview}>
              พรีวิว PDF
            </Button>
            <Button
              variant="contained"
              loading={saving}
              disabled={!title.trim()}
              onClick={() => void save()}
            >
              บันทึกเอกสาร
            </Button>
          </Stack>
        </Stack>
        {error && <Alert severity="error">{error}</Alert>}
        <Card
          variant="outlined"
          inert={saving}
          aria-busy={saving}
          sx={{ minWidth: 0, overflow: 'clip' }}
          onClick={(event) => {
            const editor = bodyEditor.current;
            if (saving || !editor?.isEditable || editor.isDestroyed) return;
            if (!(event.target instanceof Element) || !editor.view.dom.contains(event.target))
              return;

            const hit = editor.view.posAtCoords({ left: event.clientX, top: event.clientY });
            if (!hit) return;
            const fields = findSignatureFields(editor.state.doc);
            const index = fields.findIndex(({ from, to }) => hit.pos > from && hit.pos < to);
            if (index >= 0) {
              const { name, position } = fields[index];
              setActiveSignature({ index, name: name.text, position: position.text });
            }
          }}
        >
          <Editor
            documentFormat
            fitDocumentWidth
            sx={[
              documentBodyTypographySx,
              (theme) => ({
                '& [data-marketplace-signature]': {
                  position: 'relative',
                  '&::before': {
                    content: '"ตำแหน่งลงนาม"',
                    position: 'absolute',
                    insetInline: 0,
                    top: 0,
                    textAlign: 'center',
                    color: 'text.secondary',
                    fontSize: 11,
                    pointerEvents: 'none',
                  },
                },
                [theme.breakpoints.down('sm')]: {
                  '--document-viewport-inline-padding': '8px',
                  '& [data-document-vertical-ruler], & [data-document-horizontal-guide]': {
                    display: 'none',
                  },
                  [`& .${editorClasses.toolbar.root}`]: {
                    flexDirection: 'column',
                    flexWrap: 'nowrap',
                    alignItems: 'flex-start',
                    overflowX: 'auto',
                    '& > [data-toolbar-break]': { display: 'none' },
                    '& > [data-toolbar-row]': {
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'center',
                      width: 'max-content',
                      gap: 0.75,
                      '& > hr': { display: 'none' },
                      '& > .MuiStack-root': { flexWrap: 'nowrap' },
                    },
                  },
                },
              }),
            ]}
            editorProps={placeholderEditorProps}
            documentSidebar={
              <Stack spacing={2}>
                <Typography component="h2" variant="subtitle1">
                  รายละเอียดเอกสาร
                </Typography>
                <TextField
                  required
                  fullWidth
                  label="ชื่อเอกสาร"
                  value={title}
                  disabled={saving}
                  onChange={(event) => setTitle(event.target.value)}
                  slotProps={{ htmlInput: { maxLength: 200 } }}
                />
                <Card variant="outlined" sx={{ p: 2 }}>
                  <Stack spacing={1.5}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between">
                      <Typography component="h3" variant="subtitle1">
                        การลงนาม
                      </Typography>
                      <Button
                        size="small"
                        disabled={saving}
                        onClick={() => setActiveSignature({ index: null, name: '', position: '' })}
                      >
                        + เพิ่ม
                      </Button>
                    </Stack>
                    {signatureFields.map(({ name, position }, index) => {
                      const signer = name.text.replace(/^\((.*)\)$/, '$1');
                      return (
                        <ButtonBase
                          key={index}
                          disabled={saving}
                          onClick={() =>
                            setActiveSignature({ index, name: name.text, position: position.text })
                          }
                          sx={{
                            display: 'block',
                            width: 1,
                            px: 1.25,
                            py: 1,
                            textAlign: 'start',
                            border: 1,
                            borderColor: 'divider',
                            borderRadius: 1,
                            overflowWrap: 'anywhere',
                          }}
                        >
                          <Typography variant="subtitle2">
                            {signer === SIGNER_NAME_PLACEHOLDER || !signer
                              ? 'ตำแหน่งลงนาม'
                              : signer}
                          </Typography>
                          {position.text && position.text !== SIGNER_POSITION_PLACEHOLDER && (
                            <Typography variant="caption" color="text.secondary">
                              {position.text}
                            </Typography>
                          )}
                        </ButtonBase>
                      );
                    })}
                  </Stack>
                </Card>
              </Stack>
            }
            documentPage={{
              landscape: layout.pageOrientation === 'landscape',
              size: layout.pageSize,
              color: layout.pageColor,
              margin: layout.pageMargin ?? 'template',
              verticalMargins: layout.pageVerticalMargins ?? undefined,
              horizontalMargins: layout.pageHorizontalMargins ?? undefined,
              header: layout.pageHeader,
              footer: layout.pageFooter,
              onPreview: openPreview,
              onHeaderChange: (pageHeader) => updateLayout({ pageHeader }),
              onFooterChange: (pageFooter) => updateLayout({ pageFooter }),
              onVerticalMarginsChange: (pageVerticalMargins) =>
                updateLayout({ pageVerticalMargins }),
              onHorizontalMarginsChange: (pageHorizontalMargins) =>
                updateLayout({ pageHorizontalMargins }),
              onPageSetup: (page) =>
                updateLayout({
                  pageOrientation: page.orientation,
                  pageSize: page.size,
                  pageColor: page.color,
                  pageMargin: page.margin,
                  pageVerticalMargins: page.verticalMargins ?? null,
                  pageHorizontalMargins: page.horizontalMargins ?? null,
                }),
            }}
            value={html}
            changeDelay={0}
            onCreate={({ editor }) => {
              bodyEditor.current = editor;
              setSignatureFields(findSignatureFields(editor.state.doc));
            }}
            onChange={(value) => {
              setHtml(value);
              if (bodyEditor.current)
                setSignatureFields(findSignatureFields(bodyEditor.current.state.doc));
            }}
          />
        </Card>
      </Stack>
      {activeSignature && (
        <Dialog
          open
          fullWidth
          maxWidth="xs"
          aria-labelledby="marketplace-signer-dialog-title"
          onClose={() => setActiveSignature(null)}
        >
          <Box
            component="form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              updateSignature(
                String(data.get('signerName') ?? '').trim(),
                String(data.get('signerPosition') ?? '').trim()
              );
            }}
          >
            <DialogTitle id="marketplace-signer-dialog-title">
              {activeSignature.index === null ? 'เพิ่มผู้ลงนาม' : 'แก้ไขผู้ลงนาม'}
            </DialogTitle>
            <DialogContent>
              <Stack spacing={2} sx={{ pt: 1 }}>
                <TextField
                  autoFocus
                  fullWidth
                  name="signerName"
                  label="ชื่อผู้ลงนาม"
                  defaultValue={activeSignature.name
                    .replace(/^\((.*)\)$/, '$1')
                    .replace(/^\[ชื่อ[–-]นามสกุลผู้ลงนาม\]$/, '')}
                  slotProps={{ htmlInput: { maxLength: 200 } }}
                />
                <TextField
                  fullWidth
                  name="signerPosition"
                  label="ตำแหน่ง"
                  defaultValue={
                    activeSignature.position === SIGNER_POSITION_PLACEHOLDER
                      ? ''
                      : activeSignature.position
                  }
                  slotProps={{ htmlInput: { maxLength: 200 } }}
                />
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setActiveSignature(null)}>ยกเลิก</Button>
              <Button type="submit" variant="contained">
                บันทึก
              </Button>
            </DialogActions>
          </Box>
        </Dialog>
      )}
    </Container>
  );
}
