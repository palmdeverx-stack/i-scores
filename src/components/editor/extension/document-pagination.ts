import type { EditorView } from '@tiptap/pm/view';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { DocumentPaperOrientation } from 'src/lib/document-paper';

import { Extension } from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

import { readDocumentSectionOrientation } from 'src/lib/document-page-sections';
import {
  readDocumentSignaturePosition,
  DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE,
} from 'src/lib/document-signature-slot';

export const DOCUMENT_PAGE_GAP_PX = 24;

const paginationKey = new PluginKey<DecorationSet>('documentPagination');
const blockSelector =
  'p, h1, h2, h3, h4, h5, h6, pre, hr, tr, [data-resize-container][data-node="image"]';
const tolerance = 2;

type Line = {
  pos: number;
  top: number;
  bottom: number;
  manualBreak: boolean;
  columns?: number;
  orientation?: DocumentPaperOrientation;
};
type PageBreak = { pos: number; height: number; columns?: number };
export type EditorPageRect = { top: number; width: number; height: number };

const sectionDecorations = new WeakMap<ProseMirrorNode, Decoration[]>();

function getSectionDecorations(doc: ProseMirrorNode) {
  const cached = sectionDecorations.get(doc);
  if (cached) return cached;
  const decorations: Decoration[] = [];
  const hasSections = Array.from({ length: doc.childCount }, (_, index) => doc.child(index)).some(
    (node) => readDocumentSectionOrientation(node.attrs.sectionOrientation)
  );
  if (hasSections) {
    let orientation: DocumentPaperOrientation | undefined;
    let startsSection = false;
    doc.forEach((node, offset) => {
      const next = readDocumentSectionOrientation(node.attrs.sectionOrientation);
      if (next) {
        orientation = next;
        startsSection = true;
        if (
          node.type.name === 'paragraph' &&
          !node.textContent.trim() &&
          Array.from({ length: node.childCount }, (_, index) => node.child(index)).every(
            (child) => child.type.name === 'hardBreak'
          )
        ) {
          decorations.push(
            Decoration.node(offset, offset + node.nodeSize, {
              'data-document-section-marker': 'true',
            })
          );
          return;
        }
      }
      if (!node.isBlock) return;
      decorations.push(
        Decoration.node(offset, offset + node.nodeSize, {
          'data-document-layout-orientation': orientation ?? 'default',
          ...(startsSection && { 'data-document-layout-start': 'true' }),
        })
      );
      startsSection = false;
    });
  }
  sectionDecorations.set(doc, decorations);
  return decorations;
}

export function readEditorPageRects(style: CSSStyleDeclaration): EditorPageRect[] {
  const stored = style.getPropertyValue('--document-page-rects').trim();
  if (stored) {
    try {
      return JSON.parse(stored) as EditorPageRect[];
    } catch {
      // A regular single-orientation document uses the uniform fallback below.
    }
  }
  const height = parseFloat(style.getPropertyValue('--document-page-height'));
  const width = parseFloat(style.width);
  const count = Number(style.getPropertyValue('--document-page-count')) || 1;
  return Array.from({ length: count }, (_, index) => ({
    top: index * (height + DOCUMENT_PAGE_GAP_PX),
    height,
    width,
  }));
}

export function getEditorPageStart(view: EditorView, clientY: number) {
  const style = getComputedStyle(view.dom);
  const bounds = view.dom.getBoundingClientRect();
  const scale = bounds.width / parseFloat(style.width);
  if (!(scale > 0)) return undefined;

  const pages = readEditorPageRects(style);
  const y = (clientY - bounds.top) / scale;
  const index = Math.max(
    0,
    pages.findLastIndex(({ top }) => top <= y)
  );
  const page = pages[index];
  if (!page || !Number.isFinite(page.width) || !Number.isFinite(page.height)) return undefined;

  const breaks = paginationKey.getState(view.state)?.find() ?? [];
  const position = index === 0 ? 0 : breaks[index - 1]?.from;
  if (position === undefined) return undefined;
  return {
    position,
    orientation: page.width > page.height ? ('landscape' as const) : ('portrait' as const),
  };
}

