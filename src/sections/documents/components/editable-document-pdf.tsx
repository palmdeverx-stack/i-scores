import type { TextProps } from '@react-pdf/renderer';
import type { DefaultTreeAdapterTypes } from 'parse5';
import type { ReactNode, PropsWithChildren } from 'react';
import type { DocumentContent } from '../document-content';
import type { SchoolDocumentTemplate } from '../document-catalog';
import type { DocumentBulletStyle } from 'src/lib/document-bullets';
import type { DocumentTableCellFormat } from 'src/lib/document-table';

import { Children } from 'react';
import { parseFragment, defaultTreeAdapter as tree } from 'parse5';
import {
  Svg,
  Page,
  Path,
  Font,
  Link,
  View,
  Image,
  Document,
  StyleSheet,
  Text as PdfText,
} from '@react-pdf/renderer';

import { splitDocumentPageNodes } from 'src/lib/document-page-sections';
import { applyIssuedNumberToHtml } from 'src/lib/document-number-field';
import { mapMemoPageLabels, stripEmptyMemoLabels } from 'src/lib/document-memo-labels';
import {
  splitDocumentSignatureLines,
  readDocumentElectronicSignatures,
} from 'src/lib/document-electronic-signatures';
import {
  readDocumentBulletStyle,
  DOCUMENT_BULLET_ATTRIBUTE,
  DOCUMENT_BULLET_MARKER_PATHS,
} from 'src/lib/document-bullets';
import {
  DOCUMENT_OBEC_LOGO_ALT,
  readDocumentImageSource,
  DOCUMENT_SCHOOL_LOGO_ALT,
  DOCUMENT_GARUDA_IMAGE_ALT,
  readDocumentImageDimension,
  DIRECTIVE_SIGNATURE_IMAGE_ALT,
} from 'src/lib/document-image';
import {
  isDocumentLink,
  PROPOSAL_BLOCK_ID,
  isProposalSignatureLine,
  readDirectiveLineAlignment,
  readDirectiveTextTransform,
  INCOMING_DIRECTIVE_FONT_SIZE,
  DIRECTIVE_LINE_ALIGNMENT_ATTRIBUTE,
} from 'src/lib/document-directive-block';
import {
  readTableEdge,
  readTableSpan,
  readTableRowHeight,
  readTableCellFormat,
  readTableColumnWidths,
  DOCUMENT_TABLE_EDGE_ATTRIBUTES,
  DOCUMENT_TABLE_CELL_ATTRIBUTES,
  DOCUMENT_TABLE_ROW_HEIGHT_ATTRIBUTE,
} from 'src/lib/document-table';
import {
  toThaiDigits,
  readDocumentListGap,
  readDocumentNumbering,
  readDocumentListIndent,
  formatDocumentListNumber,
  DOCUMENT_LIST_GAP_ATTRIBUTE,
  DOCUMENT_NUMBERING_ATTRIBUTE,
  DOCUMENT_LIST_INDENT_ATTRIBUTE,
} from 'src/lib/document-numbering';
import {
  readDocumentSignatureSlot,
  readDocumentDirectiveBlock,
  readDocumentSignaturePosition,
  DOCUMENT_SIGNATURE_LINE_HEIGHT,
  DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE,
  DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE,
  DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE,
} from 'src/lib/document-signature-slot';
import {
  CSS_PX_TO_POINTS,
  DOCUMENT_FONT_FACES,
  DOCUMENT_TAB_WIDTH_CM,
  DOCUMENT_FONT_WEIGHTS,
  readDocumentTextStyles,
  DOCUMENT_FONT_FAMILIES,
  DOCUMENT_TAB_ATTRIBUTE,
  DOCUMENT_PARAGRAPH_FLAGS,
  DEFAULT_DOCUMENT_FONT_SIZE,
  DOCUMENT_HEADING_FONT_SIZES,
  DEFAULT_DOCUMENT_FONT_FAMILY,
  DEFAULT_DOCUMENT_LINE_HEIGHT,
  DEFAULT_DOCUMENT_PARAGRAPH_AFTER,
} from 'src/lib/document-text-format';
import {
  CM_TO_POINTS,
  hasDocumentHeader,
  DOCUMENT_MARGINS_CM,
  DOCUMENT_PAPER_SIZES,
  getDocumentHeaderHtml,
  getDocumentPageNumber,
  getLegacyHeaderPageNumber,
  DOCUMENT_HEADER_BOTTOM_PX,
  DOCUMENT_HEADER_MAX_LINES,
  DOCUMENT_HEADER_LINE_HEIGHT,
  DOCUMENT_PAGE_DEFAULT_TOP_CM,
  getDocumentHeaderDisplayText,
  DOCUMENT_HEADER_MIN_HEIGHT_CM,
  DOCUMENT_HEADER_DEFAULT_TOP_CM,
  DOCUMENT_FOOTER_NUMBER_SPACE_PX,
  resolveDocumentHeaderPageNumbers,
  resolveDocumentHorizontalMargins,
} from 'src/lib/document-paper';

for (const family of DOCUMENT_FONT_FAMILIES) {
  const { file, weights } = DOCUMENT_FONT_FACES[family];
  const italicFamily = family === 'LINE Seed Sans TH' ? 'Sarabun' : file;

  Font.register({
    family,
    fonts: weights.flatMap((fontWeight) => {
      const face = DOCUMENT_FONT_WEIGHTS[fontWeight].file;
      return [
        { src: `/fonts/${file}-${face}.ttf`, fontWeight },
        {
          src: `/fonts/${italicFamily}-${fontWeight === 400 ? '' : face}Italic.ttf`,
          fontWeight,
          fontStyle: 'italic' as const,
        },
      ];
    }),
  });
}

type RichNode = DefaultTreeAdapterTypes.ChildNode;

function documentNodeText(node: RichNode): string {
  if (tree.isTextNode(node)) return node.value;
  if (!tree.isElementNode(node)) return '';
  if (node.tagName === 'br') return '\n';
  return node.childNodes.map(documentNodeText).join('');
}

