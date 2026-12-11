import { useRef } from 'react'
import { AnchoredMenu, useContextMenu, type MenuItem, type ReactionPick } from '../../components/Menu'
import { useSelectionAtMenu } from './selected-part'

export function Bubble({ className, items, reactions, children, quote }: { className: string; items: (selection: string) => MenuItem[]; reactions?: ReactionPick; children: React.ReactNode; quote?: (selected: string) => void }) {
  const menu = useContextMenu()
  const body = useRef<HTMLDivElement>(null)
  const selected = useSelectionAtMenu()
  return (
    <>
      <div ref={body} className={className} onPointerDownCapture={selected.keep} onContextMenu={event => {
        selected.take(event)
        menu.onContextMenu(event)
      }}>
        {children}
      </div>
      <AnchoredMenu open={menu.open} onClose={menu.close} point={menu.point} items={() => [
        ...(quote && selected.selection().trim() ? [{ title: 'Quote selection', icon: 'arrowshape.turn.up.left', action: () => quote?.(selected.selection()) }] : []),
        ...items(selected.selection()),
      ]} reactions={reactions} />
    </>
  )
}