function measureDocumentLines(view: EditorView, scale: number): Line[] {
  const { dom } = view;
  const paperTop = dom.getBoundingClientRect().top;
  const relative = (position: number) => (position - paperTop) / scale;
  const range = dom.ownerDocument.createRange();
  const lines: Line[] = [];
  const visitedSections = new WeakSet<Element>();
  let rowGroup: { section: HTMLElement | null; end: number; line: Line } | undefined;

  for (const block of dom.querySelectorAll<HTMLElement>(blockSelector)) {
    if (
      block.hasAttribute(DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE) ||
      block.hasAttribute('data-document-section-marker') ||
      block.parentElement?.closest(blockSelector)
    )
      continue;
    const sectionBlock = block.closest('[data-document-layout-orientation]');
    const orientation = readDocumentSectionOrientation(
      sectionBlock?.getAttribute('data-document-layout-orientation')
    );
    const sectionStart = Boolean(
      sectionBlock?.hasAttribute('data-document-layout-start') && !visitedSections.has(sectionBlock)
    );
    if (sectionBlock) visitedSections.add(sectionBlock);
    const sectionPosition =
      sectionStart && sectionBlock?.parentElement === dom
        ? view.posAtDOM(dom, Array.from(dom.children).indexOf(sectionBlock))
        : undefined;
    if (block instanceof HTMLTableRowElement) {
      if (block.classList.contains('document-page-spacer')) continue;
      const row = block.getBoundingClientRect();
      const cells = Array.from(block.cells);
      const rowEnd = block.sectionRowIndex + Math.max(1, ...cells.map((cell) => cell.rowSpan)) - 1;
      if (rowGroup?.section === block.parentElement && block.sectionRowIndex <= rowGroup.end) {
        rowGroup.end = Math.max(rowGroup.end, rowEnd);
        rowGroup.line.bottom = relative(row.bottom);
        continue;
      }
      const line = {
        pos: sectionPosition ?? view.posAtDOM(block, 0) - 1,
        top: relative(row.top),
        bottom: relative(row.bottom),
        manualBreak: sectionStart,
        orientation,
        columns:
          sectionPosition === undefined
            ? block.closest('table')?.querySelector(':scope > colgroup')?.children.length ||
              cells.reduce((total, cell) => total + cell.colSpan, 0)
            : undefined,
      };
      rowGroup = { section: block.parentElement, end: rowEnd, line };
      lines.push(line);
      continue;
    }

    const blockLines: Line[] = [];
    const walker = dom.ownerDocument.createTreeWalker(block, NodeFilter.SHOW_TEXT);

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const length = node.textContent?.length ?? 0;
      if (!length || node.parentElement?.closest('[contenteditable="false"]')) continue;
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()];
      let offset = 0;

      for (const rect of rects) {
        if (!rect.height) continue;
        const top = relative(rect.top);
        const bottom = relative(rect.bottom);
        const previous = blockLines.at(-1);
        if (
          previous &&
          Math.abs(previous.top + previous.bottom - top - bottom) <
            Math.min(previous.bottom - previous.top, bottom - top) * 0.8
        ) {
          previous.top = Math.min(previous.top, top);
          previous.bottom = Math.max(previous.bottom, bottom);
          continue;
        }

        if (offset > 0 || rect !== rects[0]) {
          let low = offset;
          let high = length - 1;
          const minBottom = (rect.top + rect.bottom) / 2;
          while (low < high) {
            const middle = Math.floor((low + high) / 2);
            range.setStart(node, middle);
            range.setEnd(node, middle + 1);
            if (range.getBoundingClientRect().bottom >= minBottom) high = middle;
            else low = middle + 1;
          }
          offset = low;
        }

        blockLines.push({ pos: view.posAtDOM(node, offset), top, bottom, manualBreak: false });
      }
    }

    if (!blockLines.length) {
      const rect = block.getBoundingClientRect();
      const computed = getComputedStyle(block);
      const lineHeight = parseFloat(computed.lineHeight) || rect.height / scale;
      const top = relative(rect.top);
      blockLines.push({
        pos: view.posAtDOM(block, 0),
        top,
        bottom: block.matches('[data-resize-container]')
          ? relative(rect.bottom)
          : Math.min(relative(rect.bottom), top + lineHeight),
        manualBreak: false,
      });
    }
    blockLines[0].manualBreak = sectionStart || block.dataset.pageBreakBefore === 'true';
    if (sectionPosition !== undefined) blockLines[0].pos = sectionPosition;
    for (const line of blockLines) line.orientation = orientation;
    lines.push(...blockLines);
  }
  return lines;
}

