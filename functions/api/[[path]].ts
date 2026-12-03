export const onRequest: PagesFunction = async (context) => {
  const url = new URL(context.request.url)
  const targetUrl = `https://bloom-api.localvariable.workers.dev${url.pathname}${url.search}`

  const headers = new Headers(context.request.headers)
  headers.set('Origin', url.origin)

  const init: RequestInit = {
    method: context.request.method,
    headers,
    redirect: 'manual',
  }

  if (context.request.method !== 'GET' && context.request.method !== 'HEAD') {
    init.body = context.request.body
  }

  return fetch(targetUrl, init)
}
