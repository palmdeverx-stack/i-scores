'use client';

import type { EditorProps } from './types';

import { debounce } from 'es-toolkit';
import { common, createLowlight } from 'lowlight';
import { TableKit } from '@tiptap/extension-table';
import { mergeClasses } from 'minimal-shared/utils';
import ImageExtension from '@tiptap/extension-image';
import StarterKitExtension from '@tiptap/starter-kit';
import TextAlignExtension from '@tiptap/extension-text-align';
import { Placeholder as PlaceholderExtension } from '@tiptap/extensions';
import { useRef, useMemo, useState, useEffect, useCallback } from 'react';
import CodeBlockLowlightExtension from '@tiptap/extension-code-block-lowlight';
import { useEditor, EditorContent, useEditorState, ReactNodeViewRenderer } from '@tiptap/react';

import Box from '@mui/material/Box';
import Portal from '@mui/material/Portal';
import Backdrop from '@mui/material/Backdrop';
import FormHelperText from '@mui/material/FormHelperText';

import { documentEditorText, sanitizeDocumentRichText } from 'src/lib/document-rich-text';
import {
  DOCUMENT_MARGINS_CM,
  A4_PORTRAIT_WIDTH_CM,
  A4_PORTRAIT_HEIGHT_CM,
  getDocumentHeaderHtml,
  getDocumentHeaderText,
  getDocumentPageNumber,
  EMPTY_DOCUMENT_PAGE_HEADER,
  DOCUMENT_HEADER_TEXT_LIMIT,
  DOCUMENT_PAGE_DEFAULT_TOP_CM,
  DOCUMENT_FOOTER_NUMBER_SPACE_PX,
  resolveDocumentHorizontalMargins,
} from 'src/lib/document-paper';

import { EditorRoot } from './styles';
import { editorClasses } from './classes';
import { Toolbar } from './components/toolbar';
import { DocumentRuler } from './components/document-ruler';
import { BubbleToolbar } from './components/bubble-toolbar';
import { DocumentMenuBar } from './components/document-menu-bar';
import { CodeHighlightBlock } from './components/code-highlight-block';
import { DocumentPageHeaders } from './components/document-page-headers';
import { DocumentPageNumberField } from './extension/document-page-number';
import { DocumentVerticalRuler } from './components/document-vertical-ruler';
import { DocumentFormatToolbar } from './components/document-format-toolbar';
import { DocumentTab, DocumentKeyboard } from './extension/document-keyboard';
import { ClearFormat as ClearFormatExtension } from './extension/clear-format';
import { DocumentTableView, DocumentTableEdges } from './extension/document-table';
import { DocumentTableContextMenu } from './components/document-table-context-menu';
import { TextTransform as TextTransformExtension } from './extension/text-transform';
import { DocumentTextFormat, DocumentParagraphFormat } from './extension/document-format';
import { DocumentPagination, DOCUMENT_PAGE_GAP_PX } from './extension/document-pagination';

// ----------------------------------------------------------------------

