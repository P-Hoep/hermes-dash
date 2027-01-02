// Coalesce periodic updates only. Scene changes and Hermes fills are immediate
// and flush pending changes first so an old slot cannot overwrite a new one.
export function liveUpdates(store, clients) {
  let pending, timer;
  function flush() {
    if (!pending) return;
    clearTimeout(timer);
    const batch = pending;
    pending = null;
    let encoded;
    for (const ws of clients) {
      if (ws.readyState !== 1 || !ws.deltas || ws.visibleUntil <= Date.now()) continue;
      ws.send(encoded ||= JSON.stringify(batch));
    }
  }
  return event => {
    const live = event.type === 'data:update' || event.liveProps;
    if (!live) flush();
    let full;
    for (const ws of clients) {
      if (ws.readyState !== 1 || (ws.deltas && ws.visibleUntil <= Date.now())) continue;
      if (live && ws.deltas) continue;
      if (!full) {
        const { liveProps, ...payload } = event;
        if (event.type === 'data:update') payload.data = store.state.data;
        full = JSON.stringify(payload);
      }
      ws.send(full);
    }
    if (!live || !store.connectedClients) return;
    if (!pending) {
      pending = { type: 'live:update', changed: Object.create(null), confirmed: Object.create(null),
        slots: Object.create(null), sceneId: store.state.scene.id };
      timer = setTimeout(flush, 80);
      timer.unref();
    }
    pending.revision = event.revision;
    if (event.liveProps) {
      const id = event.element.id;
      pending.slots[id] = { ...pending.slots[id], ...event.liveProps };
    } else {
      Object.assign(pending.changed, event.changed);
      for (const key of Object.keys(event.changed)) delete pending.confirmed[key];
      Object.assign(pending.confirmed, event.confirmed);
    }
  };
}
