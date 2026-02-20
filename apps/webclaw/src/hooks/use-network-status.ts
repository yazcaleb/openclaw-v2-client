import { useEffect, useState } from 'react'

type NetworkStatus = {
  isOnline: boolean
}

function readIsOnline() {
  if (typeof window === 'undefined') return true
  return navigator.onLine
}

export function useNetworkStatus(): NetworkStatus {
  const [isOnline, setIsOnline] = useState(readIsOnline)

  useEffect(() => {
    function handleOnline() {
      setIsOnline(true)
    }

    function handleOffline() {
      setIsOnline(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  return { isOnline }
}