export function Editor({
  sx,
  error,
  onChange,
  changeDelay = 200,
  slotProps,
  helperText,
  resetValue,
  className,
  editable = true,
  fullItem = false,
  allowMedia = true,
  documentFormat = false,
  documentPage,
  immediatelyRender = false,
  ref: contentRef,
  value: initialContent = '',
  placeholder = 'Write something awesome...',
  ...other
}: EditorProps) {
  const [fullscreen, setFullscreen] = useState(false);
  const [documentZoom, setDocumentZoom] = useState(100);
  const [rulerUnit, setRulerUnit] = useState<'cm' | 'in'>('cm');
  const [guidePosition, setGuidePosition] = useState<number | null>(null);
  const [activeHeaderPage, setActiveHeaderPage] = useState<number | null>(null);
  const [headerHeights, setHeaderHeights] = useState({ first: 0, repeated: 0 });
  const updateHeaderHeights = useCallback((next: typeof headerHeights) => {
    setHeaderHeights((previous) =>
      previous.first === next.first && previous.repeated === next.repeated ? previous : next
    );
  }, []);
  const rulerRef = useRef<HTMLDivElement>(null);
  const landscape = documentPage?.landscape;
  const paperWidthCm = landscape ? A4_PORTRAIT_HEIGHT_CM : A4_PORTRAIT_WIDTH_CM;
  const paperHeightCm = landscape ? A4_PORTRAIT_WIDTH_CM : A4_PORTRAIT_HEIGHT_CM;
  const margin = documentPage?.margin ?? 'template';
  const marginCm = margin === 'template' ? undefined : DOCUMENT_MARGINS_CM[margin];
  const header = documentPage?.header ?? EMPTY_DOCUMENT_PAGE_HEADER;
  const editingHeader = activeHeaderPage !== null;
  const headerMargins = resolveDocumentHorizontalMargins('template', header.horizontalMargins);
  const onHeaderChange = documentPage?.onHeaderChange;
  const verticalMargins = documentPage?.verticalMargins ?? {
    top: marginCm ?? DOCUMENT_PAGE_DEFAULT_TOP_CM,
    bottom: marginCm ?? (24 * 2.54) / 96,
  };
  const paperTop = `${(verticalMargins.top * 96) / 2.54}px`;
  const topPadding = `max(${paperTop}, ${headerHeights.first}px)`;
  const horizontalMargins = resolveDocumentHorizontalMargins(
    margin,
    documentPage?.horizontalMargins
  );
  const [rerenderKey, setRerenderKey] = useState(0);

  const lowlight = useMemo(() => createLowlight(common), []);

  const debouncedOnChange = useMemo(
    () =>
      debounce((html: string) => {
        onChange?.(html);
      }, changeDelay),
    [changeDelay, onChange]
  );

  const extensions = [
    StarterKitExtension.configure({
      codeBlock: false,
      code: { HTMLAttributes: { class: editorClasses.content.codeInline } },
      heading: { HTMLAttributes: { class: editorClasses.content.heading } },
      horizontalRule: { HTMLAttributes: { class: editorClasses.content.hr } },
      listItem: { HTMLAttributes: { class: editorClasses.content.listItem } },
      blockquote: { HTMLAttributes: { class: editorClasses.content.blockquote } },
      bulletList: { HTMLAttributes: { class: editorClasses.content.bulletList } },
      orderedList: { HTMLAttributes: { class: editorClasses.content.orderedList } },
      link: allowMedia && {
        openOnClick: false,
        HTMLAttributes: { class: editorClasses.content.link },
      },
    }),
    TextAlignExtension.configure({ types: ['heading', 'paragraph'] }),
    ...(allowMedia
      ? [ImageExtension.configure({ HTMLAttributes: { class: editorClasses.content.image } })]
      : []),
    PlaceholderExtension.configure({
      placeholder,
      emptyEditorClass: editorClasses.content.placeholder,
    }),
    CodeBlockLowlightExtension.extend({
      addNodeView: () => ReactNodeViewRenderer(CodeHighlightBlock),
    }).configure({ lowlight }),
    ...(documentFormat
      ? [
          DocumentTextFormat,
          DocumentKeyboard,
          DocumentTab,
          DocumentParagraphFormat,
          DocumentPagination,
          DocumentTableEdges,
          TableKit.configure({
            table: { resizable: true, lastColumnResizable: false, View: DocumentTableView },
          }),
        ]
      : []),
    // Custom extensions
    TextTransformExtension,
    ClearFormatExtension,
  ];

  const editor = useEditor({
    editable,
    immediatelyRender,
    content: initialContent,
    shouldRerenderOnTransaction: !!rerenderKey,
    onUpdate: (ctx) => {
      const html = ctx.editor.getHTML();
      if (changeDelay > 0) debouncedOnChange(html);
      else onChange?.(html);
    },
    extensions,
    ...other,
  });
  const headerSession =
    activeHeaderPage === null
      ? null
      : activeHeaderPage === 1 && header.differentFirstPage
        ? 'first'
        : 'shared';
  const activeHeaderHtml =
    activeHeaderPage === null ? '' : getDocumentHeaderHtml(header, activeHeaderPage);
  const activeHeaderText =
    activeHeaderPage === null ? '' : getDocumentHeaderText(header, activeHeaderPage);
  const headerEditor = useEditor(
    {
      editable,
      immediatelyRender: false,
      content: activeHeaderHtml
        ? sanitizeDocumentRichText(activeHeaderHtml, true)
        : documentEditorText(activeHeaderText),
      extensions:
        activeHeaderPage === null
          ? [StarterKitExtension]
          : [
              ...extensions.filter(
                (extension) =>
                  extension.name !== DocumentPagination.name &&
                  extension.name !== PlaceholderExtension.name
              ),
              DocumentPageNumberField,
              PlaceholderExtension.configure({ placeholder: 'พิมพ์ส่วนหัวเอกสาร' }),
            ],
      editorProps: { attributes: { 'aria-label': 'ข้อความส่วนหัว' } },
      onUpdate: ({ editor: current }) => {
        if (activeHeaderPage === null) return;
        const separate = activeHeaderPage === 1 && header.differentFirstPage;
        onHeaderChange?.({
          ...header,
          [separate ? 'firstPageHtml' : 'html']: current.isEmpty
            ? undefined
            : sanitizeDocumentRichText(current.getHTML(), true),
          [separate ? 'firstPageText' : 'text']: current
            .getText()
            .slice(0, DOCUMENT_HEADER_TEXT_LIMIT),
        });
      },
    },
    [documentFormat, headerSession]
  );
  useEffect(() => {
    if (!headerEditor || headerSession === null) return undefined;
    const frame = requestAnimationFrame(() => {
      if (!headerEditor.isDestroyed) headerEditor.commands.focus('end', { scrollIntoView: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [headerEditor, headerSession]);
  const toolbarEditor =
    editingHeader && headerEditor && !headerEditor.isDestroyed && headerEditor.schema.nodes.table
      ? headerEditor
      : editor;
  const listSpacing = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (!documentFormat || !current?.isActive('orderedList')) return null;
      const attrs = current.getAttributes('orderedList');
      return {
        indent: Number(attrs.listIndent ?? 0),
        gap: Number(attrs.listGap ?? 0),
        position: current.state.selection.$from.pos,
      };
    },
  });

  const handleToggleFullscreen = useCallback(() => {
    editor?.unmount();
    setFullscreen((prev) => !prev);
    setRerenderKey((prev) => prev + 1);
  }, [editor]);

  const handleExitFullscreen = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        editor?.unmount();
        setFullscreen(false);
        setRerenderKey((prev) => prev + 1);
      }
    },
    [editor]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!editor?.isDestroyed && editor?.isEmpty && initialContent !== '<p></p>') {
        editor?.commands.setContent(initialContent);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [initialContent, editor]);

  useEffect(() => {
    if (resetValue && !initialContent) {
      editor?.commands.clearContent();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialContent]);

  useEffect(() => {
    if (!fullscreen) return undefined;

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleExitFullscreen);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleExitFullscreen);
    };
  }, [fullscreen, handleExitFullscreen]);

  const previewDocument =
    documentPage && editable
      ? () => {
          if (fullscreen) handleToggleFullscreen();
          documentPage.onPreview();
        }
      : undefined;

  return (
    <Portal disablePortal={!fullscreen}>
      {fullscreen && <Backdrop open sx={[(theme) => ({ zIndex: theme.zIndex.modal - 1 })]} />}

      <Box
        {...slotProps?.wrapper}
        sx={[
          { display: 'flex', flexDirection: 'column' },
          ...(Array.isArray(slotProps?.wrapper?.sx)
            ? slotProps.wrapper.sx
            : [slotProps?.wrapper?.sx]),
        ]}
      >
        <EditorRoot
          className={mergeClasses([editorClasses.root, className], {
            [editorClasses.state.error]: !!error,
            [editorClasses.state.disabled]: !editable,
            [editorClasses.state.fullscreen]: fullscreen,
          })}
          sx={[
            ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            documentFormat && {
              [`& .${editorClasses.content.root}`]: {
                px: '36px',
                py: { xs: 2, sm: 4 },
                minWidth: 0,
                overflowX: 'auto',
                position: 'relative',
                bgcolor: 'background.neutral',
              },
              '& [data-document-header-rich] .tiptap': {
                '& p': { font: 'inherit', margin: 0 },
              },
              [`& .${editorClasses.content.root} > .tiptap.ProseMirror, & [data-document-header-rich]`]:
                {
                  '& table': {
                    width: '100%',
                    tableLayout: 'fixed',
                    borderCollapse: 'collapse',
                    marginBottom: 2,
                    '& td, & th': {
                      position: 'relative',
                      borderWidth: 'var(--document-cell-border-width, 1px)',
                      borderStyle: 'var(--document-cell-border-style, solid)',
                      borderColor: (theme) =>
                        `var(--document-cell-border-color, ${theme.vars.palette.divider})`,
                      bgcolor: 'var(--document-cell-fill, transparent)',
                      verticalAlign: 'top',
                      px: 0.75,
                      py: 0.5,
                      overflowWrap: 'anywhere',
                      '& > :first-child': { mt: 0 },
                      '& > :nth-last-child(1 of :not(.column-resize-handle))': { mb: 0 },
                    },
                    '& th': {
                      bgcolor: (theme) =>
                        `var(--document-cell-fill, ${theme.vars.palette.background.neutral})`,
                      textAlign: 'start',
                    },
                    '& .selectedCell': { bgcolor: 'action.selected' },
                    '& tr.document-page-spacer': {
                      display: 'table-row',
                      '& td': { border: 0, p: 0 },
                    },
                  },
                  '&.resize-cursor': { cursor: 'col-resize' },
                  '& .document-table-row-resize > .document-table-viewport': {
                    cursor: 'row-resize',
                    '& td, & th': { cursor: 'row-resize' },
                  },
                  '& table:is([data-table-left], [data-table-right])': {
                    '--bounded-table-left':
                      'max(var(--document-table-left, 0px), calc(-1 * var(--document-paper-padding-left)))',
                    '--bounded-table-right':
                      'max(var(--document-table-right, 0px), calc(-1 * var(--document-paper-padding-right)))',
                    ml: 'var(--bounded-table-left)',
                    mr: 'var(--bounded-table-right)',
                    width: 'calc(100% - var(--bounded-table-left) - var(--bounded-table-right))',
                  },
                  '& .column-resize-handle': { display: 'none' },
                  '& .document-table': {
                    position: 'relative',
                    mb: 2,
                    '& > .document-table-viewport': {
                      overflow: 'clip',
                      '& > table': { width: '100% !important', minWidth: '0 !important', mb: 0 },
                    },
                    '& > [data-document-table-edge]': {
                      position: 'absolute',
                      insetBlock: 0,
                      width: '8px',
                      p: 0,
                      border: 0,
                      bgcolor: 'transparent',
                      cursor: 'col-resize',
                      touchAction: 'none',
                    },
                    '& > [data-document-table-edge="left"]': { left: '-4px' },
                    '& > [data-document-table-edge="right"]': { right: '-4px' },
                  },
                },
              [`& .${editorClasses.content.root} > .tiptap.ProseMirror`]: {
                width: `${paperWidthCm}cm`,
                '--document-page-height': `${(paperHeightCm * 96) / 2.54}px`,
                '--document-page-gap': `${DOCUMENT_PAGE_GAP_PX}px`,
                '--document-page-top-margin': paperTop,
                '--document-page-top-padding': topPadding,
                '--document-repeated-header-height': `${headerHeights.repeated}px`,
                minHeight:
                  'calc(var(--document-page-count, 1) * (var(--document-page-height) + var(--document-page-gap)) - var(--document-page-gap))',
                maxWidth: 'none',
                boxSizing: 'border-box',
                flexShrink: 0,
                mx: 'auto',
                zoom: documentZoom / 100,
                backgroundImage: (theme) => {
                  const border = theme.vars.palette.divider;
                  const paper = theme.vars.palette.background.paper;
                  const height = 'var(--document-page-height)';
                  const period = `calc(${height} + var(--document-page-gap))`;
                  const side = `repeating-linear-gradient(to bottom, ${border} 0 ${height}, transparent ${height} ${period})`;
                  const page = `repeating-linear-gradient(to bottom, ${border} 0 1px, ${paper} 1px calc(${height} - 1px), ${border} calc(${height} - 1px) ${height}, transparent ${height} ${period})`;
                  return `${side}, ${side}, ${page}`;
                },
                backgroundSize: '1px 100%, 1px 100%, 100% 100%',
                backgroundPosition: 'left top, right top, left top',
                backgroundRepeat: 'no-repeat',
                paddingBottom:
                  getDocumentPageNumber(header, 2, 'footer') !== null
                    ? `max(${verticalMargins.bottom}cm, ${DOCUMENT_FOOTER_NUMBER_SPACE_PX}px)`
                    : `${verticalMargins.bottom}cm`,
                paddingTop: 'var(--document-page-top-padding)',
                '--document-paper-padding-left': `${horizontalMargins.left}cm`,
                '--document-paper-padding-right': `${horizontalMargins.right}cm`,
                paddingLeft: 'var(--document-paper-padding-left)',
                paddingRight: 'var(--document-paper-padding-right)',
                position: 'relative',
                '& .document-page-spacer': {
                  position: 'relative',
                  display: 'block',
                  margin: '0 !important',
                  padding: 0,
                  pointerEvents: 'none',
                  userSelect: 'none',
                },
                ...(guidePosition !== null && {
                  '&::after': {
                    content: '""',
                    position: 'absolute',
                    insetBlock: 0,
                    left: `${guidePosition}%`,
                    width: '1px',
                    bgcolor: 'info.main',
                    pointerEvents: 'none',
                    zIndex: 1,
                  },
                }),
              },
              [`& .document-pagination-measuring .tiptap.ProseMirror .document-page-spacer`]: {
                display: 'none !important',
              },
            },
          ]}
        >
          {editor && !editor.isDestroyed && (
            <>
              {documentFormat && editable && (
                <DocumentMenuBar
                  editor={toolbarEditor ?? editor}
                  fullscreen={fullscreen}
                  onToggleFullscreen={handleToggleFullscreen}
                  onResetZoom={() => setDocumentZoom(100)}
                  onPreview={previewDocument}
                />
              )}
              <Toolbar
                editor={toolbarEditor ?? editor}
                fullItem={fullItem}
                allowMedia={allowMedia}
                fullscreen={fullscreen}
                onToggleFullscreen={handleToggleFullscreen}
                formatControls={
                  documentFormat &&
                  editable && (
                    <DocumentFormatToolbar
                      editor={toolbarEditor ?? editor}
                      zoom={documentZoom}
                      onZoomChange={setDocumentZoom}
                      documentPage={documentPage}
                      rulerUnit={rulerUnit}
                      onRulerUnitChange={setRulerUnit}
                    />
                  )
                }
              />
              {documentFormat && (
                <DocumentRuler
                  ref={rulerRef}
                  paperWidthCm={paperWidthCm}
                  unit={rulerUnit}
                  zoom={documentZoom}
                  margins={editingHeader ? headerMargins : horizontalMargins}
                  onChange={
                    editable && editingHeader && onHeaderChange
                      ? (margins) => onHeaderChange({ ...header, horizontalMargins: margins })
                      : editable
                        ? documentPage?.onHorizontalMarginsChange
                        : undefined
                  }
                  editor={editor}
                  editingHeader={editingHeader}
                  listSpacing={editingHeader ? null : listSpacing}
                  guidePosition={guidePosition}
                  onGuideChange={setGuidePosition}
                  onListSpacingChange={
                    editable
                      ? (attribute, value) =>
                          editor.commands.updateAttributes('orderedList', { [attribute]: value })
                      : undefined
                  }
                />
              )}
              {documentFormat && editable && (
                <DocumentTableContextMenu
                  key={toolbarEditor === headerEditor ? headerSession : 'body'}
                  editor={toolbarEditor ?? editor}
                />
              )}
              <BubbleToolbar editor={toolbarEditor ?? editor} allowMedia={allowMedia} />
              <EditorContent
                ref={contentRef}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                editor={editor}
                onScroll={(event) => {
                  if (rulerRef.current)
                    rulerRef.current.scrollLeft = event.currentTarget.scrollLeft;
                }}
                className={editorClasses.content.root}
              />
              {documentFormat && (
                <DocumentVerticalRuler
                  editor={editor}
                  zoom={documentZoom}
                  unit={rulerUnit}
                  activeHeaderPage={activeHeaderPage}
                  headerTopMarginCm={header.topMarginCm}
                  onHeaderMarginChange={
                    editable && onHeaderChange
                      ? (topMarginCm) => onHeaderChange({ ...header, topMarginCm })
                      : undefined
                  }
                  pageHeightCm={paperHeightCm}
                  margins={verticalMargins}
                  onMarginsChange={editable ? documentPage?.onVerticalMarginsChange : undefined}
                />
              )}
              {documentFormat && documentPage?.onHeaderChange && (
                <DocumentPageHeaders
                  editor={editor}
                  header={header}
                  headerEditor={headerEditor}
                  margins={headerMargins}
                  onHeightsChange={updateHeaderHeights}
                  editable={editable}
                  activePage={activeHeaderPage}
                  onActivePage={setActiveHeaderPage}
                  onChange={documentPage.onHeaderChange}
                  zoom={documentZoom}
                />
              )}
            </>
          )}
        </EditorRoot>

        {helperText && <FormHelperText error={!!error}>{helperText}</FormHelperText>}
      </Box>
    </Portal>
  );
}
