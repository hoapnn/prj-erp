// Talks to your own backend. The backend owns every token and webhook; the browser never sees secrets.
// Contract: docs/INTEGRATIONS.md
export function createHttpAdapter(base) {
  const api = async (path, { headers, body, ...opts } = {}) => {
    const res = await fetch(`${base}${path}`, {
      credentials: 'include',
      ...opts,
      // spread first so a caller's headers add to Content-Type instead of replacing it
      headers: { 'Content-Type': 'application/json', ...(headers || {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) {
      const e = new Error(data?.message || `Request failed (${res.status})`);
      e.code = data?.code || 'http_error';
      throw e;
    }
    return data;
  };

  return {
    mode: 'live',

    /** Server-sent events: message.created, message.status, conversation.created, typing */
    subscribe(fn) {
      const es = new EventSource(`${base}/events`, { withCredentials: true });
      const types = ['message.created', 'message.status', 'conversation.created', 'typing'];
      const handlers = types.map((t) => {
        const h = (ev) => {
          let data;
          try {
            data = JSON.parse(ev.data);
          } catch {
            return; // ignore a malformed event instead of breaking the stream handler
          }
          fn({ type: t, ...data });
        };
        es.addEventListener(t, h);
        return [t, h];
      });
      return () => {
        handlers.forEach(([t, h]) => es.removeEventListener(t, h));
        es.close();
      };
    },

    /** Opens the provider consent screen in a popup; the backend callback posts the account list back. */
    startOAuth(channel) {
      return new Promise((resolve, reject) => {
        const popup = window.open(`${base}/oauth/${channel}/start`, 'vvs-oauth', 'width=560,height=720');
        if (!popup) return reject(Object.assign(new Error('Allow pop-ups to sign in.'), { code: 'popup_blocked' }));
        let poll = 0;
        const done = () => {
          window.removeEventListener('message', onMsg);
          clearInterval(poll);
        };
        const onMsg = (ev) => {
          if (ev.data?.type !== 'vvs-oauth' || ev.data.channel !== channel) return;
          done();
          ev.data.error ? reject(new Error(ev.data.error)) : resolve(ev.data.accounts || []);
        };
        window.addEventListener('message', onMsg);
        // closing the consent window without finishing would otherwise leave the caller waiting forever
        poll = setInterval(() => {
          let closed = false;
          try {
            closed = popup.closed;
          } catch {
            /* cross-origin opener policy: keep waiting for the message */
          }
          if (!closed) return;
          done();
          reject(Object.assign(new Error('The sign-in window was closed before finishing.'), { code: 'popup_closed' }));
        }, 500);
      });
    },

    connect: (channel, config) => api(`/channels/${channel}/connect`, { method: 'POST', body: config }),
    disconnect: (channel) => api(`/channels/${channel}`, { method: 'DELETE' }),
    test: (channel, payload) => api(`/channels/${channel}/test`, { method: 'POST', body: payload }),
    sendMessage: ({ conversation, text, template, tag }) =>
      api(`/conversations/${conversation.id}/messages`, { method: 'POST', body: { text, template, tag } }),
    notifySlack: (payload) => api('/slack/notify', { method: 'POST', body: payload }),
  };
}
