import type { Editor } from '@tiptap/react';
import type { DocumentPageHeader, DocumentHorizontalMargins } from 'src/lib/document-paper';

import { createPortal } from 'react-dom';
import { EditorContent } from '@tiptap/react';
import { useRef, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import Typography from '@mui/material/Typography';
import FormControlLabel from '@mui/material/FormControlLabel';

import { sanitizeDocumentRichText } from 'src/lib/document-rich-text';
import { DEFAULT_DOCUMENT_FONT_SIZE } from 'src/lib/document-text-format';
import {
  getDocumentHeaderHtml,
  getDocumentPageNumber,
  getLegacyHeaderPageNumber,
  DOCUMENT_HEADER_BOTTOM_PX,
  DOCUMENT_HEADER_MAX_LINES,
  EMPTY_DOCUMENT_PAGE_HEADER,
  DOCUMENT_HEADER_ALIGNMENTS,
  DOCUMENT_HEADER_LINE_HEIGHT,
  DEFAULT_DOCUMENT_PAGE_NUMBER,
  getDocumentHeaderDisplayText,
  DOCUMENT_HEADER_MIN_HEIGHT_CM,
  DOCUMENT_PAGE_NUMBER_ATTRIBUTE,
  DOCUMENT_HEADER_DEFAULT_TOP_CM,
  resolveDocumentHeaderPageNumbers,
  DOCUMENT_FOOTER_NUMBER_BOTTOM_PX,
} from 'src/lib/document-paper';

import { useDocumentPageLayout } from './use-document-page-layout';
import { DOCUMENT_PAGE_GAP_PX } from '../extension/document-pagination';
import { DocumentPageNumberDialog } from './document-page-number-dialog';
import { DocumentPageNumberField } from '../extension/document-page-number';

const HEADER_ACTIONS_HEIGHT = 34;
const ALIGNMENT_LABELS = { left: 'ชิดซ้าย', center: 'กึ่งกลาง', right: 'ชิดขวา' };

export function DocumentPageHeaders({
  editor,
  header,
  headerEditor,
  margins,
  onHeightsChange,
  editable,
  activePage,
  onActivePage,
  onChange,
  zoom,
}: {
  editor: Editor;
  header: DocumentPageHeader;
  headerEditor?: Editor | null;
  margins: DocumentHorizontalMargins;
  onHeightsChange: (heights: { first: number; repeated: number }) => void;
  editable: boolean;
  activePage: number | null;
  onActivePage: (page: number | null) => void;
  onChange?: (header: DocumentPageHeader) => void;
  zoom: number;
}) {
  const [optionsAnchor, setOptionsAnchor] = useState<HTMLElement | null>(null);
  const [numberDialogOpen, setNumberDialogOpen] = useState(false);
  const [showFormat, setShowFormat] = useState(false);
  const [measuredHeights, setMeasuredHeights] = useState({ first: 0, repeated: 0 });

  function closeOptions() {
    setOptionsAnchor(null);
    setShowFormat(false);
  }

  const firstMirror = useRef<HTMLDivElement>(null);
  const repeatedMirror = useRef<HTMLDivElement>(null);
  const layout = useDocumentPageLayout(editor, zoom);

  useEffect(() => {
    if (activePage === null || !layout) return undefined;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Element && editor.view.dom.contains(event.target)) {
        onActivePage(null);
      }
    };
    layout.container.addEventListener('pointerdown', dismiss);
    return () => layout.container.removeEventListener('pointerdown', dismiss);
  }, [activePage, editor, layout, onActivePage]);

  const topPadding = ((header.topMarginCm ?? DOCUMENT_HEADER_DEFAULT_TOP_CM) * 96) / 2.54;
  const minimumHeight = (DOCUMENT_HEADER_MIN_HEIGHT_CM * 96) / 2.54;
  const container = layout?.container;
  const scale = layout?.scale ?? 1;
  const firstText = getDocumentHeaderDisplayText(header, 1);
  const repeatedText = getDocumentHeaderDisplayText(header, 2);
  const firstHtml = sanitizeDocumentRichText(getDocumentHeaderHtml(header, 1) ?? '', true);
  const repeatedHtml = sanitizeDocumentRichText(getDocumentHeaderHtml(header, 2) ?? '', true);

  useEffect(() => {
    const first = firstMirror.current;
    const repeated = repeatedMirror.current;
    if (!container || !first || !repeated) return undefined;

    const measure = () => {
      if (editor.isDestroyed) return;
      const height = (mirror: HTMLElement, hasContent: boolean) =>
        hasContent
          ? Math.max(minimumHeight, Math.ceil(mirror.getBoundingClientRect().height / scale))
          : 0;
      const next = {
        first: height(first, Boolean(firstText.trim() || firstHtml)),
        repeated: height(repeated, Boolean(repeatedText.trim() || repeatedHtml)),
      };
      setMeasuredHeights((previous) =>
        previous.first === next.first && previous.repeated === next.repeated ? previous : next
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(first, { box: 'border-box' });
    observer.observe(repeated, { box: 'border-box' });
    const frame = requestAnimationFrame(measure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [
    container,
    editor,
    firstText,
    firstHtml,
    minimumHeight,
    repeatedText,
    repeatedHtml,
    scale,
    topPadding,
  ]);

  useEffect(() => {
    if (activePage === null) onHeightsChange(measuredHeights);
  }, [activePage, measuredHeights, onHeightsChange]);

  if (!layout) return null;

  const maxTextHeight =
    DEFAULT_DOCUMENT_FONT_SIZE * DOCUMENT_HEADER_LINE_HEIGHT * DOCUMENT_HEADER_MAX_LINES;
  const contentStyle = {
    boxSizing: 'border-box',
    width: '100%',
    pl: `calc(${margins.left}cm * ${layout.scale})`,
    pr: `calc(${margins.right}cm * ${layout.scale})`,
    pt: `${topPadding * layout.scale}px`,
    pb: `${DOCUMENT_HEADER_BOTTOM_PX * layout.scale}px`,
    border: 0,
    bgcolor: 'transparent',
    color: 'text.primary',
    fontFamily: 'Sarabun, sans-serif',
    fontSize: DEFAULT_DOCUMENT_FONT_SIZE * layout.scale,
    lineHeight: DOCUMENT_HEADER_LINE_HEIGHT,
    textAlign: header.alignment ?? 'left',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    maxHeight: `${(topPadding + DOCUMENT_HEADER_BOTTOM_PX + maxTextHeight) * scale}px`,
  };
  const mirrorStyle = {
    ...contentStyle,
    position: 'absolute',
    top: 0,
    left: 0,
    visibility: 'hidden',
    pointerEvents: 'none',
    width: layout.width,
    overflow: 'hidden',
  };

  const richStyle = {
    zoom: scale,
    fontFamily: 'Sarabun, sans-serif',
    fontSize: DEFAULT_DOCUMENT_FONT_SIZE,
    lineHeight: DOCUMENT_HEADER_LINE_HEIGHT,
    whiteSpace: 'normal',
    '& .tiptap': { outline: 0, minHeight: '1em', whiteSpace: 'pre-wrap' },
    '& .tiptap .is-editor-empty:first-child::before': {
      content: 'attr(data-placeholder)',
      color: 'text.disabled',
      float: 'left',
      height: 0,
      pointerEvents: 'none',
    },
    '& p': { m: 0 },
  };

  function renderHeader(page: number, html: string, text: string) {
    const number = getLegacyHeaderPageNumber(header, page);
    if (!html) return text;
    return (
      <>
        <Box data-document-header-rich sx={richStyle}>
          <Box
            className="tiptap"
            dangerouslySetInnerHTML={{
              __html: resolveDocumentHeaderPageNumbers(html, header, page),
            }}
          />
        </Box>
        {number !== null && <Box>{number}</Box>}
      </>
    );
  }

  return createPortal(
    <>
      <Box ref={firstMirror} aria-hidden sx={mirrorStyle}>
        {renderHeader(1, firstHtml, firstText)}
        {!firstHtml && '\u200b'}
      </Box>
      <Box ref={repeatedMirror} aria-hidden sx={mirrorStyle}>
        {renderHeader(2, repeatedHtml, repeatedText)}
        {!repeatedHtml && '\u200b'}
      </Box>
      {Array.from({ length: layout.pages }, (_, index) => {
        const page = index + 1;
        const active = editable && activePage === page;
        const number = getLegacyHeaderPageNumber(header, page);
        const reservedHeight = page === 1 ? layout.topPadding : layout.repeatedTopPadding;
        return (
          <Box
            key={page}
            data-document-page-header={page}
            sx={{
              position: 'absolute',
              left: layout.left,
              top: layout.top + index * (layout.pageHeight + DOCUMENT_PAGE_GAP_PX) * layout.scale,
              width: layout.width,
              height: active ? 'auto' : reservedHeight * scale,
              zIndex: active ? 3 : 1,
              pointerEvents: editable ? 'auto' : 'none',
            }}
          >
            {active ? (
              <>
                <Box
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') onActivePage(null);
                  }}
                  sx={{
                    ...contentStyle,
                    minHeight: Math.max(reservedHeight, minimumHeight) * scale,
                    maxHeight: 'none',
                    bgcolor: 'background.paper',
                  }}
                >
                  <Box
                    sx={{
                      maxHeight: maxTextHeight * scale,
                      overflowY: 'auto',
                      scrollbarWidth: 'none',
                      '&::-webkit-scrollbar': { display: 'none' },
                    }}
                  >
                    <Box
                      data-document-header-rich
                      sx={{
                        ...richStyle,
                        [`& span[${DOCUMENT_PAGE_NUMBER_ATTRIBUTE}]::before`]: {
                          content: JSON.stringify(
                            getDocumentPageNumber(header, page, 'header') ?? ''
                          ),
                        },
                      }}
                    >
                      {headerEditor && <EditorContent editor={headerEditor} />}
                    </Box>
                  </Box>
                  {number !== null && <Box>{number}</Box>}
                </Box>
                <Box
                  sx={{
                    display: 'flex',
                    height: HEADER_ACTIONS_HEIGHT,
                    overflowX: 'auto',
                    whiteSpace: 'nowrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 0.5,
                    px: 1.5,
                    bgcolor: 'background.neutral',
                    borderBlock: 1,
                    borderColor: 'divider',
                  }}
                >
                  <Typography variant="caption" sx={{ fontWeight: 'fontWeightBold' }}>
                    ส่วนหัว · หน้า {page}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                    <FormControlLabel
                      sx={{ m: 0, '& .MuiFormControlLabel-label': { typography: 'caption' } }}
                      control={
                        <Checkbox
                          size="small"
                          checked={header.differentFirstPage}
                          onChange={(_event, checked) =>
                            onChange?.({
                              ...header,
                              differentFirstPage: checked,
                              firstPageHtml:
                                checked && !header.firstPageText && !header.firstPageHtml
                                  ? header.html
                                  : header.firstPageHtml,
                              firstPageText: checked
                                ? header.firstPageText || header.text
                                : header.firstPageText,
                            })
                          }
                        />
                      }
                      label="หน้าแรกมีความแตกต่าง"
                    />
                    <Button
                      type="button"
                      size="small"
                      aria-haspopup="menu"
                      aria-expanded={Boolean(optionsAnchor)}
                      onClick={(event) => setOptionsAnchor(event.currentTarget)}
                      endIcon={
                        <Box
                          component="span"
                          aria-hidden
                          sx={{
                            width: 0,
                            height: 0,
                            borderInline: '4px solid transparent',
                            borderTop: '4px solid currentColor',
                            rotate: optionsAnchor ? '180deg' : undefined,
                          }}
                        />
                      }
                    >
                      ตัวเลือก
                    </Button>
                    <Menu
                      anchorEl={optionsAnchor}
                      open={Boolean(optionsAnchor)}
                      onClose={closeOptions}
                      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                      transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                    >
                      {showFormat
                        ? DOCUMENT_HEADER_ALIGNMENTS.map((alignment) => (
                            <MenuItem
                              key={alignment}
                              autoFocus={(header.alignment ?? 'left') === alignment}
                              selected={(header.alignment ?? 'left') === alignment}
                              onClick={() => {
                                onChange?.({ ...header, alignment });
                                closeOptions();
                              }}
                            >
                              {ALIGNMENT_LABELS[alignment]}
                            </MenuItem>
                          ))
                        : [
                            <MenuItem key="format" onClick={() => setShowFormat(true)}>
                              รูปแบบส่วนหัว
                            </MenuItem>,
                            <MenuItem
                              key="page-number"
                              onClick={() => {
                                closeOptions();
                                setNumberDialogOpen(true);
                              }}
                            >
                              หมายเลขหน้า
                            </MenuItem>,
                            <MenuItem
                              key="remove"
                              onClick={() => {
                                onChange?.(
                                  header.pageNumber?.position === 'footer'
                                    ? {
                                        ...EMPTY_DOCUMENT_PAGE_HEADER,
                                        pageNumber: header.pageNumber,
                                        showPageNumber: header.showPageNumber,
                                      }
                                    : EMPTY_DOCUMENT_PAGE_HEADER
                                );
                                closeOptions();
                                onActivePage(null);
                              }}
                            >
                              นำส่วนหัวออก
                            </MenuItem>,
                          ]}
                    </Menu>
                    <Button type="button" size="small" onClick={() => onActivePage(null)}>
                      เสร็จสิ้น
                    </Button>
                  </Box>
                </Box>
              </>
            ) : (
              <Box
                component="button"
                type="button"
                tabIndex={editable ? 0 : -1}
                aria-label={`แก้ไขส่วนหัวหน้า ${page}`}
                onDoubleClick={() => editable && onActivePage(page)}
                onClick={(event) => {
                  if (editable && event.detail === 0) onActivePage(page);
                }}
                sx={{
                  ...contentStyle,
                  display: 'block',
                  alignContent: 'start',
                  height: '100%',
                  overflow: 'hidden',
                  cursor: editable ? 'text' : 'default',
                }}
              >
                <Box
                  component="span"
                  sx={{
                    display: 'block',
                  }}
                >
                  {renderHeader(
                    page,
                    page === 1 ? firstHtml : repeatedHtml,
                    getDocumentHeaderDisplayText(header, page)
                  )}
                </Box>
              </Box>
            )}
          </Box>
        );
      })}
      {getDocumentPageNumber(header, 2, 'footer') !== null &&
        Array.from({ length: layout.pages }, (_, index) => {
          const number = getDocumentPageNumber(header, index + 1, 'footer');
          if (number === null) return null;
          return (
            <Box
              key={index}
              data-document-footer-number={index + 1}
              sx={{
                ...contentStyle,
                position: 'absolute',
                top:
                  layout.top +
                  ((index + 1) * layout.pageHeight +
                    index * DOCUMENT_PAGE_GAP_PX -
                    DOCUMENT_FOOTER_NUMBER_BOTTOM_PX) *
                    scale,
                transform: 'translateY(-100%)',
                left: layout.left,
                width: layout.width,
                py: 0,
                textAlign: 'right',
                pointerEvents: 'none',
              }}
            >
              {number}
            </Box>
          );
        })}
      {numberDialogOpen && (
        <DocumentPageNumberDialog
          value={header.pageNumber ?? DEFAULT_DOCUMENT_PAGE_NUMBER}
          enabled={Boolean(header.showPageNumber)}
          onClose={() => setNumberDialogOpen(false)}
          onApply={(pageNumber) => {
            const next = {
              ...header,
              showPageNumber: true,
              pageNumber: { ...pageNumber, inline: pageNumber.position === 'header' },
            };
            if (
              pageNumber.position === 'header' &&
              activePage !== null &&
              headerEditor &&
              !headerEditor.isDestroyed
            ) {
              const field = headerEditor.schema.nodes[DocumentPageNumberField.name];
              let alreadyInserted = false;
              headerEditor.state.doc.descendants((node) => {
                if (node.type === field) alreadyInserted = true;
                return !alreadyInserted;
              });
              if (field && !alreadyInserted) {
                const position = headerEditor.state.selection.to;
                headerEditor
                  .chain()
                  .insertContentAt(position, { type: field.name })
                  .setMeta('preventUpdate', true)
                  .run();
              }
              const fieldKey =
                activePage === 1 && header.differentFirstPage ? 'firstPageHtml' : 'html';
              next[fieldKey] = sanitizeDocumentRichText(headerEditor.getHTML(), true);
            }
            onChange?.(next);
            setNumberDialogOpen(false);
          }}
          onRemove={() => {
            onChange?.({ ...header, showPageNumber: false });
            setNumberDialogOpen(false);
          }}
        />
      )}
    </>,
    layout.container
  );
}
