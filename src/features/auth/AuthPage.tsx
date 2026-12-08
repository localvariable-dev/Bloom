import { Flower2, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useToast } from '@/components/ui/Toast'
import { useBloomStore } from '@/hooks/useBloomStore'

interface GoogleCredentialResponse {
  credential?: string
}

interface GoogleIdApi {
  initialize: (config: {
    client_id: string
    callback: (response: GoogleCredentialResponse) => void
  }) => void
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black'
      size?: 'large' | 'medium' | 'small'
      shape?: 'rectangular' | 'pill' | 'circle' | 'square'
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin'
      width?: number
    },
  ) => void
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleIdApi
      }
    }
    Capacitor?: {
      isNativePlatform?: () => boolean
      Plugins?: {
        App?: {
          addListener?: (
            eventName: string,
            listenerFunc: (data: { url?: string }) => void,
          ) => Promise<{ remove: () => Promise<void> }>
        }
        Browser?: {
          open?: (options: { url: string }) => Promise<void>
          close?: () => Promise<void>
        }
      }
    }
  }
}

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim()

function isNativeCapacitor(): boolean {
  return Boolean(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.())
}

export function AuthPage() {
  const { loginWithGoogle } = useBloomStore()
  const { toast } = useToast()

  const buttonRef = useRef<HTMLDivElement | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const isNative = isNativeCapacitor()

  const handleTokenCallback = (rawUrl: string) => {
    try {
      const parsed = new URL(rawUrl.replace('in.kimick.bloom://', 'https://bloom.local/'))
      const hashParams = new URLSearchParams((parsed.hash || '').replace(/^#/, ''))
      const idToken = hashParams.get('id_token')
      const oauthError = hashParams.get('error') || parsed.searchParams.get('error')

      if (oauthError) {
        setServerError(`Google Sign-In error: ${oauthError}`)
        return
      }
      if (!idToken) return

      setSubmitting(true)
      setServerError(null)
      void loginWithGoogle(idToken)
        .then(() => {
          toast({ title: 'Welcome to BLOOM' })
        })
        .catch((err) => {
          setServerError(err instanceof Error ? err.message : 'Google authentication failed')
        })
        .finally(() => {
          setSubmitting(false)
        })
    } catch {
      // ignore malformed URLs
    }
  }

  // Handle OAuth deep-link callback in Android APK (in.kimick.bloom://auth#id_token=...)
  useEffect(() => {
    if (!isNative) return
    const appPlugin = window.Capacitor?.Plugins?.App
    if (!appPlugin?.addListener) return

    let handlePromise: Promise<{ remove: () => Promise<void> }> | undefined
    handlePromise = appPlugin.addListener('appUrlOpen', (data) => {
      if (!data?.url || !data.url.startsWith('in.kimick.bloom://auth')) return
      void window.Capacitor?.Plugins?.Browser?.close?.()
      handleTokenCallback(data.url)
    })

    return () => {
      void handlePromise?.then((h) => h.remove())
    }
  }, [isNative]) // eslint-disable-line react-hooks/exhaustive-deps

  // Web browsers: render Google Identity Services button
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || isNative) return

    let cancelled = false

    const initGoogleButton = () => {
      if (cancelled) return
      const gsi = window.google?.accounts?.id
      if (!gsi || !buttonRef.current) return

      gsi.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (response: GoogleCredentialResponse) => {
          if (!response.credential) {
            setServerError('Google did not return a sign-in token. Please try again.')
            return
          }
          setSubmitting(true)
          setServerError(null)
          try {
            await loginWithGoogle(response.credential)
            toast({ title: 'Welcome to BLOOM' })
          } catch (err) {
            setServerError(err instanceof Error ? err.message : 'Google authentication failed')
          } finally {
            setSubmitting(false)
          }
        },
      })

      buttonRef.current.innerHTML = ''
      gsi.renderButton(buttonRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        width: 320,
      })
    }

    if (window.google?.accounts?.id) {
      initGoogleButton()
      return () => {
        cancelled = true
      }
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    )
    if (existingScript) {
      existingScript.addEventListener('load', initGoogleButton)
      return () => {
        cancelled = true
        existingScript.removeEventListener('load', initGoogleButton)
      }
    }

    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = initGoogleButton
    script.onerror = () => {
      if (!cancelled) {
        setServerError('Could not load Google Sign-In. Check your internet connection.')
      }
    }
    document.head.appendChild(script)

    return () => {
      cancelled = true
    }
  }, [isNative, loginWithGoogle, toast])

  const handleNativeGoogleRedirect = () => {
    if (!GOOGLE_CLIENT_ID) return
    const nonce = crypto.randomUUID()
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    authUrl.searchParams.set('client_id', GOOGLE_CLIENT_ID)
    authUrl.searchParams.set('redirect_uri', 'https://bloom.kimick.in/apk-callback.html')
    authUrl.searchParams.set('response_type', 'id_token')
    authUrl.searchParams.set('scope', 'openid email profile')
    authUrl.searchParams.set('nonce', nonce)
    authUrl.searchParams.set('prompt', 'select_account')

    const browserPlugin = window.Capacitor?.Plugins?.Browser
    if (browserPlugin?.open) {
      void browserPlugin.open({ url: authUrl.toString() })
    } else {
      window.open(authUrl.toString(), '_system')
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blush text-accent">
            <Flower2 className="h-6 w-6" />
          </div>
          <h1 className="font-serif text-4xl text-ink">BLOOM</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Sign in with your Google account to access your private cycle &amp; wellness records.
          </p>
        </div>

        <Card className="p-6 sm:p-8">
          <div className="flex flex-col items-center space-y-4">
            {GOOGLE_CLIENT_ID ? (
              isNative ? (
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={submitting}
                  onClick={handleNativeGoogleRedirect}
                >
                  {submitting ? 'Signing in...' : 'Continue with Google'}
                </Button>
              ) : (
                <>
                  <div
                    ref={buttonRef}
                    className="flex min-h-[44px] w-full items-center justify-center"
                  />
                  {submitting && (
                    <p className="text-xs text-ink-muted">Verifying your Google account...</p>
                  )}
                </>
              )
            ) : (
              <div className="w-full rounded-xl border border-accent/30 bg-blush/50 px-4 py-3 text-center text-xs text-accent">
                Google Sign-In is awaiting <code>VITE_GOOGLE_CLIENT_ID</code> configuration.
              </div>
            )}

            {serverError && (
              <div className="w-full rounded-xl border border-accent/30 bg-blush/50 px-3.5 py-2.5 text-center text-xs text-accent">
                {serverError}
              </div>
            )}
          </div>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl bg-canvas/75 p-3 text-[11px] leading-relaxed text-ink-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span>
              Protected with verified Google Sign-In and HTTP-only session cookies. Your health
              records stay private in your Bloom database and cache locally for offline use.
            </span>
          </div>
        </Card>
      </div>
    </div>
  )
}
