import type { EditorView } from '@tiptap/pm/view';

import { Extension } from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

import { DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE } from 'src/lib/document-signature-slot';

export const DOCUMENT_PAGE_GAP_PX = 24;

const paginationKey = new PluginKey<DecorationSet>('documentPagination');
const blockSelector = 'p, h1, h2, h3, h4, h5, h6, pre, hr, tr';
const tolerance = 2;

type Line = { pos: number; top: number; bottom: number; manualBreak: boolean; columns?: number };

function measureDocumentLines(view: EditorView, scale: number): Line[] {
  const { dom } = view;
  const paperTop = dom.getBoundingClientRect().top;
  const relative = (position: number) => (position - paperTop) / scale;
  const range = dom.ownerDocument.createRange();
  const lines: Line[] = [];
  let rowGroup: { section: HTMLElement | null; end: number; line: Line } | undefined;

  for (const block of dom.querySelectorAll<HTMLElement>(blockSelector)) {
    if (
      block.hasAttribute(DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE) ||
      block.parentElement?.closest(blockSelector)
    )
      continue;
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
        pos: view.posAtDOM(block, 0) - 1,
        top: relative(row.top),
        bottom: relative(row.bottom),
        manualBreak: false,
        columns:
          block.closest('table')?.querySelector(':scope > colgroup')?.children.length ||
          cells.reduce((total, cell) => total + cell.colSpan, 0),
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
        bottom: Math.min(relative(rect.bottom), top + lineHeight),
        manualBreak: false,
      });
    }
    blockLines[0].manualBreak = block.dataset.pageBreakBefore === 'true';
    lines.push(...blockLines);
  }
  return lines;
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
  if (!(height > topPadding + bottomPadding) || !Number.isFinite(scale) || scale <= 0) return [];

  const content = dom.parentElement;
  content?.classList.add('document-pagination-measuring');
  try {
    const lines = measureDocumentLines(view, scale);
    const breaks: { pos: number; height: number; columns?: number }[] = [];
    let page = 0;
    let offset = 0;
    let hasContent = false;
    for (const line of lines) {
      const currentBottom = page * (height + DOCUMENT_PAGE_GAP_PX) + height - bottomPadding;
      if (hasContent && (line.manualBreak || line.bottom + offset > currentBottom + tolerance)) {
        const nextTop = (page + 1) * (height + DOCUMENT_PAGE_GAP_PX) + repeatedTopPadding;
        const spacer = nextTop - line.top - offset;
        if (spacer > 0 && breaks.at(-1)?.pos !== line.pos) {
          breaks.push({ pos: line.pos, height: Math.ceil(spacer), columns: line.columns });
          page += 1;
          offset += Math.ceil(spacer);
        }
      }
      hasContent = true;
    }
    return breaks;
  } finally {
    content?.classList.remove('document-pagination-measuring');
  }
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
        props: { decorations: (state) => paginationKey.getState(state) },
        view(view) {
          let frame = 0;
          let signature = '';
          let observedContent: HTMLElement | null = null;
          const schedule = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
              if (view.isDestroyed || !view.dom.isConnected || view.composing) return;
              observeSettings();
              const breaks = planPageBreaks(view);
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
              view.dom.style.setProperty('--document-page-count', String(breaks.length + 1));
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
