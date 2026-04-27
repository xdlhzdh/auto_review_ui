import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { email, device_code, interval, expires_in } = body

        if (!email || !device_code) {
            return NextResponse.json(
                { error: 'Email and device_code are required' },
                { status: 400 }
            )
        }

        // 从环境变量获取 Copilot 服务地址
        const copilotServiceUrl = process.env.COPILOT_SERVICE_URL || 'http://localhost:8081'

        // 调用 Copilot 服务的 stage2 API，设置 30 秒超时
        const controller = new AbortController()
        const timeoutId = setTimeout(() => controller.abort(), 30000)

        const response = await fetch(`${copilotServiceUrl}/v1/auth/github/stage2`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                email,
                device_code,
                interval,
                expires_in,
                poll_mode: false // Frontend polling mode: single check, no backend polling
            }),
            signal: controller.signal
        })

        clearTimeout(timeoutId)

        // Handle different response status codes
        if (response.status === 202) {
            // Authorization pending - user hasn't authorized yet
            const data = await response.json()
            return NextResponse.json(data, { status: 202 })
        }

        if (!response.ok) {
            const errorText = await response.text()
            console.error('Copilot stage2 API error:', errorText)
            return NextResponse.json(
                { error: 'Failed to complete Copilot authentication' },
                { status: response.status }
            )
        }

        const data = await response.json()
        return NextResponse.json(data)
    } catch (error) {
        console.error('Stage2 API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
