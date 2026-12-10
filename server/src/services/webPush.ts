export interface PushSubscriptionRecord {
  endpoint: string
  p256dh: string
  auth: string
}

export interface PushPayload {
  title: string
  body: string
  url?: string
  tag?: string
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, arr) => sum + arr.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const arr of arrays) {
    out.set(arr, offset)
    offset += arr.length
  }
  return out
}

async function hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, data)
  return new Uint8Array(sig)
}

async function createVapidJwt(params: {
  audience: string
  subject: string
  publicKey: string
  privateKey: string
}): Promise<string> {
  const pubBytes = base64UrlToBytes(params.publicKey)
  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('Invalid VAPID public key format')
  }

  const x = bytesToBase64Url(pubBytes.slice(1, 33))
  const y = bytesToBase64Url(pubBytes.slice(33, 65))
  const d = params.privateKey

  const signingKey = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x, y, d },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )

  const header = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600
  const payload = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify({ aud: params.audience, exp, sub: params.subject })),
  )
  const unsigned = new TextEncoder().encode(`${header}.${payload}`)

  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    unsigned,
  )

  return `${header}.${payload}.${bytesToBase64Url(new Uint8Array(signature))}`
}

async function encryptWebPushPayload(
  subscription: PushSubscriptionRecord,
  payload: PushPayload,
): Promise<Uint8Array> {
  const uaPublicBytes = base64UrlToBytes(subscription.p256dh)
  const authSecret = base64UrlToBytes(subscription.auth)

  const uaPublicKey = await crypto.subtle.importKey(
    'raw',
    uaPublicBytes,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )

  const localKeyPair = (await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  )) as CryptoKeyPair

  const asPublicBytes = new Uint8Array(
    (await crypto.subtle.exportKey('raw', localKeyPair.publicKey)) as ArrayBuffer,
  )

  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: uaPublicKey } as unknown as SubtleCryptoDeriveKeyAlgorithm,
      localKeyPair.privateKey,
      256,
    ),
  )

  const salt = crypto.getRandomValues(new Uint8Array(16))
  const encoder = new TextEncoder()

  const prkKey = await hmacSha256(authSecret, ecdhSecret)
  const keyInfo = concatBytes(
    encoder.encode('WebPush: info\0'),
    uaPublicBytes,
    asPublicBytes,
    new Uint8Array([1]),
  )
  const ikm = await hmacSha256(prkKey, keyInfo)
  const prk = await hmacSha256(salt, ikm)

  const cekFull = await hmacSha256(
    prk,
    concatBytes(encoder.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])),
  )
  const cek = cekFull.slice(0, 16)

  const nonceFull = await hmacSha256(
    prk,
    concatBytes(encoder.encode('Content-Encoding: nonce\0'), new Uint8Array([1])),
  )
  const nonce = nonceFull.slice(0, 12)

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt'])
  const plaintext = concatBytes(encoder.encode(JSON.stringify(payload)), new Uint8Array([2]))
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext),
  )

  const recordSize = new Uint8Array(4)
  new DataView(recordSize.buffer).setUint32(0, 4096, false)

  return concatBytes(
    salt,
    recordSize,
    new Uint8Array([asPublicBytes.length]),
    asPublicBytes,
    ciphertext,
  )
}

export async function sendWebPushNotification(params: {
  subscription: PushSubscriptionRecord
  payload: PushPayload
  vapidPublicKey: string
  vapidPrivateKey: string
  vapidSubject: string
}): Promise<{ ok: boolean; status: number; expired: boolean }> {
  const endpointUrl = new URL(params.subscription.endpoint)
  const jwt = await createVapidJwt({
    audience: endpointUrl.origin,
    subject: params.vapidSubject,
    publicKey: params.vapidPublicKey,
    privateKey: params.vapidPrivateKey,
  })

  const body = await encryptWebPushPayload(params.subscription, params.payload)

  const response = await fetch(params.subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${params.vapidPublicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
    },
    body,
  })

  return {
    ok: response.ok,
    status: response.status,
    expired: response.status === 404 || response.status === 410,
  }
}