export function layoutDocumentPages(
  lines: Line[],
  dimensions: Record<DocumentPaperOrientation, { width: number; height: number }>,
  defaultOrientation: DocumentPaperOrientation,
  topPadding: number,
  bottomPadding: number,
  repeatedTopPadding: number
) {
  let orientation = lines[0]?.orientation ?? defaultOrientation;
  const pages: EditorPageRect[] = [{ top: 0, ...dimensions[orientation] }];
  const breaks: PageBreak[] = [];
  let offset = 0;
  let hasContent = false;
  for (const line of lines) {
    const nextOrientation = line.orientation ?? defaultOrientation;
    const page = pages[pages.length - 1];
    const currentBottom = page.top + page.height - bottomPadding;
    if (
      hasContent &&
      (line.manualBreak ||
        nextOrientation !== orientation ||
        line.bottom + offset > currentBottom + tolerance)
    ) {
      const top = page.top + page.height + DOCUMENT_PAGE_GAP_PX;
      const spacer = top + repeatedTopPadding - line.top - offset;
      if (spacer > 0 && breaks.at(-1)?.pos !== line.pos) {
        breaks.push({ pos: line.pos, height: Math.ceil(spacer), columns: line.columns });
        orientation = nextOrientation;
        pages.push({ top, ...dimensions[orientation] });
        offset += Math.ceil(spacer);
      }
    }
    hasContent = true;
  }
  return { breaks, pages };
}

function planPageBreaks(view: EditorView) {
  const { dom } = view;
  const style = getComputedStyle(dom);
  const height = parseFloat(style.getPropertyValue('--document-page-height'));
  const scale = dom.getBoundingClientRect().width / parseFloat(style.width);
  const topPadding = parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth);
  const bottomPadding = parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth);
  const repeatedHeaderHeight = parseFloat(
    style.getPropertyValue('--document-repeated-header-height')
  );
  const repeatedTopPadding = Number.isFinite(repeatedHeaderHeight)
    ? Math.max(
        parseFloat(style.getPropertyValue('--document-page-top-margin')) || 0,
        repeatedHeaderHeight
      ) + parseFloat(style.borderTopWidth)
    : topPadding;
  const short = parseFloat(style.getPropertyValue('--document-paper-short-side'));
  const long = parseFloat(style.getPropertyValue('--document-paper-long-side'));
  const defaultOrientation =
    readDocumentSectionOrientation(style.getPropertyValue('--document-base-orientation').trim()) ??
    'portrait';
  if (
    !(height > topPadding + bottomPadding) ||
    !Number.isFinite(scale) ||
    scale <= 0 ||
    !Number.isFinite(short) ||
    !Number.isFinite(long)
  )
    return { breaks: [], pages: [] };

  const content = dom.parentElement;
  content?.classList.add('document-pagination-measuring');
  try {
    return layoutDocumentPages(
      measureDocumentLines(view, scale),
      { portrait: { width: short, height: long }, landscape: { width: long, height: short } },
      defaultOrientation,
      topPadding,
      bottomPadding,
      repeatedTopPadding
    );
  } finally {
    content?.classList.remove('document-pagination-measuring');
  }
}

function applyPageRectangles(dom: HTMLElement, pages: EditorPageRect[], mixed: boolean) {
  const style = dom.style;
  const count = String(pages.length || 1);
  if (style.getPropertyValue('--document-page-count') !== count) {
    style.setProperty('--document-page-count', count);
  }
  const rects = mixed && pages.length ? JSON.stringify(pages) : '';
  const surfaceWidth = parseFloat(getComputedStyle(dom).width);
  for (const block of dom.querySelectorAll<HTMLElement>(
    `p[${DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE}]`
  )) {
    const position = readDocumentSignaturePosition(
      block.getAttribute(DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE)
    );
    const page =
      rects && position ? pages[Math.min(position.page - 1, pages.length - 1)] : undefined;
    const values = {
      '--document-positioned-top': page && `${page.top}px`,
      '--document-positioned-height': page && `${page.height}px`,
      '--document-positioned-left': page && `${(surfaceWidth - page.width) / 2}px`,
      '--document-positioned-width': page && `${page.width}px`,
    };
    for (const [name, value] of Object.entries(values)) {
      if (block.style.getPropertyValue(name) !== (value ?? '')) {
        if (value) block.style.setProperty(name, value);
        else block.style.removeProperty(name);
      }
    }
  }
  if (style.getPropertyValue('--document-page-rects') === rects) return;
  const variables = [
    '--document-page-rects',
    '--document-layout-height',
    '--document-paper-images',
    '--document-paper-sizes',
    '--document-paper-positions',
  ];
  if (!rects) {
    variables.forEach((name) => style.removeProperty(name));
    return;
  }

  const end = pages[pages.length - 1];
  style.setProperty('--document-page-rects', rects);
  style.setProperty('--document-layout-height', `${end.top + end.height}px`);
  style.setProperty(
    '--document-paper-images',
    pages
      .map(
        () =>
          'linear-gradient(var(--document-paper-color), var(--document-paper-color)), linear-gradient(var(--document-paper-border), var(--document-paper-border))'
      )
      .join(', ')
  );
  style.setProperty(
    '--document-paper-sizes',
    pages
      .map(({ width, height }) => `${width - 2}px ${height - 2}px, ${width}px ${height}px`)
      .join(', ')
  );
  style.setProperty(
    '--document-paper-positions',
    pages.map(({ top }) => `center ${top + 1}px, center ${top}px`).join(', ')
  );
}

