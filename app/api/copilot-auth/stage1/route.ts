import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { email } = body

        if (!email) {
            return NextResponse.json(
                { error: 'Email is required' },
                { status: 400 }
            )
        }

        // 从环境变量获取 Copilot 服务地址
        const copilotServiceUrl = process.env.COPILOT_SERVICE_URL || 'http://localhost:8081'

        // 调用 Copilot 服务的 stage1 API
        const response = await fetch(`${copilotServiceUrl}/v1/auth/github/stage1`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email })
        })

        if (!response.ok) {
            const errorText = await response.text()
            console.error('Copilot stage1 API error:', errorText)
            return NextResponse.json(
                { error: 'Failed to initiate Copilot authentication' },
                { status: response.status }
            )
        }

        const data = await response.json()
        return NextResponse.json(data)
    } catch (error) {
        console.error('Stage1 API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
