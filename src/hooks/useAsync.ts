import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Small data-loading hook used by every page that reads from the data service.
 *
 * Every screen needs the same four things — data, loading, error, retry — so
 * they live in one place instead of being re-implemented (and half-forgotten)
 * on each page. The loader is kept in a ref so callers can pass an inline
 * arrow function without triggering an infinite loop.
 */

export interface AsyncState<T> {
  data: T | null
  loading: boolean
  error: string | null
  reload: () => void
  setData: (next: T) => void
}

export function useAsync<T>(loader: () => Promise<T>, deps: unknown[] = []): AsyncState<T> {
  const [data, setDataState] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  const loaderRef = useRef(loader)
  loaderRef.current = loader

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)

    loaderRef
      .current()
      .then((result) => {
        if (!active) return
        setDataState(result)
        setLoading(false)
      })
      .catch((caught: unknown) => {
        if (!active) return
        console.error('[AgriGrow] Data load failed:', caught)
        setError(caught instanceof Error ? caught.message : 'Could not load this information.')
        setLoading(false)
      })

    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  const reload = useCallback(() => setTick((value) => value + 1), [])
  const setData = useCallback((next: T) => setDataState(next), [])

  return { data, loading, error, reload, setData }
}

/** Runs an async action once, tracking its own pending state. */
export function useAction(): [boolean, <T>(action: () => Promise<T>) => Promise<T | null>] {
  const [pending, setPending] = useState(false)
  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T | null> => {
    setPending(true)
    try {
      return await action()
    } finally {
      setPending(false)
    }
  }, [])
  return [pending, run]
}