function inlineFontSize(node: RichNode): number {
  if (!tree.isElementNode(node)) return 0;
  const { fontSize } = readDocumentTextStyles(
    node.attrs.find(({ name }) => name === 'style')?.value
  );
  return node.childNodes.reduce(
    (size, child) => Math.max(size, inlineFontSize(child)),
    fontSize ?? 0
  );
}

function renderInline(node: RichNode, key: number, omitSignatureDots = false): ReactNode {
  if (tree.isTextNode(node)) {
    const text = tree.getTextNodeContent(node);
    return omitSignatureDots ? text.replace(/\s*\.+\s*$/, '') : text;
  }
  if (!tree.isElementNode(node)) return null;

  const tag = tree.getTagName(node);
  if (tag === 'br') return '\n';
  if (
    tag === 'span' &&
    tree
      .getAttrList(node)
      .some(({ name, value }) => name === DOCUMENT_TAB_ATTRIBUTE && value === 'true')
  ) {
    const fontSize = DEFAULT_DOCUMENT_FONT_SIZE * CSS_PX_TO_POINTS;
    return (
      <Text
        key={key}
        style={{
          fontFamily: 'LINE Seed Sans TH',
          fontSize,
          fontWeight: 400,
          fontStyle: 'normal',
          letterSpacing: (DOCUMENT_TAB_WIDTH_CM * CM_TO_POINTS - fontSize) / 2,
        }}
      >
        {'\u2002\u2002'}
      </Text>
    );
  }

  const children = tree.getChildNodes(node).map((child, index) =>
    renderInline(child, index, omitSignatureDots)
  );
  const rawStyle = tree.getAttrList(node).find((attr) => attr.name === 'style')?.value;
  const { fontSize, color, backgroundColor, fontFamily, fontWeight } =
    readDocumentTextStyles(rawStyle);
  const textTransform = readDirectiveTextTransform(rawStyle);
  const style: TextProps['style'] = {
    ...(textTransform && { textTransform }),
    ...(fontFamily && { fontFamily }),
    ...(fontWeight && { fontWeight }),
    ...(fontSize && { fontSize: fontSize * CSS_PX_TO_POINTS }),
    ...(color && { color }),
    ...(backgroundColor && { backgroundColor }),
    ...((tag === 'b' || tag === 'strong') && { fontWeight: 700 }),
    ...((tag === 'i' || tag === 'em') && { fontStyle: 'italic' as const }),
    ...(tag === 'u' && { textDecoration: 'underline' as const }),
    ...(tag === 's' && { textDecoration: 'line-through' as const }),
  };
  const href =
    tag === 'a' ? tree.getAttrList(node).find(({ name }) => name === 'href')?.value : undefined;
  if (href && isDocumentLink(href)) {
    return (
      <Link key={key} src={href} style={style}>
        {children}
      </Link>
    );
  }
  return (
    <Text key={key} style={style}>
      {children}
    </Text>
  );
}

