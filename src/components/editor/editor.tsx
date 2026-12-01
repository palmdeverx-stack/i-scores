'use client';

import type { Editor as TiptapEditor } from '@tiptap/react';
import type { EditorProps } from './types';
import type { DocumentPageHeader } from 'src/lib/document-paper';

import { debounce } from 'es-toolkit';
import { Fragment } from '@tiptap/pm/model';
import { createDocument } from '@tiptap/core';
import { common, createLowlight } from 'lowlight';
import { TableKit } from '@tiptap/extension-table';
import { mergeClasses } from 'minimal-shared/utils';
import ImageExtension from '@tiptap/extension-image';
import StarterKitExtension from '@tiptap/starter-kit';
import TextAlignExtension from '@tiptap/extension-text-align';
import { Placeholder as PlaceholderExtension } from '@tiptap/extensions';
import { Selection, AllSelection, NodeSelection } from '@tiptap/pm/state';
import { useRef, useMemo, useState, useEffect, useCallback } from 'react';
import CodeBlockLowlightExtension from '@tiptap/extension-code-block-lowlight';
import { useEditor, EditorContent, useEditorState, ReactNodeViewRenderer } from '@tiptap/react';

import Box from '@mui/material/Box';
import Portal from '@mui/material/Portal';
import Backdrop from '@mui/material/Backdrop';
import FormHelperText from '@mui/material/FormHelperText';

import { DOCUMENT_HEADING_FONT_SIZES } from 'src/lib/document-text-format';
import { readDocumentSectionOrientation } from 'src/lib/document-page-sections';
import { readDocumentElectronicSignatures } from 'src/lib/document-electronic-signatures';
import { documentEditorText, sanitizeDocumentRichText } from 'src/lib/document-rich-text';
import {
  PROPOSAL_BLOCK_ID,
  DIRECTIVE_LINE_ATTRIBUTE,
  DIRECTIVE_LINE_ALIGNMENT_ATTRIBUTE,
} from 'src/lib/document-directive-block';
import { DOCUMENT_OBEC_LOGO_ALT, DOCUMENT_SCHOOL_LOGO_ALT, DOCUMENT_GARUDA_IMAGE_ALT, DIRECTIVE_SIGNATURE_IMAGE_ALT } from 'src/lib/document-image';
import {
  DOCUMENT_SIGNATURE_LINE_HEIGHT,
  DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE,
  DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE,
  DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE,
} from 'src/lib/document-signature-slot';
import {
  DOCUMENT_PAPER_SIZES,
  getDocumentHeaderHtml,
  getDocumentHeaderText,
  getDocumentPageNumber,
  EMPTY_DOCUMENT_PAGE_HEADER,
  DOCUMENT_HEADER_TEXT_LIMIT,
  DOCUMENT_FOOTER_EDIT_AREA_PX,
  resolveDocumentVerticalMargins,
  DOCUMENT_FOOTER_NUMBER_SPACE_PX,
  resolveDocumentHorizontalMargins,
} from 'src/lib/document-paper';

import { editorClasses } from './classes';
import { Toolbar } from './components/toolbar';
import { EditorRoot, documentBlockFrameSx } from './styles';
import { DocumentRuler } from './components/document-ruler';
import { BubbleToolbar } from './components/bubble-toolbar';
import { DocumentMenuBar } from './components/document-menu-bar';
import { DocumentDateField } from './components/document-date-field';
import { CodeHighlightBlock } from './components/code-highlight-block';
import { DocumentPageHeaders } from './components/document-page-headers';
import { DocumentHeadingField } from './extension/document-heading-field';
import { DocumentPageNumberField } from './extension/document-page-number';
import { DocumentVerticalRuler } from './components/document-vertical-ruler';
import { DocumentFormatToolbar } from './components/document-format-toolbar';
import { DocumentTab, DocumentKeyboard } from './extension/document-keyboard';
import { ClearFormat as ClearFormatExtension } from './extension/clear-format';
import { DocumentSignatureActions } from './components/document-signature-actions';
import { DocumentTableView, DocumentTableEdges } from './extension/document-table';
import { DocumentTableContextMenu } from './components/document-table-context-menu';
import { TextTransform as TextTransformExtension } from './extension/text-transform';
import { DocumentPagination, DOCUMENT_PAGE_GAP_PX } from './extension/document-pagination';
import { DocumentTextFormat, DocumentDirectiveLine, DocumentParagraphFormat } from './extension/document-format';
import {
  DocumentSignatureDrag,
  documentSignatureDisplayKey,
  DOCUMENT_SIGNATURE_HANDLE_CLASS,
  DOCUMENT_SIGNATURE_PREVIEW_CLASS,
  DOCUMENT_SIGNATURE_CONTROLS_CLASS,
  DOCUMENT_MEMO_SIGNATURE_LABEL_CLASS,
  DOCUMENT_SIGNATURE_PREVIEW_ANCHOR_CLASS,
} from './extension/document-signature-drag';

const documentSidebarQuery = '@container (min-width: 1240px)';

const documentHeadingStyles: Record<string, { fontFamily: string; fontSize: number }> =
  Object.fromEntries(
    DOCUMENT_HEADING_FONT_SIZES.map((fontSize, index) => [
      `& h${index + 1}`,
      { fontFamily: 'inherit', fontSize },
    ])
  );

