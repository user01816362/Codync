import { useRef, type ReactNode } from 'react'
import { IconButton } from '../components/Controls'
import { Icon } from '../components/Icon'
import { HStack } from '../components/Stack'
import { Text } from '../components/Text'
import { NotificationDot } from '../components/NotificationDot'
import type { Dot } from '@shared/dot'
import { statusGroupTitle, type BotStatusGroup } from '@shared/work'
import { useSlide } from '../lib/slide'
import type { pointerDrag } from '../lib/pointer-drag'
import { useTr } from '../lib/use-language'
import './computer-roster.css'

interface Props {
  compact?: boolean
  name: string
  count: number
  /** The highest notification dot of its bots' chats, shown while it's folded. */
  dot: Dot | null
  folded: boolean
  toggle: () => void
  /** Its right-click menu; none on the Hidden section. */
  onContext?: (x: number, y: number) => void
  drag?: ReturnType<typeof pointerDrag>
  move?: (offset: number) => void
  children: ReactNode
}

/** A section the user made (Slack's custom sidebar sections): its header folds its rows. */
export function RosterSection({ compact = false, name, count, dot, folded, toggle, onContext, drag, move, children }: Props) {
  const tr = useTr()
  const section = useRef<HTMLElement>(null)
  useSlide(section)
  return (
    <section ref={section} aria-label={name}>
      <div className="roster-section-heading">
        <button data-section-heading className="roster-section-toggle" {...drag} onKeyDown={(e) => {
        if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); e.stopPropagation(); move?.(e.key === 'ArrowUp' ? -1 : 1) }
      }} aria-expanded={!folded} aria-label={folded && dot === 'needsYou' ? `${name}, ${tr('Needs approval')}` : name} title={name} onClick={toggle}
        onContextMenu={(e) => {
          e.preventDefault()
          onContext?.(e.clientX, e.clientY)
        }}>
        <HStack gap={5}>
          <span className={`computer-roster-chevron ${folded ? 'collapsed' : ''}`}><Icon name="chevron.down" size={9} /></span>
          {!compact ? <Icon name="folder" size={13} color="var(--secondary)" /> : null}
          {!compact ? <Text dir="auto" size="caption" weight="semibold" truncate grow>{name}</Text> : null}
          {!compact ? <Text size="caption" tone="tertiary" tabular>{count}</Text> : null}
          {folded && dot ? <NotificationDot dot={dot} /> : null}
        </HStack>
      </button>
        {!compact ? <IconButton title="Folder options" icon="ellipsis" size={24} onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        onContext?.(rect.right, rect.bottom)
      }} /> : null}
      </div>
      <div className={`computer-roster-content ${folded ? 'collapsed' : ''}`} inert={folded} aria-hidden={folded}>
        <div>{children}</div>
      </div>
    </section>
  )
}

/** A Group by status heading over the bots in no section: the group's name and how many bots it has. */
export function StatusLabel({ group, count }: { group: BotStatusGroup; count: number }) {
  const tr = useTr()
  const label = useRef<HTMLDivElement>(null)
  useSlide(label)
  return <div ref={label} className="roster-label" role="heading" aria-level={3}>
    <HStack gap={5}>
      <Text as="span" size="caption" weight="semibold" tone="secondary" grow>{tr(statusGroupTitle(group, 'bots'))}</Text>
      <Text as="span" size="caption" tone="tertiary" tabular>{count}</Text>
    </HStack>
  </div>
}

/** The plain "Bots" label over the bots in no section, set like a section's name; it folds nothing. */
export function RosterLabel({ compact = false, drag, move, organize }: { compact?: boolean; organize?: () => void; drag?: ReturnType<typeof pointerDrag>; move?: (offset: number) => void }) {
  const tr = useTr()
  const label = useRef<HTMLButtonElement>(null)
  useSlide(label)
  return <div className="roster-section-heading"><button ref={label} data-section-heading className="roster-label" {...drag} aria-label={tr('Unassigned')}
    onKeyDown={(e) => {
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); e.stopPropagation(); move?.(e.key === 'ArrowUp' ? -1 : 1) }
    }}>
    {!compact ? <Text as="span" size="caption" weight="semibold" tone="secondary">{tr('Unassigned')}</Text> : null}
  </button>
    {!compact && organize ? <IconButton title="Organize chats" icon="folder" size={24} onClick={organize} /> : null}
  </div>
}
