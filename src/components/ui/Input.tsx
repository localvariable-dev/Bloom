import { Check, ChevronDown } from 'lucide-react'
import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/utils/cn'

const baseFieldClass =
  'w-full rounded-xl border border-[var(--bloom-border-strong)] bg-raised px-3.5 py-2.5 text-base sm:text-sm text-ink placeholder:text-ink-muted/60 transition-colors focus:border-accent focus:outline-none'

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(baseFieldClass, className)} {...props} />
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(baseFieldClass, 'min-h-[100px] resize-y', className)} {...props} />
}

interface ParsedOption {
  value: string
  label: string
  disabled?: boolean
}

function extractOptions(children: ReactNode): ParsedOption[] {
  const options: ParsedOption[] = []
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return
    const el = child as ReactElement<{
      value?: string | number
      disabled?: boolean
      children?: ReactNode
    }>
    if (el.type === 'option') {
      const label =
        typeof el.props.children === 'string' || typeof el.props.children === 'number'
          ? String(el.props.children)
          : String(el.props.value ?? '')
      options.push({
        value: el.props.value !== undefined ? String(el.props.value) : label,
        label,
        disabled: el.props.disabled,
      })
    } else if (el.props.children) {
      options.push(...extractOptions(el.props.children))
    }
  })
  return options
}

export function Select({
  className,
  children,
  value,
  defaultValue,
  onChange,
  onBlur,
  disabled,
  id,
  name,
  ref,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { ref?: Ref<HTMLSelectElement> }) {
  const options = useMemo(() => extractOptions(children), [children])
  const internalRef = useRef<HTMLSelectElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)

  const [open, setOpen] = useState(false)
  const [uncontrolledValue, setUncontrolledValue] = useState<string>(() => {
    if (defaultValue !== undefined) return String(defaultValue)
    return options[0]?.value ?? ''
  })

  const isControlled = value !== undefined
  const currentValue = isControlled ? String(value) : uncontrolledValue

  const setMergedRef = useCallback(
    (node: HTMLSelectElement | null) => {
      internalRef.current = node
      if (typeof ref === 'function') {
        ref(node)
      } else if (ref && typeof ref === 'object') {
        ;(ref as { current: HTMLSelectElement | null }).current = node
      }
      if (node && !isControlled && node.value && node.value !== uncontrolledValue) {
        setUncontrolledValue(node.value)
      }
    },
    [isControlled, ref, uncontrolledValue],
  )

  // Keep uncontrolled display synced when react-hook-form updates the hidden select via reset()
  useEffect(() => {
    if (!isControlled && internalRef.current && internalRef.current.value !== uncontrolledValue) {
      setUncontrolledValue(internalRef.current.value)
    }
  })

  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open])

  const selectedOption = options.find((o) => o.value === currentValue) ?? options[0]

  const handleSelect = (opt: ParsedOption) => {
    if (opt.disabled) return
    if (!isControlled) {
      setUncontrolledValue(opt.value)
    }
    if (internalRef.current) {
      internalRef.current.value = opt.value
      onChange?.({
        target: internalRef.current,
        currentTarget: internalRef.current,
      } as ChangeEvent<HTMLSelectElement>)
    }
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div className="relative">
      <select
        ref={setMergedRef}
        name={name}
        value={isControlled ? currentValue : undefined}
        defaultValue={!isControlled ? currentValue : undefined}
        onChange={onChange}
        onBlur={onBlur}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        {...props}
      >
        {children}
      </select>

      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev)
        }}
        className={cn(
          baseFieldClass,
          'flex min-h-[44px] items-center justify-between gap-2 text-left',
          disabled && 'cursor-not-allowed opacity-60',
          className,
        )}
      >
        <span className="truncate">{selectedOption?.label ?? 'Select...'}</span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-ink-muted transition-transform',
            open && 'rotate-180 text-accent',
          )}
        />
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-end justify-center bg-[#292321]/30 p-3 backdrop-blur-[1.5px] sm:items-center sm:p-4"
            onClick={() => setOpen(false)}
          >
            <div
              role="listbox"
              aria-labelledby={id}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[70dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-[var(--bloom-border-strong)] bg-raised p-2 shadow-[var(--bloom-shadow-md)]"
            >
              <div className="mb-1 flex items-center justify-between px-3 py-2 text-xs font-medium text-ink-muted">
                <span>Choose an option</span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-2 py-0.5 text-xs font-medium text-accent hover:bg-blush/50"
                >
                  Done
                </button>
              </div>
              <div className="space-y-1">
                {options.map((opt) => {
                  const isSelected = opt.value === currentValue
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onClick={() => handleSelect(opt)}
                      className={cn(
                        'flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors',
                        isSelected
                          ? 'bg-blush/75 font-medium text-accent'
                          : 'text-ink hover:bg-canvas',
                        opt.disabled && 'cursor-not-allowed opacity-50',
                      )}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && <Check className="h-4 w-4 shrink-0 text-accent" />}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}

export function FieldLabel({
  htmlFor,
  children,
  optional,
}: {
  htmlFor?: string
  children: React.ReactNode
  optional?: boolean
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 flex items-center justify-between text-xs font-medium text-ink"
    >
      <span>{children}</span>
      {optional && <span className="font-normal text-ink-muted">Optional</span>}
    </label>
  )
}