function renderBlock(
  node: RichNode,
  key: number,
  availableWidth: number,
  pagePadding = { left: 0, right: 0 },
  defaultAlignment: NonNullable<DocumentContent['pageHeader']>['alignment'] = 'left',
  bulletContext?: { style: DocumentBulletStyle; depth: number },
  cellBoundary?: { first: boolean; last: boolean },
  renderCellBlock?: (
    node: RichNode,
    index: number,
    width: number,
    boundary: { first: boolean; last: boolean }
  ) => ReactNode
): ReactNode {
  if (tree.isTextNode(node)) {
    const content = tree.getTextNodeContent(node);
    return content.trim() ? (
      <Text key={key} style={styles.richBody}>
        {content}
      </Text>
    ) : null;
  }
  if (!tree.isElementNode(node)) return null;

  const tag = tree.getTagName(node);
  const children = tree.getChildNodes(node);
  const attrs = tree.getAttrList(node);
  if (tag === 'img') {
    const src = readDocumentImageSource(attrs.find(({ name }) => name === 'src')?.value);
    const width = readDocumentImageDimension(attrs.find(({ name }) => name === 'width')?.value);
    const height = readDocumentImageDimension(attrs.find(({ name }) => name === 'height')?.value);
    if (!src || !width || !height) return null;
    const scale = Math.min(CSS_PX_TO_POINTS, availableWidth / width, 320 / height);
    const alt = attrs.find(({ name }) => name === 'alt')?.value;
    const centered =
      alt === DOCUMENT_SCHOOL_LOGO_ALT ||
      alt === DOCUMENT_OBEC_LOGO_ALT ||
      alt === DOCUMENT_GARUDA_IMAGE_ALT ||
      alt?.startsWith(`${DOCUMENT_GARUDA_IMAGE_ALT} `);
    return (
      <Image
        key={key}
        src={src}
        style={{
          width: width * scale,
          height: height * scale,
          alignSelf: centered ? 'center' : undefined,
          marginBottom: cellBoundary?.last
            ? 0
            : DEFAULT_DOCUMENT_FONT_SIZE * 1.25 * CSS_PX_TO_POINTS,
        }}
      />
    );
  }
  if (tag === 'table') {
    const rows = children
      .filter(tree.isElementNode)
      .flatMap((section) =>
        tree.getTagName(section) === 'tr'
          ? [section]
          : tree.getChildNodes(section).filter(tree.isElementNode)
      )
      .filter((row) => tree.getTagName(row) === 'tr');

    type Cell = {
      element: DefaultTreeAdapterTypes.Element;
      row: number;
      column: number;
      colspan: number;
      rowspan: number;
    };
    const grid: Cell[][] = rows.map(() => []);
    const columnWidths: number[] = [];
    rows.forEach((row, rowIndex) => {
      let columnIndex = 0;
      for (const element of tree.getChildNodes(row).filter(tree.isElementNode)) {
        const attribute = (name: string) =>
          tree.getAttrList(element).find((item) => item.name === name)?.value;
        while (grid[rowIndex][columnIndex]) columnIndex += 1;
        if (columnIndex >= 50) break;
        const colspan = Math.min(readTableSpan(attribute('colspan')), 50 - columnIndex);
        const rowspan = Math.min(readTableSpan(attribute('rowspan')), rows.length - rowIndex);
        const widths = readTableColumnWidths(attribute('colwidth'));
        const cell = { element, row: rowIndex, column: columnIndex, colspan, rowspan };
        for (let x = 0; x < colspan; x += 1) {
          if (widths[x]) columnWidths[columnIndex + x] = widths[x] * CSS_PX_TO_POINTS;
          for (let y = 0; y < rowspan; y += 1) {
            grid[rowIndex + y][columnIndex + x] = cell;
          }
        }
        columnIndex += colspan;
      }
    });

    const edge = (side: keyof typeof DOCUMENT_TABLE_EDGE_ATTRIBUTES) =>
      readTableEdge(
        attrs.find((attr) => attr.name === DOCUMENT_TABLE_EDGE_ATTRIBUTES[side])?.value
      ) * CSS_PX_TO_POINTS;
    const minimumWidth = Math.max(1, Math.min(72, availableWidth));
    const left = Math.max(
      -pagePadding.left,
      Math.min(edge('left'), availableWidth + pagePadding.right - minimumWidth)
    );
    const right = Math.max(
      -pagePadding.right,
      Math.min(edge('right'), availableWidth - left - minimumWidth)
    );
    const tableWidth = Math.max(minimumWidth, availableWidth - left - right);
    const count = Math.max(1, ...grid.map((row) => row.length));
    const widths = Array.from({ length: count }, (_, index) => columnWidths[index] ?? 0);
    const specified = widths.reduce((sum, width) => sum + width, 0);
    const flexible = widths.filter((width) => !width).length;
    const flexibleWidth =
      flexible && tableWidth > specified + flexible * 18 ? (tableWidth - specified) / flexible : 18;
    const total = specified + flexible * flexibleWidth;

    return (
      <View
        key={key}
        style={{
          marginBottom: cellBoundary?.last ? 0 : 16 * CSS_PX_TO_POINTS,
          marginLeft: left,
          width: tableWidth,
        }}
      >
        {grid.map((row, rowIndex) => (
          <View
            key={rowIndex}
            wrap={false}
            style={{
              flexDirection: 'row',
              minHeight:
                (readTableRowHeight(
                  tree
                    .getAttrList(rows[rowIndex])
                    .find((attr) => attr.name === DOCUMENT_TABLE_ROW_HEIGHT_ATTRIBUTE)?.value
                ) ?? 32) * CSS_PX_TO_POINTS,
            }}
          >
            {row
              .filter((cell, column) => cell && cell.column === column)
              .map((cell) => {
                const first = rowIndex === cell.row;
                const last = rowIndex === cell.row + cell.rowspan - 1;
                const weight = widths
                  .slice(cell.column, cell.column + cell.colspan)
                  .reduce((sum, width) => sum + (width || flexibleWidth), 0);
                const cellWidth = (weight / total) * tableWidth;
                const cellAttrs = tree.getAttrList(cell.element);
                const format = (name: DocumentTableCellFormat) =>
                  readTableCellFormat(
                    name,
                    cellAttrs.find((attr) => attr.name === DOCUMENT_TABLE_CELL_ATTRIBUTES[name])
                      ?.value
                  );
                const width = format('cellBorderWidth');
                const stroke = typeof width === 'number' ? width * CSS_PX_TO_POINTS : 0.5;
                const borderStyle = format('cellBorderStyle');
                const verticalAlign = format('cellVerticalAlign');
                const fill = format('cellFill');
                return (
                  <View
                    key={cell.column}
                    style={{
                      width: cellWidth,
                      flexShrink: 0,
                      justifyContent:
                        verticalAlign === 'bottom'
                          ? 'flex-end'
                          : verticalAlign === 'middle'
                            ? 'center'
                            : 'flex-start',
                      ...(fill && { backgroundColor: String(fill) }),
                      ...(!fill &&
                        tree.getTagName(cell.element) === 'th' && { backgroundColor: '#F3F4F6' }),
                    }}
                  >
                    {stroke > 0 && (
                      <View
                        style={{
                          position: 'absolute',
                          top: -stroke / 2,
                          right: -stroke / 2,
                          bottom: -stroke / 2,
                          left: -stroke / 2,
                          zIndex: 1,
                          borderLeftWidth: stroke,
                          borderRightWidth: stroke,
                          borderTopWidth: first ? stroke : 0,
                          borderBottomWidth: last ? stroke : 0,
                          borderColor: String(format('cellBorderColor') ?? '#B8BEC5'),
                          borderStyle:
                            borderStyle === 'dotted' || borderStyle === 'dashed'
                              ? borderStyle
                              : 'solid',
                        }}
                      />
                    )}
                    {first &&
                      tree.getChildNodes(cell.element).map((child, index, blocks) => {
                        const boundary = { first: index === 0, last: index === blocks.length - 1 };
                        return renderCellBlock
                          ? renderCellBlock(child, index, cellWidth, boundary)
                          : renderBlock(
                              child,
                              index,
                              cellWidth,
                              undefined,
                              defaultAlignment,
                              undefined,
                              boundary
                            );
                      })}
                  </View>
                );
              })}
          </View>
        ))}
      </View>
    );
  }
  if (tag === 'ol' || tag === 'ul') {
    const explicitBullet =
      tag === 'ul'
        ? readDocumentBulletStyle(
            attrs.find(({ name }) => name === DOCUMENT_BULLET_ATTRIBUTE)?.value
          )
        : undefined;
    const bullet = explicitBullet ? { style: explicitBullet, depth: 0 } : bulletContext;
    const marker =
      tag === 'ul' && bullet ? bullet.style.markers[Math.min(bullet.depth, 2)] : undefined;
    const start = Number(attrs.find((attr) => attr.name === 'start')?.value ?? 1);
    const numbering = readDocumentNumbering(
      attrs.find((attr) => attr.name === DOCUMENT_NUMBERING_ATTRIBUTE)?.value
    );
    const listIndent =
      tag === 'ol'
        ? readDocumentListIndent(
            attrs.find((attr) => attr.name === DOCUMENT_LIST_INDENT_ATTRIBUTE)?.value
          )
        : undefined;
    const listGap =
      tag === 'ol'
        ? readDocumentListGap(
            attrs.find((attr) => attr.name === DOCUMENT_LIST_GAP_ATTRIBUTE)?.value
          )
        : undefined;
    return (
      <View
        key={key}
        style={{ marginLeft: 15 + (listIndent ?? 0) * CM_TO_POINTS, marginBottom: 6 }}
      >
        {children.filter(tree.isElementNode).map((item, index) => (
          <View
            key={index}
            style={{ flexDirection: 'row', gap: 6 + (listGap ?? 0) * CM_TO_POINTS }}
          >
            {marker ? (
              <Svg width={9} height={9} viewBox="0 0 10 10" style={{ marginTop: 4, flexShrink: 0 }}>
                <Path d={DOCUMENT_BULLET_MARKER_PATHS[marker]} fill="#111111" fillRule="evenodd" />
              </Svg>
            ) : (
              <Text>
                {tag === 'ol' ? `${formatDocumentListNumber(start + index, numbering)}.` : '•'}
              </Text>
            )}
            <View style={{ flex: 1 }}>
              {tree
                .getChildNodes(item)
                .map((child, childIndex) =>
                  renderBlock(
                    child,
                    childIndex,
                    availableWidth - 28,
                    undefined,
                    defaultAlignment,
                    bullet
                      ? { style: bullet.style, depth: bullet.depth + Number(tag === 'ul') }
                      : undefined
                  )
                )}
            </View>
          </View>
        ))}
      </View>
    );
  }
  if (tag === 'blockquote') {
    return (
      <View key={key} style={{ borderLeft: '1 solid #B8BEC5', paddingLeft: 10 }}>
        {children.map((child, index) => renderBlock(child, index, availableWidth - 10))}
      </View>
    );
  }
  if (tag === 'hr') {
    return <View key={key} style={{ borderBottom: '1 solid #B8BEC5', marginVertical: 8 }} />;
  }

  const {
    fontSize,
    fontFamily,
    fontWeight,
    color,
    backgroundColor,
    textAlign,
    lineHeight,
    marginBefore,
    marginAfter,
  } = readDocumentTextStyles(attrs.find((attr) => attr.name === 'style')?.value);
  const hasFlag = (flag: keyof typeof DOCUMENT_PARAGRAPH_FLAGS) =>
    attrs.some((attr) => attr.name === DOCUMENT_PARAGRAPH_FLAGS[flag] && attr.value === 'true');
  const signatureSlot =
    tag === 'p' &&
    readDocumentSignatureSlot(
      attrs.find(({ name }) => name === DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE)?.value
    );
  const minimumLines = hasFlag('allowOrphans') ? 1 : 2;
  const headingSize = /^h[1-6]$/.test(tag)
    ? DOCUMENT_HEADING_FONT_SIZES[Number(tag[1]) - 1]
    : undefined;
  const baseSize = fontSize ?? headingSize ?? DEFAULT_DOCUMENT_FONT_SIZE;
  const lineSize = children.reduce(
    (size, child) => Math.max(size, inlineFontSize(child)),
    baseSize
  );
  const isProposal = attrs.some(
    ({ name, value }) => name === DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE && value === PROPOSAL_BLOCK_ID
  );
  const lineSpacing =
    lineHeight ??
    (signatureSlot || isProposal ? DOCUMENT_SIGNATURE_LINE_HEIGHT : DEFAULT_DOCUMENT_LINE_HEIGHT);
  const isTextBlock = /^(p|pre|h[1-6])$/.test(tag);
  const plainText = documentNodeText(node).trim();
  const blankParagraph = tag === 'p' && !plainText;
  if (isProposal && /^ลงชื่อ\s+\.{3,}$/.test(plainText)) {
    return (
      <View key={key} wrap={false} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
        <Text
          style={{
            fontSize: baseSize * CSS_PX_TO_POINTS,
            lineHeight: `${lineSpacing * lineSize * CSS_PX_TO_POINTS}pt`,
            ...(fontFamily && { fontFamily }),
            ...(fontWeight && { fontWeight }),
            ...(color && { color }),
          }}
        >
          {children.map((child, index) => renderInline(child, index, true))}
        </Text>
        <View
          style={{
            flexGrow: 1,
            marginBottom: lineSize * CSS_PX_TO_POINTS * 0.22,
            borderBottomWidth: 0.6,
            borderBottomStyle: 'dotted',
            borderBottomColor: color ?? '#1C252E',
          }}
        />
      </View>
    );
  }
  return (
    <Text
      key={key}
      break={hasFlag('pageBreakBefore')}
      wrap={!hasFlag('keepTogether')}
      minPresenceAhead={hasFlag('keepNext') ? 24 : undefined}
      orphans={minimumLines}
      widows={minimumLines}
      style={{
        textAlign: textAlign ?? defaultAlignment,
        lineHeight: `${lineSpacing * lineSize * CSS_PX_TO_POINTS}pt`,
        marginTop: cellBoundary?.first ? 0 : (marginBefore ?? 0) * CSS_PX_TO_POINTS,
        marginBottom: cellBoundary?.last
          ? 0
          : (marginAfter ?? DEFAULT_DOCUMENT_PARAGRAPH_AFTER) * CSS_PX_TO_POINTS,
        fontSize: baseSize * CSS_PX_TO_POINTS,
        ...(fontFamily && { fontFamily }),
        ...(color && { color }),
        ...(backgroundColor && { backgroundColor }),
        ...(fontWeight || headingSize ? { fontWeight: fontWeight ?? 700 } : {}),
      }}
    >
      {blankParagraph && '\u00a0'}
      {isTextBlock ? children.map((child, index) => renderInline(child, index)) : renderInline(node, 0)}
    </Text>
  );
}
function Text({ children, ...props }: PropsWithChildren<TextProps>) {
  return (
    <PdfText
      {...props}
      hyphenationCallback={(word) =>
        Array.from(
          new Intl.Segmenter('th', { granularity: 'word' }).segment(word),
          (part) => part.segment
        )
      }
    >
      {Children.map(children, (child) =>
        typeof child === 'string' ? child.replace(/ำ/g, 'ํา') : child
      )}
    </PdfText>
  );
}
const styles = StyleSheet.create({
  page: {
    fontFamily: DEFAULT_DOCUMENT_FONT_FAMILY,
    fontSize: 14,
    lineHeight: 1.5,
    backgroundColor: '#FFFFFF',
    color: '#111111',
    paddingTop: DOCUMENT_PAGE_DEFAULT_TOP_CM * CM_TO_POINTS,
    paddingBottom: 45,
  },
  paragraph: { textIndent: 35, marginBottom: 10 },
  richBody: { fontSize: DEFAULT_DOCUMENT_FONT_SIZE * CSS_PX_TO_POINTS },
});
function renderDirectiveBlock(
  node: RichNode,
  index: number,
  width: number,
  margins?: { left: number; right: number }
): ReactNode {
  if (
    tree.isElementNode(node) &&
    node.tagName === 'p' &&
    node.attrs.some(({ name }) => name === DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE)
  ) {
    const lineAlignment = (child: RichNode) =>
      tree.isElementNode(child)
        ? readDirectiveLineAlignment(
            child.attrs.find(({ name }) => name === DIRECTIVE_LINE_ALIGNMENT_ATTRIBUTE)?.value
          )
        : undefined;
    const isProposal = node.attrs.some(
      ({ name, value }) => name === DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE && value === PROPOSAL_BLOCK_ID
    );
    if (isProposal || node.childNodes.some(lineAlignment)) {
      const lines: RichNode[][] = [[]];
      for (const child of node.childNodes) {
        if (tree.isElementNode(child) && child.tagName === 'br') lines.push([]);
        else lines[lines.length - 1].push(child);
      }
      function approvalImage(line: RichNode[]): string | undefined {
        const image = line[0];
        if (!isProposal || line.length !== 1 || !tree.isElementNode(image) || image.tagName !== 'img') {
          return undefined;
        }
        if (!image.attrs.some(({ name, value }) => name === 'alt' && value === DIRECTIVE_SIGNATURE_IMAGE_ALT)) {
          return undefined;
        }
        return readDocumentImageSource(image.attrs.find(({ name }) => name === 'src')?.value);
      }
      const baseStyle = node.attrs.find(({ name }) => name === 'style')?.value ?? '';
      return (
        <View key={index} wrap={false}>
          {lines.map((children, line) => {
            const nextLine = lines[line + 1];
            if (nextLine && approvalImage(children) && isProposalSignatureLine(nextLine.map(documentNodeText).join(''))) {
              return null;
            }
            const previousLine = lines[line - 1];
            const signatureImage = previousLine && isProposalSignatureLine(children.map(documentNodeText).join(''))
              ? approvalImage(previousLine)
              : undefined;
            const first = children[0];
            if (children.length === 1 && tree.isElementNode(first) && first.tagName === 'img') {
              return (
                <View key={line} style={{ alignItems: 'center' }}>
                  {renderBlock(first, line, width, margins)}
                </View>
              );
            }
            const alignment = children.map(lineAlignment).find(Boolean);
            const attrs = alignment
              ? [
                  ...node.attrs.filter(({ name }) => name !== 'style'),
                  { name: 'style', value: `${baseStyle};text-align:${alignment}` },
                ]
              : node.attrs;
            const text = renderBlock(
              { ...node, attrs, childNodes: children },
              line,
              width,
              margins,
              undefined,
              undefined,
              isProposal ? { first: true, last: true } : undefined
            );
            if (!signatureImage) return text;
            const imageWidth = Math.min(width, 135);
            const imageHeight = imageWidth * 0.26;
            return (
              <View key={line} style={{ position: 'relative' }}>
                {text}
                <Image
                  src={signatureImage}
                  style={{
                    position: 'absolute',
                    top: -imageHeight + 4,
                    left: (width - imageWidth) / 2,
                    width: imageWidth,
                    height: imageHeight,
                    objectFit: 'contain',
                  }}
                />
              </View>
            );
          })}
        </View>
      );
    }
    const imageIndex = node.childNodes.findIndex(
      (child) =>
        tree.isElementNode(child) &&
        child.tagName === 'img' &&
        child.attrs.some(
          ({ name, value }) => name === 'alt' && value === DIRECTIVE_SIGNATURE_IMAGE_ALT
        )
    );
    if (imageIndex >= 0) {
      const before = node.childNodes.slice(0, imageIndex);
      const after = node.childNodes.slice(imageIndex + 1);
      const last = before.at(-1);
      if (last && tree.isElementNode(last) && last.tagName === 'br') before.pop();
      if (after[0] && tree.isElementNode(after[0]) && after[0].tagName === 'br') after.shift();
      return (
        <View key={index} wrap={false}>
          {renderBlock({ ...node, childNodes: before }, 0, width, margins)}
          <View style={{ alignItems: 'center' }}>
            {renderBlock(node.childNodes[imageIndex], 1, width, margins)}
          </View>
          {after.length > 0 && renderBlock({ ...node, childNodes: after }, 2, width, margins)}
        </View>
      );
    }
  }
  return null;
}

