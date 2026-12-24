const redirects = new Map([
  ['/index.html','/'], ['/guide','/docs'], ['/guide/','/docs'], ['/guide.html','/docs'],
  ['/docs.html','/docs'], ['/docs/','/docs'], ['/examples/','/examples'],
  ['/examples/tasks','/examples'], ['/examples/tasks/','/examples'],
  ['/openapi.json','/examples/tasks/openapi.json']
]);
export default {
  async fetch(request) {
    const path = new URL(request.url).pathname;
    const headers = new Headers({
      'Content-Security-Policy': "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'",
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'strict-origin-when-cross-origin',
      'Permissions-Policy':'camera=(), microphone=(), geolocation=()'
    });
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      headers.set('Allow','GET, HEAD');
      return new Response('Read-only examples', {status:405,headers});
    }
    if (redirects.has(path)) {
      headers.set('Location',redirects.get(path) + new URL(request.url).search);
      return new Response(null,{status:301,headers});
    }
    const asset=files[path];
    if (!asset) return new Response('Not found', {status:404,headers});
    headers.set('Content-Type',asset[0]);
    headers.set('Cache-Control',asset[0].startsWith('text/html')?'no-cache':'public, max-age=300');
    const body = request.method==='HEAD' ? null : Uint8Array.from(atob(asset[1]),c=>c.charCodeAt(0));
    return new Response(body,{headers});
  }
};