export const DocumentPagination = Extension.create({
  name: 'documentPagination',
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: paginationKey,
        state: {
          init: () => DecorationSet.empty,
          apply(transaction, previous) {
            return (
              transaction.getMeta(paginationKey) ??
              previous.map(transaction.mapping, transaction.doc)
            );
          },
        },
        props: {
          decorations(state) {
            const current = paginationKey.getState(state);
            const sections = getSectionDecorations(state.doc);
            return sections.length
              ? DecorationSet.create(state.doc, [...(current?.find() ?? []), ...sections])
              : current;
          },
        },
        view(view) {
          let frame = 0;
          let signature = '';
          let observedContent: HTMLElement | null = null;
          const schedule = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
              if (view.isDestroyed || !view.dom.isConnected || view.composing) return;
              observeSettings();
              const { breaks, pages } = planPageBreaks(view);
              applyPageRectangles(
                view.dom,
                pages,
                Boolean(getSectionDecorations(view.state.doc).length)
              );
              const nextSignature = breaks
                .map(({ pos, height, columns }) => `${pos}:${height}:${columns ?? 0}`)
                .join(',');
              const current = paginationKey.getState(view.state)?.find() ?? [];
              if (
                nextSignature === signature &&
                current.length === breaks.length &&
                current.every((decoration, index) => decoration.from === breaks[index].pos)
              )
                return;

              signature = nextSignature;
              const decorations = breaks.map(({ pos, height, columns }, index) =>
                Decoration.widget(
                  pos,
                  () => {
                    const doc = view.dom.ownerDocument;
                    const spacer = columns ? doc.createElement('tr') : doc.createElement('span');
                    spacer.className = 'document-page-spacer';
                    spacer.setAttribute('aria-hidden', 'true');
                    spacer.dataset.page = String(index + 2);
                    spacer.style.height = `${height}px`;
                    if (columns) {
                      const cell = doc.createElement('td');
                      cell.colSpan = columns;
                      spacer.append(cell);
                    }
                    return spacer;
                  },
                  { key: `document-page-${index}-${height}-${columns ?? 0}`, side: -1 }
                )
              );
              view.dispatch(
                view.state.tr
                  .setMeta(paginationKey, DecorationSet.create(view.state.doc, decorations))
                  .setMeta('addToHistory', false)
              );
            });
          };
          const observer = new ResizeObserver(schedule);
          observer.observe(view.dom);
          const settingsObserver = new MutationObserver(schedule);
          const observeSettings = () => {
            const content = view.dom.parentElement;
            if (content === observedContent) return;
            if (observedContent) observer.unobserve(observedContent);
            settingsObserver.disconnect();
            observedContent = content;
            if (content) {
              observer.observe(content);
              if (content.parentElement)
                settingsObserver.observe(content.parentElement, { attributes: true });
            }
          };
          view.dom.ownerDocument.fonts?.addEventListener('loadingdone', schedule);
          view.dom.addEventListener('compositionend', schedule);
          schedule();
          return {
            update(currentView, previousState) {
              if (
                currentView.state.doc !== previousState.doc ||
                currentView.dom.parentElement !== observedContent
              )
                schedule();
            },
            destroy() {
              cancelAnimationFrame(frame);
              observer.disconnect();
              settingsObserver.disconnect();
              view.dom.ownerDocument.fonts?.removeEventListener('loadingdone', schedule);
              view.dom.removeEventListener('compositionend', schedule);
            },
          };
        },
      }),
    ];
  },
});
