export class SharedRequests<T> {
  private entries = new Map<string, { controller: AbortController; promise: Promise<T>; waiters: number }>()

  run(key: string, signal: AbortSignal | undefined, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
    if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
    let entry = this.entries.get(key)
    if (!entry) {
      const controller = new AbortController()
      const fresh = { controller, promise: undefined as unknown as Promise<T>, waiters: 0 }
      entry = fresh
      this.entries.set(key, fresh)
      fresh.promise = Promise.resolve().then(() => work(controller.signal)).finally(() => {
        if (this.entries.get(key) === fresh) this.entries.delete(key)
      })
    }
    const current = entry
    current.waiters++
    return new Promise<T>((resolve, reject) => {
      let settled = false
      const finish = () => {
        if (settled) return false
        settled = true
        signal?.removeEventListener('abort', abort)
        current.waiters--
        return true
      }
      const abort = () => {
        if (!finish()) return
        if (current.waiters === 0) {
          if (this.entries.get(key) === current) this.entries.delete(key)
          current.controller.abort()
        }
        reject(new DOMException('Aborted', 'AbortError'))
      }
      signal?.addEventListener('abort', abort, { once: true })
      if (signal?.aborted) { abort(); return }
      current.promise.then(value => { if (finish()) resolve(value) }, error => { if (finish()) reject(error) })
    })
  }
}
