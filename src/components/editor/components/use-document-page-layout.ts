import type { Editor } from '@tiptap/react';

import { useState, useEffect } from 'react';

export function useDocumentPageLayout(editor: Editor, zoom: number) {
  const [layout, setLayout] = useState<{
    container: HTMLElement;
    top: number;
    left: number;
    width: number;
    pages: number;
    pageHeight: number;
    topPadding: number;
    bottomPadding: number;
    repeatedTopPadding: number;
    scale: number;
  } | null>(null);

  useEffect(() => {
    if (editor.isDestroyed) return undefined;
    const paper = editor.view.dom;
    const container = paper.parentElement;
    if (!container) return undefined;

    const measure = () => {
      const rect = paper.getBoundingClientRect();
      const frame = container.getBoundingClientRect();
      const styles = getComputedStyle(paper);
      const pageHeight = parseFloat(styles.getPropertyValue('--document-page-height'));
      const scale = rect.width / parseFloat(styles.width);
      if (!pageHeight || !Number.isFinite(scale) || scale <= 0) return;
      const next = {
        container,
        top: rect.top - frame.top + container.scrollTop - container.clientTop,
        left: rect.left - frame.left + container.scrollLeft - container.clientLeft,
        width: rect.width,
        pages: Number(styles.getPropertyValue('--document-page-count')) || 1,
        pageHeight,
        topPadding: parseFloat(styles.paddingTop),
        bottomPadding: parseFloat(styles.paddingBottom),
        repeatedTopPadding: Math.max(
          parseFloat(styles.getPropertyValue('--document-page-top-margin')) || 0,
          parseFloat(styles.getPropertyValue('--document-repeated-header-height')) || 0
        ),
        scale,
      };
      setLayout((previous) =>
        previous &&
        previous.container === next.container &&
        previous.top === next.top &&
        previous.left === next.left &&
        previous.width === next.width &&
        previous.pages === next.pages &&
        previous.topPadding === next.topPadding &&
        previous.bottomPadding === next.bottomPadding &&
        previous.repeatedTopPadding === next.repeatedTopPadding &&
        previous.scale === next.scale &&
        previous.pageHeight === next.pageHeight
          ? previous
          : next
      );
    };
    const frame = requestAnimationFrame(measure);
    const resize = new ResizeObserver(measure);
    const pagination = new MutationObserver(measure);
    resize.observe(paper);
    resize.observe(container);
    pagination.observe(paper, { attributes: true, attributeFilter: ['style'] });
    if (container.parentElement) pagination.observe(container.parentElement, { attributes: true });
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      pagination.disconnect();
    };
  }, [editor, zoom]);

  return layout;
}