export function DocumentDirectivePdfBlock({ html, width }: { html: string; width: number }) {
  const fragment = parseFragment(html);
  function applyDefaultSize(node: RichNode) {
    if (!tree.isElementNode(node)) return;
    if (node.tagName === 'p') {
      const style = node.attrs.find((attr) => attr.name === 'style');
      const defaultStyle = `font-size:${INCOMING_DIRECTIVE_FONT_SIZE}px;`;
      if (style) style.value = defaultStyle + style.value;
      else node.attrs.push({ name: 'style', value: defaultStyle });
    }
    node.childNodes.forEach(applyDefaultSize);
  }
  fragment.childNodes.forEach(applyDefaultSize);

  return fragment.childNodes.map(
    (node, index) => renderDirectiveBlock(node, index, width) ?? renderBlock(node, index, width)
  );
}

export function EditableDocumentPdf({
  content,
  template,
  title,
}: {
  content: DocumentContent;
  template?: SchoolDocumentTemplate;
  title: string;
}) {
  const documentNumber = toThaiDigits(content.documentNumber.trim());
  const bodyNodes =
    content.bodyHtml === undefined
      ? undefined
      : parseFragment(
          stripEmptyMemoLabels(applyIssuedNumberToHtml(content.bodyHtml, documentNumber))
        ).childNodes;
  const sections = bodyNodes
    ? splitDocumentPageNodes(bodyNodes)
    : [{ orientation: undefined, nodes: undefined }];
  return (
    <Document title={title} author={content.schoolName} language="th">
      {sections.map((section, index) =>
        renderDocumentSection(content, template, section.nodes, section.orientation, index, bodyNodes)
      )}
    </Document>
  );
}

