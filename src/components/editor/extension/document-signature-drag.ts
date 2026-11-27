import type { EditorView } from '@tiptap/pm/view';
import type { DocumentElectronicSignatures } from 'src/lib/document-electronic-signatures';

import { Extension } from '@tiptap/react';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { Plugin, PluginKey, NodeSelection } from '@tiptap/pm/state';

import { formatElectronicSignatureDate } from 'src/lib/document-electronic-signatures';
import { readDocumentBlockKey, readDocumentSignatureSlot, DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER } from 'src/lib/document-signature-slot';

export const DOCUMENT_SIGNATURE_ACTION_EVENT = 'document-signature-actions';

export type DocumentSignatureActionTarget = {
  anchor: HTMLElement;
  getPos: () => number | undefined;
  slot: string;
  kind: 'signature' | 'directive';
};

export const DOCUMENT_SIGNATURE_CONTROLS_CLASS = 'document-signature-controls';
export const DOCUMENT_SIGNATURE_HANDLE_CLASS = 'document-signature-drag-handle';

export const documentSignatureDisplayKey = new PluginKey<DocumentElectronicSignatures>(
  'documentSignatureDisplay'
);
export const DOCUMENT_SIGNATURE_PREVIEW_ANCHOR_CLASS = 'document-signature-preview-anchor';
export const DOCUMENT_SIGNATURE_PREVIEW_CLASS = 'document-signature-preview';
export const DOCUMENT_SIGNATURE_DATE_CLASS = 'document-signature-date';

const PX_PER_CM = 96 / 2.54;
const CENTER_SNAP_DISTANCE_PX = 8;

const DRAG_DROP_ICON =
  'M16 13l6.96 4.06-2.97.85 2.13 3.68-1.74 1-2.12-3.68-2.22 2.15L16 13zM14 6h2v2h5a1 1 0 0 1 1 1v4h-2v-3H10v10h4v2H9a1 1 0 0 1-1-1v-5H6v-2h2V9a1 1 0 0 1 1-1h5V6zM2 14h2v2H2zm0-4h2v2H2zm0-4h2v2H2zm0-4h2v2H2zm4 0h2v2H6zm4 0h2v2h-2zm4 0h2v2h-2z';

const MORE_ICON =
  'M12 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm0 7.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm0 7.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z';

