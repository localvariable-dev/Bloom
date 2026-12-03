import { zodResolver } from '@hookform/resolvers/zod'
import { Flower2, Lock, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { FieldLabel, Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { useBloomStore } from '@/hooks/useBloomStore'

const authSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  preferredName: z.string().trim().max(40).optional(),
})

type AuthFormValues = z.infer<typeof authSchema>

export function AuthPage() {
  const { login, register: registerAccount } = useBloomStore()
  const { toast } = useToast()

  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AuthFormValues>({
    resolver: zodResolver(authSchema),
    defaultValues: {
      email: '',
      password: '',
      preferredName: '',
    },
  })

  const onSubmit = async (values: AuthFormValues) => {
    setSubmitting(true)
    setServerError(null)
    try {
      if (mode === 'login') {
        await login(values.email, values.password)
        toast({ title: 'Welcome back to BLOOM' })
      } else {
        await registerAccount(values.email, values.password, values.preferredName)
        toast({
          title: 'Account created',
          description: 'Your encrypted session is active.',
        })
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blush text-accent">
            <Flower2 className="h-6 w-6" />
          </div>
          <h1 className="font-serif text-4xl text-ink">BLOOM</h1>
          <p className="mt-2 text-sm text-ink-muted">
            {mode === 'login'
              ? 'Sign in to access your private cycle & wellness records.'
              : 'Create a private account backed by Cloudflare D1.'}
          </p>
        </div>

        <Card className="p-6 sm:p-8">
          <div className="mb-6 grid grid-cols-2 gap-2 rounded-xl bg-canvas p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setServerError(null)
              }}
              className={`rounded-lg py-2 text-xs font-medium transition-colors ${
                mode === 'login' ? 'bg-raised text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setServerError(null)
              }}
              className={`rounded-lg py-2 text-xs font-medium transition-colors ${
                mode === 'register'
                  ? 'bg-raised text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {mode === 'register' && (
              <div>
                <FieldLabel htmlFor="authName" optional>
                  Preferred Name
                </FieldLabel>
                <Input
                  id="authName"
                  placeholder="e.g. Maya"
                  autoComplete="given-name"
                  {...register('preferredName')}
                />
              </div>
            )}

            <div>
              <FieldLabel htmlFor="authEmail">Email Address</FieldLabel>
              <Input
                id="authEmail"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                {...register('email')}
              />
              {errors.email && <p className="mt-1 text-xs text-accent">{errors.email.message}</p>}
            </div>

            <div>
              <FieldLabel htmlFor="authPassword">Password</FieldLabel>
              <Input
                id="authPassword"
                type="password"
                placeholder="At least 8 characters"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                {...register('password')}
              />
              {errors.password && (
                <p className="mt-1 text-xs text-accent">{errors.password.message}</p>
              )}
            </div>

            {serverError && (
              <div className="rounded-xl border border-accent/30 bg-blush/50 px-3.5 py-2.5 text-xs text-accent">
                {serverError}
              </div>
            )}

            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              <Lock className="h-4 w-4" />
              {submitting
                ? mode === 'login'
                  ? 'Signing in...'
                  : 'Creating account...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
            </Button>
          </form>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl bg-canvas/75 p-3 text-[11px] leading-relaxed text-ink-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span>
              Protected with HTTP-only session cookies and PBKDF2 password hashing. Passwords and
              session tokens are never stored in browser localStorage.
            </span>
          </div>
        </Card>
      </div>
    </div>
  )
}