function renderDocumentSection(
  content: DocumentContent,
  template: SchoolDocumentTemplate | undefined,
  bodyNodes: RichNode[] | undefined,
  orientation: DocumentContent['pageOrientation'],
  sectionIndex: number,
  allBodyNodes: RichNode[] | undefined
) {
  const documentNumber = toThaiDigits(content.documentNumber.trim());
  const documentLines =
    bodyNodes?.map(documentNodeText).join('\n') ?? stripEmptyMemoLabels(content.body);
  const isNumberLine = (line: string) => {
    const heading = /^\s*(?:เลขที่(?:หนังสือ|เอกสาร)?|ที่)\s*/u.exec(line);
    if (!heading) return false;
    const value = toThaiDigits(line.slice(heading[0].length));
    return value.startsWith(documentNumber) &&
      (!value[documentNumber.length] || /\s/u.test(value[documentNumber.length]));
  };
  function hasNumberParagraph(node: RichNode): boolean {
    if (!tree.isElementNode(node)) return false;
    return (node.tagName === 'p' && isNumberLine(documentNodeText(node))) ||
      node.childNodes.some(hasNumberParagraph);
  }
  const hasNumberLine = allBodyNodes
    ? allBodyNodes.some(hasNumberParagraph)
    : documentLines.split('\n').some(isNumberLine);

  const margin = content.pageMargin ?? 'template';
  const padding = margin === 'template' ? undefined : DOCUMENT_MARGINS_CM[margin] * CM_TO_POINTS;
  const vertical = content.pageVerticalMargins;
  const topPadding = vertical ? vertical.top * CM_TO_POINTS : (padding ?? styles.page.paddingTop);
  const bottomPadding = vertical
    ? vertical.bottom * CM_TO_POINTS
    : (padding ?? styles.page.paddingBottom);
  const horizontal = resolveDocumentHorizontalMargins(
    margin,
    content.pageHorizontalMargins ?? undefined
  );
  const pageOrientation = orientation ?? content.pageOrientation;
  const landscape = pageOrientation
    ? pageOrientation === 'landscape'
    : template?.paper === 'A4 แนวนอน';
  const size = content.pageSize ?? 'A4';
  const paper = DOCUMENT_PAPER_SIZES[size];
  const paperWidth = landscape ? paper.height : paper.width;
  const paperHeight = landscape ? paper.width : paper.height;
  const positionedBlocks = (allBodyNodes ?? bodyNodes ?? []).flatMap((node, index) => {
    if (!tree.isElementNode(node) || node.tagName !== 'p') return [];
    const attributes = tree.getAttrList(node);
    const slot = readDocumentSignatureSlot(
      attributes.find(({ name }) => name === DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE)?.value
    );
    const position = readDocumentSignaturePosition(
      attributes.find(({ name }) => name === DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE)?.value
    );
    const directive = readDocumentDirectiveBlock(
      attributes.find(({ name }) => name === DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE)?.value
    );
    return (slot || directive) && position
      ? [{ node, index, position, isSignature: Boolean(slot) }]
      : [];
  });
  const positionedNodes = new Set<RichNode>(positionedBlocks.map(({ node }) => node));
  const signatures = readDocumentElectronicSignatures(content.electronicSignatures);

  function renderBodyBlock(
    node: RichNode,
    index: number,
    width: number,
    margins?: { left: number; right: number },
    cellBoundary?: { first: boolean; last: boolean }
  ): ReactNode {
    const directive = renderDirectiveBlock(node, index, width, margins);
    if (directive) return directive;

    const key =
      tree.isElementNode(node) && node.tagName === 'p'
        ? readDocumentSignatureSlot(
            tree.getAttrList(node).find(({ name }) => name === DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE)
              ?.value
          )
        : undefined;
    const signature = key ? signatures[key] : undefined;
    if (!signature || !tree.isElementNode(node)) {
      return renderBlock(
        node,
        index,
        width,
        margins,
        undefined,
        undefined,
        cellBoundary,
        (child, childIndex, cellWidth, boundary) =>
          renderBodyBlock(child, childIndex, cellWidth, undefined, boundary)
      );
    }

    const lines = splitDocumentSignatureLines(node);
    const textNode = { ...node, childNodes: lines.signature };
    const imageWidth = Math.min(135, width);
    return (
      <View key={index} wrap={false}>
        {lines.prefix.length > 0 &&
          renderBlock({ ...node, childNodes: lines.prefix }, -index - 1, width, margins)}
        <Image
          src={signature.image}
          style={{
            alignSelf: 'center',
            width: imageWidth,
            height: imageWidth * 0.26,
            objectFit: 'contain',
          }}
        />
        {renderBlock(textNode, index, width, margins)}
      </View>
    );
  }
  const availableWidth = (paperWidth - horizontal.left - horizontal.right) * CM_TO_POINTS;
  const header = mapMemoPageLabels(content.pageHeader, stripEmptyMemoLabels);
  const headerMargins = resolveDocumentHorizontalMargins('template', header?.horizontalMargins);
  const headerTopPadding = (header?.topMarginCm ?? DOCUMENT_HEADER_DEFAULT_TOP_CM) * CM_TO_POINTS;
  const showHeader = header && hasDocumentHeader(header);
  const pageFooter = mapMemoPageLabels(content.pageFooter, stripEmptyMemoLabels);
  const footer = pageFooter && {
    ...pageFooter,
    showPageNumber: header?.showPageNumber,
    pageNumber: header?.pageNumber,
  };
  const footerMargins = resolveDocumentHorizontalMargins('template', footer?.horizontalMargins);
  const footerWidth = (paperWidth - footerMargins.left - footerMargins.right) * CM_TO_POINTS;
  const showFooter = footer && hasDocumentHeader(footer, 'footer');
  const showFooterNumber = header && getDocumentPageNumber(header, 2, 'footer') !== null;
  const footerLineHeight =
    DEFAULT_DOCUMENT_FONT_SIZE * DOCUMENT_HEADER_LINE_HEIGHT * CSS_PX_TO_POINTS;
  const footerInset =
    footer?.bottomMarginCm === undefined ? bottomPadding : footer.bottomMarginCm * CM_TO_POINTS;
  const footerTopInset = DOCUMENT_HEADER_BOTTOM_PX * CSS_PX_TO_POINTS;
  const footerMaxHeight = DOCUMENT_HEADER_MAX_LINES * footerLineHeight;
  const footerTextHeight = (page: number) => {
    if (!footer) return 0;
    const html = getDocumentHeaderHtml(footer, page);
    const charactersPerLine = Math.max(1, Math.floor(footerWidth / (footerLineHeight * 0.5)));
    const textHeight = (text: string) =>
      text
        .split('\n')
        .reduce(
          (height, line) =>
            height + Math.max(1, Math.ceil(line.length / charactersPerLine)) * footerLineHeight,
          0
        );
    if (!html) {
      const text = getDocumentHeaderDisplayText(footer, page, 'footer');
      return text ? textHeight(text) : 0;
    }
    const nodes = parseFragment(
      resolveDocumentHeaderPageNumbers(html, footer, page, 'footer')
    ).childNodes;
    const blockHeight = nodes.reduce((height, node) => {
      const { fontSize, lineHeight, marginBefore, marginAfter } = tree.isElementNode(node)
        ? readDocumentTextStyles(tree.getAttrList(node).find(({ name }) => name === 'style')?.value)
        : {};
      const lineScale = Math.max(
        1,
        (fontSize ?? DEFAULT_DOCUMENT_FONT_SIZE) / DEFAULT_DOCUMENT_FONT_SIZE
      );
      return (
        height +
        textHeight(documentNodeText(node)) *
          lineScale *
          Math.max(1, (lineHeight ?? DOCUMENT_HEADER_LINE_HEIGHT) / DOCUMENT_HEADER_LINE_HEIGHT) +
        ((marginBefore ?? 0) + (marginAfter ?? DEFAULT_DOCUMENT_PARAGRAPH_AFTER)) * CSS_PX_TO_POINTS
      );
    }, 0);
    const legacyNumber = getLegacyHeaderPageNumber(footer, page, 'footer');
    return blockHeight + (legacyNumber !== null ? footerLineHeight : 0);
  };
  const footerSpace = showFooter
    ? Math.min(footerMaxHeight, Math.max(footerTextHeight(1), footerTextHeight(2))) +
      footerInset +
      footerTopInset
    : showFooterNumber
      ? footerInset + DOCUMENT_FOOTER_NUMBER_SPACE_PX * CSS_PX_TO_POINTS
      : 0;
  return (
      <Page
        key={sectionIndex}
        size={size}
        orientation={landscape ? 'landscape' : 'portrait'}
        style={[
          styles.page,
          {
            backgroundColor: content.pageColor ?? styles.page.backgroundColor,
            paddingTop: showHeader ? 0 : topPadding,
            paddingBottom: Math.max(bottomPadding, footerSpace),
            paddingLeft: horizontal.left * CM_TO_POINTS,
            paddingRight: horizontal.right * CM_TO_POINTS,
          },
        ]}
      >
        {showHeader && (
          <View
            fixed
            style={{
              marginLeft: (headerMargins.left - horizontal.left) * CM_TO_POINTS,
              width: (paperWidth - headerMargins.left - headerMargins.right) * CM_TO_POINTS,
              minHeight: topPadding,
              flexShrink: 0,
            }}
            render={({ pageNumber }) => {
              const html = getDocumentHeaderHtml(header, pageNumber);
              const number = getLegacyHeaderPageNumber(header, pageNumber);
              if (html) {
                const width =
                  (paperWidth - headerMargins.left - headerMargins.right) * CM_TO_POINTS;
                return (
                  <View
                    style={{
                      marginTop: headerTopPadding,
                      maxHeight:
                        DOCUMENT_HEADER_MAX_LINES *
                        DEFAULT_DOCUMENT_FONT_SIZE *
                        DOCUMENT_HEADER_LINE_HEIGHT *
                        CSS_PX_TO_POINTS,
                      overflow: 'hidden',
                      marginBottom: DOCUMENT_HEADER_BOTTOM_PX * CSS_PX_TO_POINTS,
                      minHeight: Math.max(
                        0,
                        DOCUMENT_HEADER_MIN_HEIGHT_CM * CM_TO_POINTS -
                          headerTopPadding -
                          DOCUMENT_HEADER_BOTTOM_PX * CSS_PX_TO_POINTS
                      ),
                    }}
                  >
                    {parseFragment(
                      resolveDocumentHeaderPageNumbers(html, header, pageNumber)
                    ).childNodes.map((node, index) =>
                      renderBlock(
                        node,
                        index,
                        width,
                        {
                          left: headerMargins.left * CM_TO_POINTS,
                          right: headerMargins.right * CM_TO_POINTS,
                        },
                        header.alignment
                      )
                    )}
                    {number !== null && (
                      <Text
                        style={{
                          textAlign: header.alignment ?? 'left',
                          fontSize: DEFAULT_DOCUMENT_FONT_SIZE * CSS_PX_TO_POINTS,
                          lineHeight: DOCUMENT_HEADER_LINE_HEIGHT,
                          flexShrink: 0,
                        }}
                      >
                        {number}
                      </Text>
                    )}
                  </View>
                );
              }
              const text = getDocumentHeaderDisplayText(header, pageNumber);
              return text.trim() ? (
                <Text
                  style={{
                    minHeight: Math.max(
                      0,
                      DOCUMENT_HEADER_MIN_HEIGHT_CM * CM_TO_POINTS -
                        headerTopPadding -
                        DOCUMENT_HEADER_BOTTOM_PX * CSS_PX_TO_POINTS
                    ),
                    marginTop: headerTopPadding,
                    marginBottom: DOCUMENT_HEADER_BOTTOM_PX * CSS_PX_TO_POINTS,
                    fontSize: DEFAULT_DOCUMENT_FONT_SIZE * CSS_PX_TO_POINTS,
                    lineHeight: DOCUMENT_HEADER_LINE_HEIGHT,
                    maxLines: DOCUMENT_HEADER_MAX_LINES,
                    textAlign: header.alignment ?? 'left',
                  }}
                >
                  {text}
                </Text>
              ) : null;
            }}
          />
        )}
        {showFooter && (
          <View
            fixed
            style={{
              position: 'absolute',
              bottom: footerInset,
              left: footerMargins.left * CM_TO_POINTS,
              width: footerWidth,
              maxHeight: Math.min(footerMaxHeight, footerSpace - footerInset - footerTopInset),
              overflow: 'hidden',
            }}
            render={({ pageNumber }) => {
              const html = getDocumentHeaderHtml(footer, pageNumber);
              const number = getLegacyHeaderPageNumber(footer, pageNumber, 'footer');
              const margins = {
                left: footerMargins.left * CM_TO_POINTS,
                right: footerMargins.right * CM_TO_POINTS,
              };
              const text = html
                ? number
                : getDocumentHeaderDisplayText(footer, pageNumber, 'footer');
              return (
                <>
                  {html &&
                    parseFragment(
                      resolveDocumentHeaderPageNumbers(html, footer, pageNumber, 'footer')
                    ).childNodes.map((node, index) =>
                      renderBlock(node, index, footerWidth, margins, footer.alignment)
                    )}
                  {text && (
                    <Text
                      style={{
                        textAlign: footer.alignment ?? 'left',
                        fontSize: DEFAULT_DOCUMENT_FONT_SIZE * CSS_PX_TO_POINTS,
                        lineHeight: DOCUMENT_HEADER_LINE_HEIGHT,
                      }}
                    >
                      {text}
                    </Text>
                  )}
                </>
              );
            }}
          />
        )}
        {!showFooter && showFooterNumber && (
          <View
            fixed
            style={{
              position: 'absolute',
              bottom: footerInset,
              left: headerMargins.left * CM_TO_POINTS,
              right: headerMargins.right * CM_TO_POINTS,
            }}
            render={({ pageNumber }) => {
              const number = getDocumentPageNumber(header, pageNumber, 'footer');
              return number === null ? null : (
                <Text
                  style={{
                    textAlign: 'right',
                    fontSize: DEFAULT_DOCUMENT_FONT_SIZE * CSS_PX_TO_POINTS,
                    lineHeight: DOCUMENT_HEADER_LINE_HEIGHT,
                    flexShrink: 0,
                  }}
                >
                  {number}
                </Text>
              );
            }}
          />
        )}
        {sectionIndex === 0 && documentNumber && !hasNumberLine && (
          <Text style={{ marginBottom: DEFAULT_DOCUMENT_PARAGRAPH_AFTER * CSS_PX_TO_POINTS }}>
            เลขที่ {documentNumber}
          </Text>
        )}
        {positionedBlocks.map(({ node, index, position, isSignature }) => (
          <View
            key={`signature-${index}`}
            fixed
            style={{ position: 'absolute', top: 0, left: 0, width: 0, height: 0, zIndex: 2 }}
            render={({ pageNumber, totalPages }: { pageNumber: number; totalPages?: number }) => {
              const target = Math.min(position.page, totalPages ?? position.page);
              if (pageNumber !== target) return null;
              const longestLine = Math.max(
                ...documentNodeText(node)
                  .split('\n')
                  .map((line) => Array.from(line).length)
              );
              const fallbackWidth =
                (longestLine * DEFAULT_DOCUMENT_FONT_SIZE * CSS_PX_TO_POINTS * 0.58 + 18) /
                CM_TO_POINTS;
              const width = Math.min(paperWidth, position.width ?? fallbackWidth);
              return (
                <View
                  style={{
                    position: 'absolute',
                    top: Math.min(position.y, paperHeight - 2.5) * CM_TO_POINTS,
                    left: Math.min(position.x, paperWidth - width) * CM_TO_POINTS,
                    width: width * CM_TO_POINTS,
                    ...(isSignature && {
                      backgroundColor: content.pageColor ?? styles.page.backgroundColor,
                    }),
                  }}
                >
                  {renderBodyBlock(node, index, width * CM_TO_POINTS)}
                </View>
              );
            }}
          />
        ))}
        {bodyNodes
          ? bodyNodes.map((node, index) =>
              positionedNodes.has(node)
                ? null
                : renderBodyBlock(node, index, availableWidth, {
                    left: horizontal.left * CM_TO_POINTS,
                    right: horizontal.right * CM_TO_POINTS,
                  })
            )
          : content.body
              .split(/\n\s*\n/)
              .filter(Boolean)
              .map((paragraph, index) => (
                <Text key={index} style={styles.paragraph}>
                  {paragraph}
                </Text>
              ))}
      </Page>
  );
}
