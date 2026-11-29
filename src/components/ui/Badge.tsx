import type { HTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: 'neutral' | 'blush' | 'lavender' | 'sage' | 'accent'
}

export function Badge({ tone = 'neutral', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
        tone === 'neutral' && 'bg-canvas text-ink-muted border border-[var(--bloom-border)]',
        tone === 'blush' && 'bg-blush text-ink',
        tone === 'lavender' && 'bg-lavender text-ink',
        tone === 'sage' && 'bg-sage text-ink',
        tone === 'accent' && 'bg-accent text-white',
        className,
      )}
      {...props}
    />
  )
}