// ----------------------------------------------------------------------

function clearInitialImageSelection(editor: TiptapEditor) {
  if (editor.isDestroyed || editor.isFocused) return;
  const { doc, selection, tr } = editor.state;
  if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'image') return;

  const start = Selection.findFrom(doc.resolve(0), 1, true) ?? new AllSelection(doc);
  editor.view.dispatch(tr.setSelection(start).setMeta('addToHistory', false));
}

export function Editor({
  sx,
  error,
  onChange,
  onCreate,
  changeDelay = 200,
  slotProps,
  helperText,
  resetValue,
  className,
  editable = true,
  fullItem = false,
  allowMedia = true,
  documentFormat = false,
  defaultDocumentFontFamily,
  defaultDocumentFontSize,
  hideDocumentRulers = false,
  fitDocumentWidth = false,
  inlineDocument = false,
  additionalExtensions = [],
  onDocumentDateChange,
  documentSidebar,
  documentSignatures,
  actionableSignatureSlots,
  proposalApprovalSignatureSlot,
  onSignDocumentSlot,
  canEditDirective,
  onEditDirective,
  documentPage,
  immediatelyRender = false,
  ref: contentRef,
  value: initialContent = '',
  placeholder = 'Write something awesome...',
  ...other
}: EditorProps) {
  const [fullscreen, setFullscreen] = useState(false);
  const [manualZoom, setDocumentZoom] = useState<number>();
  const [fitZoom, setFitZoom] = useState(100);
  const documentZoom = manualZoom ?? (fitDocumentWidth ? fitZoom : 100);
  const [rulerUnit, setRulerUnit] = useState<'cm' | 'in'>('cm');
  const [guidePosition, setGuidePosition] = useState<number | null>(null);
  const [activeHeaderPage, setActiveHeaderPage] = useState<number | null>(null);
  const [activeFooterPage, setActiveFooterPage] = useState<number | null>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const updateFooterHeight = useCallback(
    ({ first, repeated }: { first: number; repeated: number }) => {
      setFooterHeight(Math.max(first, repeated));
    },
    []
  );
  const [headerHeights, setHeaderHeights] = useState({ first: 0, repeated: 0 });
  const updateHeaderHeights = useCallback((next: typeof headerHeights) => {
    setHeaderHeights((previous) =>
      previous.first === next.first && previous.repeated === next.repeated ? previous : next
    );
  }, []);
  const directiveControlRef = useRef(canEditDirective);
  const signSlotRef = useRef(onSignDocumentSlot);
  const directiveControlsEnabled = Boolean(canEditDirective);
  useEffect(() => {
    directiveControlRef.current = canEditDirective;
  }, [canEditDirective]);
  useEffect(() => {
    signSlotRef.current = onSignDocumentSlot;
  }, [onSignDocumentSlot]);
  const rulerRef = useRef<HTMLDivElement>(null);
  const landscape = documentPage?.landscape;
  const paper = DOCUMENT_PAPER_SIZES[documentPage?.size ?? 'A4'];
  const paperWidthCm = landscape ? paper.height : paper.width;
  const paperHeightCm = landscape ? paper.width : paper.height;
  const margin = documentPage?.margin ?? 'template';
  const header = documentPage?.header ?? EMPTY_DOCUMENT_PAGE_HEADER;
  const editingFooter = activeFooterPage !== null;
  const editingHeader = activeHeaderPage !== null;
  const editingRegion = editingHeader || editingFooter;
  const activeRegionPage = activeFooterPage ?? activeHeaderPage;
  const footer = {
    ...(documentPage?.footer ?? EMPTY_DOCUMENT_PAGE_HEADER),
    pageNumber: header.pageNumber,
    showPageNumber: header.showPageNumber,
  };
  const activeRegion = editingFooter ? footer : header;
  const verticalMargins = resolveDocumentVerticalMargins(margin, documentPage?.verticalMargins);
  const footerBottomMarginCm = footer.bottomMarginCm ?? verticalMargins.bottom;
  const footerInsetPx = (footerBottomMarginCm * 96) / 2.54;
  const footerEditSpace = editable ? Math.max(DOCUMENT_FOOTER_EDIT_AREA_PX, footerInsetPx + 24) : 0;
  const footerNumberSpace =
    getDocumentPageNumber(header, 2, 'footer') !== null
      ? footerInsetPx + DOCUMENT_FOOTER_NUMBER_SPACE_PX
      : 0;
  const onFooterChange = documentPage?.onFooterChange;
  const footerSpace = Math.max(
    onFooterChange ? footerHeight : 0,
    onFooterChange ? footerEditSpace : 0,
    footerNumberSpace
  );
  const headerMargins = resolveDocumentHorizontalMargins('template', header.horizontalMargins);
  const onHeaderChange = documentPage?.onHeaderChange;
  const footerMargins = resolveDocumentHorizontalMargins('template', footer.horizontalMargins);
  const activeMargins = editingFooter ? footerMargins : headerMargins;

  function updateFooter({ pageNumber, showPageNumber, ...content }: DocumentPageHeader) {
    onFooterChange?.(content);
    if (pageNumber !== header.pageNumber || showPageNumber !== header.showPageNumber) {
      onHeaderChange?.({ ...header, pageNumber, showPageNumber });
    }
  }

  const onRegionChange = editingFooter ? updateFooter : onHeaderChange;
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
    ...(allowMedia || documentFormat
      ? [
          ImageExtension.extend({
            addNodeView() {
              const create = this.parent?.();
              if (!create) return null;
              return (props) => {
                const view = create(props);
                const update = view.update?.bind(view);
                if (update) {
                  view.update = (node, decorations, innerDecorations) =>
                    node.attrs.src === props.node.attrs.src &&
                    node.attrs.width === props.node.attrs.width &&
                    node.attrs.height === props.node.attrs.height &&
                    update(node, decorations, innerDecorations);
                }
                return view;
              };
            },
          }).configure({
            allowBase64: documentFormat,
            HTMLAttributes: { class: editorClasses.content.image },
            resize: documentFormat
              ? {
                  enabled: true,
                  directions: [
                    'top-left',
                    'top',
                    'top-right',
                    'right',
                    'bottom-right',
                    'bottom',
                    'bottom-left',
                    'left',
                  ],
                  minWidth: 16,
                  minHeight: 16,
                  alwaysPreserveAspectRatio: true,
                }
              : false,
          }),
          ...(documentFormat
            ? [
                ImageExtension.extend({
                  name: 'directiveSignatureImage',
                  priority: 110,
                  parseHTML() {
                    return [
                      { tag: `img[alt="${DIRECTIVE_SIGNATURE_IMAGE_ALT}"][src^="data:image/png"]` },
                    ];
                  },
                }).configure({ inline: true, allowBase64: true }),
              ]
            : []),
        ]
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
          DocumentDirectiveLine,
          DocumentHeadingField,
          DocumentKeyboard,
          DocumentTab,
          DocumentParagraphFormat,
          DocumentSignatureDrag.configure({
            canEditDirective: (id: string) => directiveControlRef.current?.(id) ?? false,
            onSignDocumentSlot: (slot: string) => signSlotRef.current?.(slot),
          }),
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
    ...additionalExtensions,
  ];

  const editor = useEditor({
    editable,
    immediatelyRender,
    content: initialContent,
    shouldRerenderOnTransaction: !!rerenderKey,
    onCreate: (context) => {
      if (documentFormat) clearInitialImageSelection(context.editor);
      if ((defaultDocumentFontFamily || defaultDocumentFontSize) && context.editor.isEditable) {
        const format = context.editor.getAttributes('documentTextFormat');
        const fontFamily = format.fontFamily ?? defaultDocumentFontFamily;
        const fontSize = format.fontSize ?? defaultDocumentFontSize;
        if (fontFamily !== format.fontFamily || fontSize !== format.fontSize) {
          context.editor.commands.setMark('documentTextFormat', {
            ...format,
            fontFamily,
            fontSize,
          });
        }
      }
      onCreate?.(context);
    },
    onUpdate: (ctx) => {
      const html = ctx.editor.getHTML();
      if (changeDelay > 0) debouncedOnChange(html);
      else onChange?.(html);
    },
    extensions,
    ...other,
  });
  useEffect(() => {
    if (!editor || editor.isDestroyed || !documentFormat) return;
    editor.view.dispatch(
      editor.state.tr
        .setMeta(documentSignatureDisplayKey, {
          signatures: readDocumentElectronicSignatures(documentSignatures),
          actionableSlots: new Set(actionableSignatureSlots),
          actionLabel: editable ? 'ลงนามด้วยตนเอง' : 'ลงนามเอกสาร',
          proposalApprovalSlot: proposalApprovalSignatureSlot,
        })
        .setMeta('addToHistory', false)
    );
  }, [editor, documentFormat, documentSignatures, actionableSignatureSlots, proposalApprovalSignatureSlot, editable]);

  const headerSession =
    activeRegionPage === null
      ? null
      : activeRegionPage === 1 && activeRegion.differentFirstPage
        ? `${editingFooter ? 'footer' : 'header'}-first`
        : `${editingFooter ? 'footer' : 'header'}-shared`;
  const activeHeaderHtml =
    activeRegionPage === null ? '' : getDocumentHeaderHtml(activeRegion, activeRegionPage);
  const activeHeaderText =
    activeRegionPage === null ? '' : getDocumentHeaderText(activeRegion, activeRegionPage);
  const headerEditor = useEditor(
    {
      editable,
      immediatelyRender: false,
      content: activeHeaderHtml
        ? sanitizeDocumentRichText(activeHeaderHtml, true)
        : documentEditorText(activeHeaderText),
      extensions:
        activeRegionPage === null
          ? [StarterKitExtension]
          : [
              ...extensions.filter(
                (extension) =>
                  extension.name !== DocumentPagination.name &&
                  extension.name !== DocumentSignatureDrag.name &&
                  extension.name !== PlaceholderExtension.name
              ),
              DocumentPageNumberField,
              PlaceholderExtension.configure({
                placeholder: editingFooter ? 'พิมพ์ส่วนท้ายเอกสาร' : 'พิมพ์ส่วนหัวเอกสาร',
              }),
            ],
      editorProps: {
        attributes: { 'aria-label': editingFooter ? 'ข้อความส่วนท้าย' : 'ข้อความส่วนหัว' },
      },
      onUpdate: ({ editor: current }) => {
        if (activeRegionPage === null) return;
        const separate = activeRegionPage === 1 && activeRegion.differentFirstPage;
        onRegionChange?.({
          ...activeRegion,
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
    editingRegion && headerEditor && !headerEditor.isDestroyed && headerEditor.schema.nodes.table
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
  const rulerOrientation = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (!documentFormat || !current) return undefined;
      const { doc, selection } = current.state;
      let orientation: ReturnType<typeof readDocumentSectionOrientation>;
      doc.forEach((node, offset) => {
        if (offset <= selection.from) {
          orientation = readDocumentSectionOrientation(node.attrs.sectionOrientation) ?? orientation;
        }
      });
      return orientation;
    },
  });
  const rulerPaperWidthCm = rulerOrientation
    ? rulerOrientation === 'landscape' ? paper.height : paper.width
    : paperWidthCm;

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

  const syncDocumentContent = directiveControlsEnabled || (documentFormat && !editable);
  useEffect(() => {
    if (!editor || editor.isDestroyed || !syncDocumentContent) return;
    const { doc, tr } = editor.state;
    const next = createDocument(initialContent, editor.schema);
    if (doc.eq(next)) return;

    let startIndex = 0;
    let from = 0;
    while (
      startIndex < doc.childCount &&
      startIndex < next.childCount &&
      doc.child(startIndex).eq(next.child(startIndex))
    ) {
      from += doc.child(startIndex).nodeSize;
      startIndex += 1;
    }

    let currentEnd = doc.childCount;
    let nextEnd = next.childCount;
    let to = doc.content.size;
    while (
      currentEnd > startIndex &&
      nextEnd > startIndex &&
      doc.child(currentEnd - 1).eq(next.child(nextEnd - 1))
    ) {
      to -= doc.child(currentEnd - 1).nodeSize;
      currentEnd -= 1;
      nextEnd -= 1;
    }

    const blocks = next.children.slice(startIndex, nextEnd);
    editor.view.dispatch(
      tr.replaceWith(from, to, Fragment.fromArray(blocks))
        .setMeta('preventUpdate', true)
        .setMeta('addToHistory', false)
    );
  }, [editor, syncDocumentContent, initialContent]);

  useEffect(() => {
    if (syncDocumentContent) return undefined;

    const timer = setTimeout(() => {
      if (!editor?.isDestroyed && editor?.isEmpty && initialContent !== '<p></p>') {
        editor.commands.setContent(initialContent);
        if (documentFormat) clearInitialImageSelection(editor);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [initialContent, editor, documentFormat, syncDocumentContent]);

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

  const fitPaperToViewport = Boolean(documentFormat && documentSidebar);

  useEffect(() => {
    if (!fitPaperToViewport || !editor || editor.isDestroyed) return undefined;

    const viewport = editor.view.dom.parentElement;
    const ruler = rulerRef.current;
    if (!viewport) return undefined;

    const fitPaper = () => {
      if (fitDocumentWidth && viewport.clientWidth > 0) {
        const { paddingLeft, paddingRight } = window.getComputedStyle(viewport);
        const availableWidth = viewport.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
        const paperWidth = (paperWidthCm * 96) / 2.54;
        setFitZoom(Math.max(1, Math.min(100, Math.floor((availableWidth / paperWidth) * 100))));
      }

      const screenHeight = window.visualViewport?.height ?? window.innerHeight;
      const top = viewport.getBoundingClientRect().top + (fullscreen ? 0 : window.scrollY);
      const bottom = screenHeight - (fullscreen ? 16 : 0);
      const height = Math.max(160, Math.floor(bottom - top));
      const next = `${height}px`;
      if (viewport.style.getPropertyValue('--document-paper-viewport-height') !== next) {
        viewport.style.setProperty('--document-paper-viewport-height', next);
      }
    };

    const resize = new ResizeObserver(fitPaper);
    if (fitDocumentWidth) resize.observe(viewport);
    if (ruler) resize.observe(ruler);
    const form = viewport.closest('form');
    if (form) resize.observe(form);
    const root = viewport.closest(`.${editorClasses.root}`);
    if (root) resize.observe(root);
    window.addEventListener('resize', fitPaper);
    window.visualViewport?.addEventListener('resize', fitPaper);
    fitPaper();

    return () => {
      resize.disconnect();
      window.removeEventListener('resize', fitPaper);
      window.visualViewport?.removeEventListener('resize', fitPaper);
      viewport.style.removeProperty('--document-paper-viewport-height');
    };
  }, [editor, fitDocumentWidth, fitPaperToViewport, fullscreen, paperWidthCm]);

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
            [editorClasses.state.disabled]:
              !editable && !documentFormat && !documentSidebar && !directiveControlsEnabled,
            [editorClasses.state.fullscreen]: fullscreen,
          })}
          sx={[
            ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            Boolean(documentSidebar) && { containerType: 'inline-size' },
            documentFormat && {
              [`& .${editorClasses.content.root}`]: {
                px: 'var(--document-viewport-inline-padding, 36px)',
                py: { xs: 2, sm: 4 },
                minWidth: 0,
                overflowX: 'auto',
                position: 'relative',
                bgcolor: 'background.neutral',
                ...(fitPaperToViewport && {
                  height:
                    fitDocumentWidth && !fullscreen
                      ? {
                          xs: `calc(${(paperHeightCm * documentZoom) / 100}cm + 32px)`,
                          sm: 'var(--document-paper-viewport-height, 65dvh)',
                        }
                      : 'var(--document-paper-viewport-height, 65dvh)',
                  flex: '1 0 auto',
                  boxSizing: 'border-box',
                  overflowY: 'auto',
                  overscrollBehaviorY: 'contain',
                }),
              },
              '& [data-document-header-rich] .tiptap': {
                '& p': { font: 'inherit', margin: 0 },
              },
              [`& .${editorClasses.content.root} > .tiptap.ProseMirror, & [data-document-header-rich]`]:
                {
                  ...documentHeadingStyles,
                  '& [data-resize-container][data-node="image"]': {
                    mb: '1.25em',
                    [`&:has(img:is([alt="${DOCUMENT_GARUDA_IMAGE_ALT}"], [alt^="${DOCUMENT_GARUDA_IMAGE_ALT} "], [alt="${DOCUMENT_SCHOOL_LOGO_ALT}"], [alt="${DOCUMENT_OBEC_LOGO_ALT}"]))`]:
                      { justifyContent: 'center' },
                    '& [data-resize-wrapper]': { maxWidth: '100%' },
                    '& img': { display: 'block', m: 0, maxWidth: '100%', objectFit: 'contain' },
                    '& [data-resize-handle]': {
                      display: 'none',
                      width: 9,
                      height: 9,
                      bgcolor: 'background.paper',
                      border: 2,
                      borderColor: 'primary.main',
                      borderRadius: '2px',
                      zIndex: 1,
                    },
                    '& :is([data-resize-handle="top"], [data-resize-handle="bottom"])': {
                      marginInline: 'auto',
                      cursor: 'ns-resize',
                    },
                    '& :is([data-resize-handle="left"], [data-resize-handle="right"])': {
                      marginBlock: 'auto',
                      cursor: 'ew-resize',
                    },
                    '& :is([data-resize-handle="top-left"], [data-resize-handle="bottom-right"])': {
                      cursor: 'nwse-resize',
                    },
                    '& :is([data-resize-handle="top-right"], [data-resize-handle="bottom-left"])': {
                      cursor: 'nesw-resize',
                    },
                  },
                  '&[contenteditable="true"] [data-node="image"]:is(.ProseMirror-selectednode, [data-resize-state="true"])':
                    {
                      '& [data-resize-wrapper]': {
                        outline: '2px solid',
                        outlineColor: 'primary.main',
                        outlineOffset: '-2px',
                      },
                      '& [data-resize-handle]': { display: 'block' },
                    },
                  '& table': {
                    width: '100%',
                    tableLayout: 'fixed',
                    borderCollapse: 'collapse',
                    marginBottom: 2,
                    '& td, & th': {
                      position: 'relative',
                      border: 0,
                      '&::before': {
                        content: '""',
                        position: 'absolute',
                        inset: 'calc(-0.5 * var(--document-cell-border-width, 1px))',
                        borderWidth: 'var(--document-cell-border-width, 1px)',
                        borderStyle: 'var(--document-cell-border-style, solid)',
                        borderColor: (theme) =>
                          `var(--document-cell-border-color, ${theme.vars.palette.divider})`,
                        pointerEvents: 'none',
                        zIndex: 2,
                      },
                      bgcolor: 'var(--document-cell-fill, transparent)',
                      verticalAlign: 'var(--document-cell-vertical-align, top)',
                      p: 0,
                      overflowWrap: 'anywhere',
                      '& > :first-child': { mt: 0 },
                      '& > :nth-last-child(1 of :not(.column-resize-handle))': { mb: 0 },
                    },
                    '& th': {
                      bgcolor: (theme) =>
                        `var(--document-cell-fill, ${theme.vars.palette.background.neutral})`,
                      textAlign: 'start',
                    },
                    '& :is(td, th)[data-cell-vertical-align="middle"]': {
                      verticalAlign: 'middle',
                      '& > :first-child': { marginTop: '0 !important' },
                      '& > :nth-last-child(1 of :not(.column-resize-handle))': {
                        marginBottom: '0 !important',
                      },
                      '& > p:first-of-type': { textBoxTrim: 'trim-start', textBoxEdge: 'text' },
                      '& > p:last-of-type': { textBoxTrim: 'trim-end', textBoxEdge: 'text' },
                      '& > p:only-of-type': { textBoxTrim: 'trim-both', textBoxEdge: 'text' },
                    },
                    '& :is(td, th)[data-cell-vertical-align="bottom"] > :nth-last-child(1 of :not(.column-resize-handle))':
                      {
                        marginBottom: '0 !important',
                      },
                    '& :is(td, th)[data-cell-vertical-align="bottom"] > p:last-of-type': {
                      textBoxTrim: 'trim-end',
                      textBoxEdge: 'text',
                    },
                    '& :is(td, th).selectedCell::after': {
                      content: '""',
                      position: 'absolute',
                      inset: 0,
                      backgroundColor: 'color-mix(in srgb, var(--palette-primary-main) 28%, transparent)',
                      pointerEvents: 'none',
                      zIndex: 1,
                    },
                    '& tr.document-page-spacer': {
                      display: 'table-row',
                      '& td': { border: 0, p: 0, '&::before': { display: 'none' } },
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
                      overflowClipMargin: '2px',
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
                width: 'var(--document-surface-width)',
                '--document-surface-width': `${paperWidthCm}cm`,
                '--document-base-paper-width': `${paperWidthCm}cm`,
                '--document-paper-short-side': `${(paper.width * 96) / 2.54}px`,
                '--document-paper-long-side': `${(paper.height * 96) / 2.54}px`,
                '--document-base-orientation': landscape ? 'landscape' : 'portrait',
                '--document-paper-color': documentPage?.color ?? 'var(--palette-background-paper)',
                '--document-paper-border': 'var(--palette-divider)',
                '&:has(> [data-document-layout-orientation="landscape"])': {
                  '--document-surface-width': `${paper.height}cm`,
                },
                '--document-page-height': `${(paperHeightCm * 96) / 2.54}px`,
                '--document-page-gap': `${DOCUMENT_PAGE_GAP_PX}px`,
                '--document-page-top-margin': paperTop,
                '--document-page-top-padding': topPadding,
                '--document-repeated-header-height': `${headerHeights.repeated}px`,
                minHeight:
                  'var(--document-layout-height, calc(var(--document-page-count, 1) * (var(--document-page-height) + var(--document-page-gap)) - var(--document-page-gap)))',
                maxWidth: 'none',
                boxSizing: 'border-box',
                flexShrink: 0,
                mx: 'auto',
                zoom: documentZoom / 100,
                backgroundImage: (theme) => {
                  const border = theme.vars.palette.divider;
                  const paperColor = documentPage?.color ?? theme.vars.palette.background.paper;
                  const height = 'var(--document-page-height)';
                  const period = `calc(${height} + var(--document-page-gap))`;
                  const side = `repeating-linear-gradient(to bottom, ${border} 0 ${height}, transparent ${height} ${period})`;
                  const page = `repeating-linear-gradient(to bottom, ${border} 0 1px, ${paperColor} 1px calc(${height} - 1px), ${border} calc(${height} - 1px) ${height}, transparent ${height} ${period})`;
                  return `var(--document-paper-images, ${side}, ${side}, ${page})`;
                },
                backgroundSize: 'var(--document-paper-sizes, 1px 100%, 1px 100%, 100% 100%)',
                backgroundPosition: 'var(--document-paper-positions, left top, right top, left top)',
                backgroundRepeat: 'no-repeat',
                paddingBottom: `max(${verticalMargins.bottom}cm, ${footerSpace}px)`,
                paddingTop: 'var(--document-page-top-padding)',
                '--document-paper-padding-left': `${horizontalMargins.left}cm`,
                '--document-paper-padding-right': `${horizontalMargins.right}cm`,
                paddingLeft: 'var(--document-paper-padding-left)',
                paddingRight: 'var(--document-paper-padding-right)',
                position: 'relative',
                '& > [data-document-section-marker]': { display: 'none' },
                '& > [data-document-layout-orientation]': {
                  '--document-section-paper-width': 'var(--document-base-paper-width)',
                  '--document-section-inset':
                    'max(0px, calc((var(--document-surface-width) - var(--document-section-paper-width)) / 2))',
                  marginInline: 'var(--document-section-inset)',
                },
                '& > [data-document-layout-orientation="portrait"]': {
                  '--document-section-paper-width': 'var(--document-paper-short-side)',
                },
                '& > [data-document-layout-orientation="landscape"]': {
                  '--document-section-paper-width': 'var(--document-paper-long-side)',
                },
                [`& .${DOCUMENT_SIGNATURE_CONTROLS_CLASS}`]: {
                  position: 'absolute',
                  top: 8,
                  left: 12,
                  display: 'inline-flex',
                  gap: 0.5,
                  '& button': {
                    cursor: 'pointer',
                    display: 'inline-grid',
                    placeItems: 'center',
                    width: 24,
                    height: 24,
                    p: 0,
                    border: 0,
                    borderRadius: 0.5,
                    bgcolor: 'transparent',
                    color: 'primary.main',
                    fontSize: 18,
                    lineHeight: 1,
                    userSelect: 'none',
                    '&:hover, &:focus-visible': { bgcolor: 'action.hover' },
                  },
                  [`& button.${DOCUMENT_SIGNATURE_HANDLE_CLASS}`]: {
                    cursor: 'grab',
                    '&:active': { cursor: 'grabbing' },
                  },
                },
                [`&[contenteditable="false"] .${DOCUMENT_SIGNATURE_CONTROLS_CLASS}:not([data-directive-controls])`]: {
                  display: 'none',
                },
                [`& p[${DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE}], & p[${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}]`]:
                  {
                    ...documentBlockFrameSx,
                    position: 'relative',
                    width: 'max-content',
                    maxWidth: '100%',
                    lineHeight: DOCUMENT_SIGNATURE_LINE_HEIGHT,
                    px: 1.5,
                    pt: editable || directiveControlsEnabled ? 4 : 1,
                    pb: 1,
                    overflowWrap: 'anywhere',
                    ...(editable && {
                      '@media (hover: hover) and (pointer: fine)': {
                        '&:not(:hover):not(:focus-within)': {
                          borderColor: 'transparent',
                          [`& .${DOCUMENT_SIGNATURE_CONTROLS_CLASS}`]: {
                            opacity: 0,
                            pointerEvents: 'none',
                          },
                        },
                      },
                    }),
                  },
                ...(!editable && {
                  [`& p[${DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE}], & p[${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}]:not(:has([data-directive-controls]))`]:
                    {
                      borderColor: 'transparent',
                      '&:hover, &:focus-within': { borderColor: 'transparent' },
                    },
                }),
                [`& td p[${DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE}], & th p[${DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE}]`]:
                  { marginInline: 'auto' },
                [`& p[${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}] span[${DIRECTIVE_LINE_ALIGNMENT_ATTRIBUTE}]`]: {
                  display: 'inline-block',
                  width: '100%',
                },
                [`& p[${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}]`]: {
                  pt: editable ? 4.5 : 1,
                  '&:has([data-directive-controls])': { pt: 4.5 },
                },
                [`& p[${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}="${PROPOSAL_BLOCK_ID}"] span:nth-child(3n + 1 of [${DIRECTIVE_LINE_ATTRIBUTE}])`]: {
                  display: 'inline-block',
                  maxWidth: '100%',
                  verticalAlign: 'bottom',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                },
                [`& .${DOCUMENT_SIGNATURE_PREVIEW_ANCHOR_CLASS}`]: {
                  position: 'relative',
                  display: 'block',
                  height: 0,
                  pointerEvents: 'none',
                },
                [`& .${DOCUMENT_MEMO_SIGNATURE_LABEL_CLASS}`]: {
                  position: 'relative',
                  '&::before': {
                    content: '"ตำแหน่งลงนาม"',
                    position: 'absolute',
                    bottom: '100%',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    whiteSpace: 'nowrap',
                    lineHeight: '28px',
                    color: 'text.secondary',
                    fontSize: 12,
                    pointerEvents: 'none',
                  },
                },
                [`& .${DOCUMENT_SIGNATURE_PREVIEW_CLASS}`]: {
                  position: 'absolute',
                  insetInline: 0,
                  bottom: 0,
                  display: 'grid',
                  placeItems: 'center',
                  height: 28,
                  border: 0,
                  borderRadius: 0.5,
                  color: 'text.secondary',
                  fontFamily: 'inherit',
                  fontSize: 12,
                  pointerEvents: 'none',
                  '&[data-sign-document-slot]': {
                    bgcolor: 'primary.lighter',
                    color: 'primary.main',
                    cursor: 'pointer',
                    pointerEvents: 'auto',
                    '&:hover': { bgcolor: 'primary.light', color: 'primary.contrastText' },
                    '&:focus-visible': { outline: '2px solid', outlineOffset: 2 },
                  },
                  '& img': { width: 'min(180px, 100%)', height: '100%', objectFit: 'contain' },
                },
                [`& p[${DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE}]`]: {
                  position: 'absolute',
                  zIndex: 1,
                  boxSizing: 'border-box',
                  '--signature-clamped-x':
                    'max(0px, min(var(--signature-x), calc(var(--document-positioned-width, 100%) - var(--signature-width, 3cm))))',
                  left: 'calc(var(--document-positioned-left, 0px) + var(--signature-clamped-x))',
                  maxWidth:
                    'calc(var(--document-positioned-width, 100%) - var(--signature-clamped-x))',
                  top: 'calc(var(--document-positioned-top, (min(var(--signature-page), var(--document-page-count, 1)) - 1) * (var(--document-page-height) + var(--document-page-gap))) + min(var(--signature-y), calc(var(--document-positioned-height, var(--document-page-height)) - 2.5cm)))',
                  m: 0,
                  [`&[${DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE}]`]: {
                    bgcolor: documentPage?.color ?? 'background.paper',
                  },
                },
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
                    left: `calc((100% - ${rulerPaperWidthCm}cm) / 2 + ${(rulerPaperWidthCm * guidePosition) / 100}cm)`,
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
              {documentFormat && editable && !inlineDocument && (
                <DocumentMenuBar
                  editor={toolbarEditor ?? editor}
                  fullscreen={fullscreen}
                  onToggleFullscreen={handleToggleFullscreen}
                  onResetZoom={() => setDocumentZoom(100)}
                  onPreview={previewDocument}
                  documentPage={documentPage}
                  allowImageUpload={!editingRegion}
                  onEditFooter={
                    onFooterChange
                      ? () => {
                          const footerArea = editor.view.dom.parentElement?.querySelector(
                            '[data-document-page-footer="1"]'
                          );
                          footerArea?.scrollIntoView({ block: 'nearest' });
                          setActiveHeaderPage(null);
                          setActiveFooterPage(1);
                        }
                      : undefined
                  }
                />
              )}
              {!inlineDocument &&
                (editable || (!documentFormat && !documentSidebar && !directiveControlsEnabled)) && (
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
                        defaultFontFamily={defaultDocumentFontFamily}
                        defaultFontSize={defaultDocumentFontSize}
                        zoom={documentZoom}
                        minZoom={fitDocumentWidth ? Math.min(75, fitZoom) : 75}
                        onZoomChange={setDocumentZoom}
                        rulerUnit={rulerUnit}
                        onRulerUnitChange={setRulerUnit}
                      />
                    )
                  }
                />
              )}
              <Box
                sx={
                  documentSidebar
                    ? {
                        display: 'grid',
                        gridTemplateColumns: 'minmax(0, 1fr)',
                        flex: '1 1 auto',
                        minHeight: 0,
                        overflowY: fullscreen ? 'auto' : undefined,
                        [documentSidebarQuery]: {
                          gridTemplateColumns: 'minmax(0, 1fr) 352px',
                        },
                      }
                    : { display: 'contents' }
                }
              >
                <Box
                  sx={
                    documentSidebar
                      ? { display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }
                      : { display: 'contents' }
                  }
                >
                  {documentFormat && !hideDocumentRulers && (
                    <DocumentRuler
                      ref={rulerRef}
                      paperWidthCm={rulerPaperWidthCm}
                      unit={rulerUnit}
                      zoom={documentZoom}
                      margins={editingRegion ? activeMargins : horizontalMargins}
                      onChange={
                        editable && editingRegion && onRegionChange
                          ? (margins) =>
                              onRegionChange({ ...activeRegion, horizontalMargins: margins })
                          : editable
                            ? documentPage?.onHorizontalMarginsChange
                            : undefined
                      }
                      editor={editor}
                      editingHeader={editingRegion}
                      listSpacing={editingRegion ? null : listSpacing}
                      guidePosition={guidePosition}
                      onGuideChange={setGuidePosition}
                      onListSpacingChange={
                        editable
                          ? (attribute, value) =>
                              editor.commands.updateAttributes('orderedList', {
                                [attribute]: value,
                              })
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
                  {documentFormat && (editable || canEditDirective) && (
                    <DocumentSignatureActions
                      editor={editor}
                      canEditDirective={canEditDirective}
                      onEditDirective={onEditDirective}
                    />
                  )}
                  {documentFormat && editable && (
                    <DocumentDateField editor={editor} onDateChange={onDocumentDateChange} />
                  )}
                  {(editable || (!documentSidebar && !directiveControlsEnabled)) && (
                    <BubbleToolbar
                      editor={toolbarEditor ?? editor}
                      allowMedia={allowMedia}
                      documentFormat={documentFormat}
                      showFontMenu={inlineDocument}
                    />
                  )}
                  <EditorContent
                    ref={contentRef}
                    onMouseDown={(event) => {
                      if (!documentFormat || event.button !== 0 || event.defaultPrevented) return;
                      if (event.target === event.currentTarget) {
                        event.preventDefault();
                      } else if (
                        editor?.isEditable &&
                        !editor.isFocused &&
                        event.target instanceof HTMLElement &&
                        event.target.isContentEditable &&
                        editor.view.dom.contains(event.target)
                      ) {
                        // Focus without scrolling before the browser places the caret on click.
                        editor.view.focus();
                      }
                    }}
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
                  {documentFormat && !hideDocumentRulers && (
                    <DocumentVerticalRuler
                      editor={editor}
                      zoom={documentZoom}
                      unit={rulerUnit}
                      activeHeaderPage={activeHeaderPage}
                      activeFooterPage={activeFooterPage}
                      footerBottomMarginCm={footerBottomMarginCm}
                      onFooterMarginChange={
                        editable && onFooterChange
                          ? (bottomMarginCm) => updateFooter({ ...footer, bottomMarginCm })
                          : undefined
                      }
                      headerTopMarginCm={header.topMarginCm}
                      onHeaderMarginChange={
                        editable && onHeaderChange
                          ? (topMarginCm) => onHeaderChange({ ...header, topMarginCm })
                          : undefined
                      }
                      margins={verticalMargins}
                      onMarginsChange={editable ? documentPage?.onVerticalMarginsChange : undefined}
                    />
                  )}
                  {documentFormat && documentPage?.onHeaderChange && (
                    <DocumentPageHeaders
                      editor={editor}
                      header={header}
                      paperColor={documentPage?.color}
                      headerEditor={headerEditor}
                      margins={headerMargins}
                      onHeightsChange={updateHeaderHeights}
                      editable={editable}
                      activePage={activeHeaderPage}
                      onActivePage={(page) => {
                        if (page !== null) setActiveFooterPage(null);
                        setActiveHeaderPage(page);
                      }}
                      onChange={documentPage.onHeaderChange}
                      zoom={documentZoom}
                    />
                  )}
                  {documentFormat && onFooterChange && (
                    <DocumentPageHeaders
                      editor={editor}
                      position="footer"
                      footerBottomMarginCm={footerBottomMarginCm}
                      header={footer}
                      paperColor={documentPage?.color}
                      headerEditor={headerEditor}
                      margins={footerMargins}
                      onHeightsChange={updateFooterHeight}
                      editable={editable}
                      activePage={activeFooterPage}
                      onActivePage={(page) => {
                        if (page !== null) setActiveHeaderPage(null);
                        setActiveFooterPage(page);
                      }}
                      onChange={updateFooter}
                      zoom={documentZoom}
                    />
                  )}
                </Box>
                {documentSidebar && (
                  <Box
                    component="aside"
                    aria-label="จัดการเอกสาร"
                    sx={{
                      minWidth: 0,
                      p: 2,
                      py: 4,
                      gap: 2,
                      display: 'grid',
                      alignContent: 'start',
                      borderTop: 1,
                      borderColor: 'divider',
                      bgcolor: 'background.paper',
                      [documentSidebarQuery]: {
                        borderTop: 0,
                        borderInlineStart: 1,
                      },
                    }}
                  >
                    {documentSidebar}
                  </Box>
                )}
              </Box>
            </>
          )}
        </EditorRoot>

        {helperText && <FormHelperText error={!!error}>{helperText}</FormHelperText>}
      </Box>
    </Portal>
  );
}
