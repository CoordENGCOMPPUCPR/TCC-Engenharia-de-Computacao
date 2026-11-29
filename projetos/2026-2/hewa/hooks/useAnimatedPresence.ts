'use client'

import { useEffect, useState } from 'react'

const DEFAULT_EXIT_DURATION = 180

export function useAnimatedPresence(open: boolean, exitDuration = DEFAULT_EXIT_DURATION) {
  const [isMounted, setIsMounted] = useState(open)
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    if (open) {
      let visibilityFrame: number | undefined
      const mountFrame = requestAnimationFrame(() => {
        setIsMounted(true)
        visibilityFrame = requestAnimationFrame(() => setIsVisible(true))
      })

      return () => {
        cancelAnimationFrame(mountFrame)
        if (visibilityFrame) cancelAnimationFrame(visibilityFrame)
      }
    }

    let timer: number | undefined
    const hideFrame = requestAnimationFrame(() => {
      setIsVisible(false)
      timer = window.setTimeout(() => setIsMounted(false), exitDuration)
    })
    return () => {
      cancelAnimationFrame(hideFrame)
      if (timer) window.clearTimeout(timer)
    }
  }, [exitDuration, open])

  return { isMounted, isVisible }
}
