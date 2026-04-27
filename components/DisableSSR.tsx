'use client'

import React, { useEffect, useState } from 'react'

interface DisableSSRProps {
    children: React.ReactNode
    fallback?: React.ReactNode
}

const DisableSSR: React.FC<DisableSSRProps> = ({ children, fallback = null }) => {
    const [hasMounted, setHasMounted] = useState(false)

    useEffect(() => {
        setHasMounted(true)
    }, [])

    if (!hasMounted) {
        return <>{fallback}</>
    }

    return <>{children}</>
}

export default DisableSSR