'use client'
import { useEffect } from 'react'

export function GlobalClientEffect() {
    useEffect(() => {
        const handleError: OnErrorEventHandler = function (
            message,
            source,
            lineno,
            colno,
            error
        ) {
            console.error('Global error:', message, error)
        }
        interface HandleRejectionEvent {
            reason: any
        }

        const handleRejection = function (event: HandleRejectionEvent) {
            console.error('Unhandled promise rejection:', event.reason)
        }
        window.onerror = handleError
        window.onunhandledrejection = handleRejection

        return () => {
            window.onerror = null
            window.onunhandledrejection = null
        }
    }, [])
    return null
}