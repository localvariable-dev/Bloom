import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary' &&
          'bg-accent text-white hover:bg-accent-hover shadow-[var(--bloom-shadow-sm)]',
        variant === 'secondary' && 'bg-blush text-ink hover:bg-blush/80',
        variant === 'outline' &&
          'border border-[var(--bloom-border-strong)] bg-raised text-ink hover:bg-canvas',
        variant === 'ghost' && 'text-ink-muted hover:bg-canvas hover:text-ink',
        variant === 'danger' && 'bg-[#9a2e3f] text-white hover:bg-[#7d2432]',
        size === 'sm' && 'h-8 px-3 text-xs',
        size === 'md' && 'h-10 px-4 text-sm',
        size === 'lg' && 'h-11 px-5 text-sm',
        className,
      )}
      {...props}
    />
  )
}
