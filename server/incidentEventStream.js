const writeEvent = (response, eventName, payload) => {
  if (response.writableEnded || response.destroyed) return false
  try {
    response.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`)
    return true
  } catch {
    return false
  }
}

export const createIncidentEventHub = () => {
  const clients = new Set()

  return {
    subscribe(response) {
      clients.add(response)
      return () => clients.delete(response)
    },
    publish(event) {
      for (const client of clients) {
        if (!writeEvent(client, 'incident', event)) clients.delete(client)
      }
    },
    get subscriberCount() {
      return clients.size
    },
  }
}

export const attachIncidentEventStream = ({
  response,
  hub,
  loadSnapshot,
  heartbeatIntervalMs = 20_000,
}) => {
  response.status(200)
  response.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  response.flushHeaders?.()
  response.write('retry: 3000\n\n')

  const unsubscribe = hub.subscribe(response)
  writeEvent(response, 'snapshot', loadSnapshot())

  const heartbeat = setInterval(() => {
    if (response.destroyed || response.writableEnded) {
      cleanup()
      return
    }
    response.write(': keep-alive\n\n')
  }, heartbeatIntervalMs)
  heartbeat.unref?.()

  const cleanup = () => {
    clearInterval(heartbeat)
    unsubscribe()
  }
  response.once('close', cleanup)
  response.once('error', cleanup)
  return cleanup
}
