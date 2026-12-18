// WebSocket connection to the host. Reconnects if the host blinks.

export class Net {
  constructor() {
    this.handlers = {};
    this.queue = [];
    this.onReconnect = null;
    this.connect();
  }

  connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.ws = new WebSocket(`${proto}://${location.host}`);
    this.ws.onopen = () => {
      for (const m of this.queue) this.ws.send(m);
      this.queue = [];
    };
    this.ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      for (const fn of this.handlers[msg.type] || []) fn(msg);
    };
    this.ws.onclose = () => {
      setTimeout(() => {
        this.connect();
        this.onReconnect?.();
      }, 1500);
    };
  }

  on(type, fn) {
    (this.handlers[type] ||= []).push(fn);
  }

  send(msg) {
    const data = JSON.stringify(msg);
    if (this.ws.readyState === 1) this.ws.send(data);
    else this.queue.push(data);
  }
}
