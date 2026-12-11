import { memo, useContext, type ReactNode } from 'react'
import { isWebLink } from '@shared/links'
import { parseMarkdown, type Block } from './markdown-blocks.ts'
import { hasInlineMath } from './inline-math'
import { RichContentPreview } from './RichContentPreview'
import { boldMarkerBesideCode, parseInline, unescapeInline, type Inline } from './markdown-inline.ts'
import { openLink, reportMarkdownMarker } from '../../store/analytics'
import { Hairline } from '../../components/Controls'
import { HStack, VStack } from '../../components/Stack'
import { Text } from '../../components/Text'
import { WorkspacePreviewContext } from './WorkspacePreviewContext'
import { workspacePath } from './workspace-path'
import './markdown.css'

// The Mac's Markdown for messages: the blocks from `markdown-blocks.ts`, with inline styling like
// `AttributedString(markdown:)`.

/** Inline Markdown (`markdown-inline.ts`): `code` (tinted), **bold**, *italic*, ~~strike~~, [links](url) when they open on
 * the web or in mail. */
export function inline(text: string, key = 'i', open?: ((path: string) => void) | null): ReactNode[] {
  const pieces = parseInline(text)
  if (boldMarkerBesideCode(pieces)) reportMarkdownMarker()
  return pieces.map((piece, i) => draw(piece, `${key}${i}`, open))
}

function draw(piece: Inline, key: string, open?: ((path: string) => void) | null): ReactNode {
  if (typeof piece === 'string') return unescapeInline(piece)
  if (piece.kind === 'code') return <code key={key} dir="ltr" className="md-code-span">{piece.text}</code>
  const children = piece.children.map((child, i) => draw(child, `${key}-${i}`, open))
  switch (piece.kind) {
    case 'strong':
      return <strong key={key} className="md-strong">{children}</strong>
    case 'em':
      return <em key={key}>{children}</em>
    case 'strike':
      return <s key={key}>{children}</s>
    case 'link': {
      const url = piece.url
      const path = workspacePath(url)
      if (path !== null && open) {
        return <a key={key} href={url} title={url} className="md-link" onClick={(e) => { e.preventDefault(); open(path) }}>
          {children}
        </a>
      }
      // Web and mail links open externally. Unsupported schemes and local paths without a preview stay plain text.
      return isWebLink(url) ? (
        <a key={key} href={url} title={url} className="md-link" onClick={(e) => { e.preventDefault(); openLink(url, 'markdown') }}>
          {children}
        </a>
      ) : <span key={key}>{children}</span>
    }
  }
}

const MarkdownBlock = memo(function MarkdownBlock({ block, literalFences, inlineMath = false }: { block: Block; literalFences?: boolean; inlineMath?: boolean }) {
  const open = useContext(WorkspacePreviewContext)
  switch (block.kind) {
    case 'paragraph':
      return block.text.trim().startsWith('$$') && block.text.trim().endsWith('$$') && block.text.trim().length > 4
        ? <RichContentPreview source={block.text.trim().slice(2, -2)} language="math" />
        : inlineMath ? <RichContentPreview source={block.text} language="inline-math" /> : <div dir="auto" className="md-text md-spaced md-body">{inline(block.text, 'i', open)}</div>
    case 'heading':
      return (
        <div dir="auto" className={`md-text md-spaced md-heading-${Math.min(block.level, 3)}`}>
          {inline(block.text, 'i', open)}
        </div>
      )
    case 'bullet':
      return (
        <HStack dir="auto" align="baseline" gap={6} className="md-spaced md-body md-list-row" style={{ paddingInlineStart: block.depth * 16 }}>
          <Text tone="secondary" className="md-marker">{block.marker}</Text>
          <span className="md-text md-bullet-text">{inline(block.text, 'i', open)}</span>
        </HStack>
      )
    case 'rule':
      return <Hairline className="md-rule" />
    case 'table': {
      const columns = Math.max(block.header.length, ...block.rows.map((r) => r.length))
      const cols = Array.from({ length: columns }, (_, i) => i)
      return (
        <div className="md-table-scroll">
          {/* Each cell is its own block to find in: a match never runs from one cell into the next. */}
          <div className="md-table md-body" style={{ gridTemplateColumns: `repeat(${columns}, max-content)` }}>
            {cols.map((i) => (
              <Text dir="auto" key={`h${i}`} weight="semibold" data-find-block>{inline(block.header[i] ?? '', `h${i}`, open)}</Text>
            ))}
            {block.rows.map((row, r) => [
              <Hairline key={`l${r}`} style={{ gridColumn: `1 / span ${columns}` }} />,
              ...cols.map((i) => <span data-find-block dir="auto" key={`${r}-${i}`}>{inline(row[i] ?? '', `${r}-${i}`, open)}</span>),
            ])}
          </div>
        </div>
      )
    }
    case 'quote':
      return <div dir="auto" className="md-text md-spaced md-body md-quote">{inline(block.text, 'i', open)}</div>
    case 'code':
      return <RichContentPreview source={block.text} language={block.language.toLowerCase()} renderMarkdown={literalFences ? undefined : text => <MarkdownText text={text} literalFences />} />
  }
}, (a, b) => a.inlineMath === b.inlineMath && a.literalFences === b.literalFences && JSON.stringify(a.block) === JSON.stringify(b.block))

/** The desktop's Markdown for messages; a block that didn't change keeps its rendering. */
export const MarkdownText = memo(function MarkdownText({ text, literalFences = false, findable = false }: { text: string; literalFences?: boolean; findable?: boolean }) {
  const blocks = parseMarkdown(text)
  const mathIndices = new Set<number>()
  blocks.forEach((block, index) => { if (mathIndices.size < 8 && block.kind === 'paragraph' && hasInlineMath(block.text)) mathIndices.add(index) })
  return (
    <VStack gap={10} shrink className="markdown selectable" data-find-text={findable || undefined}>
      {blocks.map((b, i) => (
        <MarkdownBlock key={i} block={b} literalFences={literalFences} inlineMath={mathIndices.has(i)} />
      ))}
    </VStack>
  )
})