function createControlIcon(document: Document, shape: string) {
  const namespace = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(namespace, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('width', '16');
  icon.setAttribute('height', '16');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('fill', 'currentColor');
  const path = document.createElementNS(namespace, 'path');
  path.setAttribute('d', shape);
  icon.append(path);
  return icon;
}

function getPlacement(
  view: EditorView,
  source: number,
  clientX: number,
  clientY: number,
  snapToCenter = false
) {
  const node = view.state.doc.nodeAt(source);
  const block = view.nodeDOM(source);
  if (
    !view.editable ||
    !node ||
    !readDocumentBlockKey(node.attrs) ||
    !(block instanceof HTMLElement)
  )
    return undefined;

  const paper = view.dom.getBoundingClientRect();
  const css = getComputedStyle(view.dom);
  const width = parseFloat(css.width);
  const scale = paper.width / width;
  const pageHeight = parseFloat(css.getPropertyValue('--document-page-height'));
  const gap = parseFloat(css.getPropertyValue('--document-page-gap'));
  const pageCount = Number(css.getPropertyValue('--document-page-count')) || 1;
  if (!Number.isFinite(scale) || scale <= 0 || !pageHeight || !Number.isFinite(gap))
    return undefined;

  const period = pageHeight + gap;
  const yInDocument = Math.max(0, (clientY - paper.top) / scale);
  const pageIndex = Math.min(pageCount - 1, Math.floor(yInDocument / period));
  const bounds = block.getBoundingClientRect();
  const blockWidth = Math.min(width, bounds.width / scale);
  const blockHeight = bounds.height / scale;
  const maxX = Math.max(0, width - blockWidth);
  const maxY = Math.max(0, pageHeight - Math.max(blockHeight, 2.5 * PX_PER_CM));
  const rawX = Math.max(0, Math.min(maxX, (clientX - paper.left) / scale));
  const rawY = Math.max(0, Math.min(maxY, yInDocument - pageIndex * period));
  const centerX = (width - blockWidth) / 2;
  const centerY = (pageHeight - blockHeight) / 2;
  const centeredX = snapToCenter && Math.abs(rawX - centerX) * scale <= CENTER_SNAP_DISTANCE_PX;
  const centeredY =
    snapToCenter &&
    centerY >= 0 &&
    centerY <= maxY &&
    Math.abs(rawY - centerY) * scale <= CENTER_SNAP_DISTANCE_PX;
  const x = centeredX ? centerX : rawX;
  const y = centeredY ? centerY : rawY;
  const position = `${pageIndex + 1}:${(x / PX_PER_CM).toFixed(2)}:${(y / PX_PER_CM).toFixed(2)}:${(blockWidth / PX_PER_CM).toFixed(2)}`;

  return {
    node,
    position,
    paper,
    scale,
    pageTop: pageIndex * period,
    pageHeight,
    x,
    y,
    centeredX,
    centeredY,
  };
}

function placeBlock(
  view: EditorView,
  source: number,
  clientX: number,
  clientY: number,
  snapToCenter = false
) {
  const placement = getPlacement(view, source, clientX, clientY, snapToCenter);
  if (!placement) return;
  const { node, position } = placement;
  const transaction = view.state.tr.setNodeMarkup(source, undefined, {
    ...node.attrs,
    signaturePosition: position,
  });
  transaction.setSelection(NodeSelection.create(transaction.doc, source));
  view.dispatch(transaction);
}

export const DocumentSignatureDrag = Extension.create({
  name: 'documentSignatureDrag',
  addProseMirrorPlugins() {
    let activeDrag: {
      getPos: () => number | undefined;
      slot: string;
      offsetX: number;
      offsetY: number;
    } | null = null;

    let guide: HTMLDivElement | null = null;

    function clearGuide() {
      guide?.remove();
      guide = null;
    }

    function showGuide(view: EditorView, placement: NonNullable<ReturnType<typeof getPlacement>>) {
      const { paper, scale, pageTop, pageHeight, x, y, centeredX, centeredY } = placement;
      const top = paper.top + pageTop * scale;
      const height = pageHeight * scale;
      const viewport = view.dom.parentElement?.getBoundingClientRect();
      if (!guide) {
        const document = view.dom.ownerDocument;
        guide = document.createElement('div');
        guide.dataset.documentSignatureGuide = 'true';
        guide.setAttribute('aria-hidden', 'true');
        Object.assign(guide.style, { position: 'fixed', zIndex: '1500', pointerEvents: 'none' });
        document.body.append(guide);
      }
      const lines = [
        {
          image: 'linear-gradient(#377dff, #377dff)',
          size: '1px 100%',
          position: `${x * scale}px 0`,
        },
        {
          image: 'linear-gradient(#377dff, #377dff)',
          size: '100% 1px',
          position: `0 ${y * scale}px`,
        },
      ];
      if (centeredX) {
        lines.unshift({
          image: 'repeating-linear-gradient(to bottom, #8d36dd 0 5px, transparent 5px 9px)',
          size: '2px 100%',
          position: `${paper.width / 2}px 0`,
        });
      }
      if (centeredY) {
        lines.unshift({
          image: 'repeating-linear-gradient(to right, #8d36dd 0 5px, transparent 5px 9px)',
          size: '100% 2px',
          position: `0 ${height / 2}px`,
        });
      }
      Object.assign(guide.style, {
        top: `${top}px`,
        left: `${paper.left}px`,
        width: `${paper.width}px`,
        height: `${height}px`,
        clipPath: viewport
          ? `inset(${Math.max(0, viewport.top - top)}px ${Math.max(0, paper.right - viewport.right)}px ${Math.max(0, top + height - viewport.bottom)}px ${Math.max(0, viewport.left - paper.left)}px)`
          : 'none',
        backgroundImage: lines.map((line) => line.image).join(', '),
        backgroundSize: lines.map((line) => line.size).join(', '),
        backgroundPosition: lines.map((line) => line.position).join(', '),
        backgroundRepeat: 'no-repeat',
      });
    }

    return [
      new Plugin<DocumentElectronicSignatures>({
        key: documentSignatureDisplayKey,
        state: {
          init: () => ({}),
          apply: (transaction, previous) =>
            transaction.getMeta(documentSignatureDisplayKey) ?? previous,
        },
        view: () => ({ destroy: clearGuide }),
        props: {
          decorations(state) {
            const widgets: Decoration[] = [];
            const signatures = documentSignatureDisplayKey.getState(state) ?? {};
            state.doc.descendants((node, position, parent) => {
              const slot = readDocumentBlockKey(node.attrs);
              if (!slot) return true;
              const isSignature = Boolean(readDocumentSignatureSlot(node.attrs.signatureSlot));
              if (parent !== state.doc && !isSignature) return false;
              const kind = isSignature ? 'signature' : 'directive';
              const blockLabel = isSignature ? 'บล็อกลงนาม' : 'บล็อกเกษียน';
              const signature = isSignature ? signatures[slot] : undefined;
              if (isSignature) {
                let leadingBreaks = 0;
                let lineStart = 0;
                let lineText = '';
                let signatureLine: number | undefined;
                node.forEach((child, offset) => {
                  if (signatureLine !== undefined) return;
                  if (child.type.name === 'hardBreak') {
                    if (offset === leadingBreaks) leadingBreaks += child.nodeSize;
                    lineStart = offset + child.nodeSize;
                    lineText = '';
                    return;
                  }
                  lineText += child.textContent;
                  if (lineText.trimStart().startsWith('ลงชื่อ')) signatureLine = lineStart;
                });
                widgets.push(
                  Decoration.widget(
                    position + 1 + (signatureLine ?? leadingBreaks),
                    (view) => {
                      const document = view.dom.ownerDocument;
                      const anchor = document.createElement('span');
                      anchor.className = DOCUMENT_SIGNATURE_PREVIEW_ANCHOR_CLASS;
                      const preview = document.createElement('span');
                      preview.className = DOCUMENT_SIGNATURE_PREVIEW_CLASS;
                      if (signature) {
                        const image = document.createElement('img');
                        image.src = signature.image;
                        image.alt = 'ลายเซ็น';
                        preview.append(image);
                      } else {
                        preview.textContent = 'รอลงนาม';
                      }
                      anchor.append(preview);
                      return anchor;
                    },
                    {
                      key: `signature-preview-${slot}-${signature?.signedAt ?? 'pending'}`,
                      side: -1,
                      stopEvent: () => true,
                    }
                  )
                );
                if (signature) {
                  widgets.push(
                    Decoration.widget(
                      position + node.nodeSize - 1,
                      (view) => {
                        const date = view.dom.ownerDocument.createElement('span');
                        date.className = DOCUMENT_SIGNATURE_DATE_CLASS;
                        date.textContent = formatElectronicSignatureDate(signature.signedAt);
                        return date;
                      },
                      {
                        key: `signature-date-${slot}-${signature.signedAt}`,
                        side: 1,
                        stopEvent: () => true,
                      }
                    )
                  );
                }
              }
              widgets.push(
                Decoration.widget(
                  position + 1,
                  (view, getPos) => {
                    const document = view.dom.ownerDocument;
                    const controls = document.createElement('span');
                    controls.className = DOCUMENT_SIGNATURE_CONTROLS_CLASS;

                    const handle = document.createElement('button');
                    handle.type = 'button';
                    handle.className = DOCUMENT_SIGNATURE_HANDLE_CLASS;
                    handle.draggable = true;
                    handle.append(createControlIcon(document, DRAG_DROP_ICON));
                    handle.setAttribute(
                      'aria-label',
                      `ลากเพื่อวาง${blockLabel}บนหน้ากระดาษ หรือใช้ปุ่มลูกศร`
                    );
                    handle.addEventListener('dragstart', (event) => {
                      event.stopPropagation();
                      const source = getPos();
                      const block = source === undefined ? null : view.nodeDOM(source - 1);
                      if (
                        !view.editable ||
                        !event.dataTransfer ||
                        !(block instanceof HTMLElement)
                      ) {
                        event.preventDefault();
                        return;
                      }
                      const bounds = block.getBoundingClientRect();
                      activeDrag = {
                        getPos,
                        slot,
                        offsetX: event.clientX - bounds.left,
                        offsetY: event.clientY - bounds.top,
                      };
                      event.dataTransfer.setData('application/x-document-signature-block', slot);
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setDragImage(
                        block,
                        activeDrag.offsetX,
                        activeDrag.offsetY
                      );
                    });
                    handle.addEventListener('dragend', () => {
                      clearGuide();
                      activeDrag = null;
                    });
                    handle.addEventListener('keydown', (event) => {
                      const source = getPos();
                      if (source === undefined || !/^Arrow(?:Up|Down|Left|Right)$/.test(event.key))
                        return;
                      const block = view.nodeDOM(source - 1);
                      if (!(block instanceof HTMLElement)) return;
                      const bounds = block.getBoundingClientRect();
                      const delta = event.shiftKey ? 24 : 8;
                      const x =
                        event.key === 'ArrowLeft' ? -delta : event.key === 'ArrowRight' ? delta : 0;
                      const y =
                        event.key === 'ArrowUp' ? -delta : event.key === 'ArrowDown' ? delta : 0;
                      event.preventDefault();
                      placeBlock(view, source - 1, bounds.left + x, bounds.top + y);
                    });
                    const actions = document.createElement('button');
                    actions.type = 'button';
                    actions.append(createControlIcon(document, MORE_ICON));
                    actions.setAttribute('aria-label', `ตัวเลือก${blockLabel}`);
                    actions.setAttribute('aria-haspopup', 'menu');
                    actions.addEventListener('click', () => {
                      if (!view.editable) return;
                      view.dom.dispatchEvent(
                        new CustomEvent<DocumentSignatureActionTarget>(
                          DOCUMENT_SIGNATURE_ACTION_EVENT,
                          { detail: { anchor: actions, getPos, slot, kind } }
                        )
                      );
                    });

                    if (parent === state.doc) controls.append(handle);
                    controls.append(actions);
                    return controls;
                  },
                  { key: `signature-drag-${slot}`, side: -1, stopEvent: () => true }
                )
              );
              return false;
            });
            state.doc.descendants((node, position) => {
              if (node.type.name !== 'paragraph') return true;
              if (node.textContent.trim() === DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER) {
                widgets.push(Decoration.widget(position + 1, (view) => {
                  const preview = view.dom.ownerDocument.createElement('span');
                  preview.className = DOCUMENT_SIGNATURE_PREVIEW_CLASS;
                  preview.style.position = 'static';
                  preview.textContent = 'ตำแหน่งลงนาม';
                  return preview;
                }, { key: 'memo-signature-placeholder', side: -1 }));
              }
              return false;
            });
            return DecorationSet.create(state.doc, widgets);
          },
          handleDOMEvents: {
            dragover(view, event) {
              if (!activeDrag || !view.editable || !event.dataTransfer) return false;
              event.preventDefault();
              // The signature guide supplies the drop indicator for this drag.
              event.stopImmediatePropagation();
              event.dataTransfer.dropEffect = 'move';
              const source = activeDrag.getPos();
              const placement =
                source === undefined
                  ? undefined
                  : getPlacement(
                      view,
                      source - 1,
                      event.clientX - activeDrag.offsetX,
                      event.clientY - activeDrag.offsetY,
                      true
                    );
              if (placement) showGuide(view, placement);
              else clearGuide();
              return true;
            },
            dragleave(view, event) {
              if (
                activeDrag &&
                !(event.relatedTarget instanceof Node && view.dom.contains(event.relatedTarget))
              ) {
                clearGuide();
              }
              return false;
            },
            drop(view, event) {
              if (!activeDrag || !view.editable) return false;
              const { slot, getPos, offsetX, offsetY } = activeDrag;
              activeDrag = null;
              clearGuide();
              event.preventDefault();
              const source = getPos();
              if (
                source === undefined ||
                readDocumentBlockKey(view.state.doc.nodeAt(source - 1)?.attrs) !== slot
              )
                return true;
              placeBlock(view, source - 1, event.clientX - offsetX, event.clientY - offsetY, true);
              return true;
            },
          },
        },
      }),
    ];
  },
});
