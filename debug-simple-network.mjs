import fetch from 'node-fetch';
import { HttpsProxyAgent } from 'https-proxy-agent';

console.log('=== 简化网络测试 ===');
console.log('测试时间:', new Date().toISOString());

async function testSimpleConnection() {
    const proxyUrl = process.env.https_proxy || process.env.HTTPS_PROXY;
    console.log('代理URL:', proxyUrl || '未设置');

    // 简单的测试URL
    const testUrls = [
        'https://httpbin.org/ip',
        'https://www.google.com',
        'https://gerrit.company.example.com'
    ];

    for (const url of testUrls) {
        console.log(`\n测试URL: ${url}`);

        // 测试配置：短超时，使用代理
        try {
            const agent = proxyUrl ? new HttpsProxyAgent(proxyUrl) : undefined;
            const response = await fetch(url, {
                method: 'GET',
                timeout: 10000, // 10秒超时
                agent: agent,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (compatible; TestBot/1.0)'
                }
            });

            console.log(`✅ 成功 - 状态: ${response.status}`);

            // 如果是httpbin，显示返回的IP
            if (url.includes('httpbin.org')) {
                const data = await response.json();
                console.log(`   返回IP: ${data.origin}`);
            }

        } catch (error) {
            console.log(`❌ 失败`);
            console.log(`   错误: ${error.message}`);
            console.log(`   类型: ${error.name}`);
            if (error.code) console.log(`   代码: ${error.code}`);
        }
    }

    // 特别测试Gerrit API
    console.log('\n=== 测试Gerrit API端点 ===');
    const gerritUrls = [
        'https://gerrit.company.example.com',
        'https://gerrit.company.example.com/gerrit/',
        'https://gerrit.company.example.com/gerrit/a/projects'
    ];

    for (const url of gerritUrls) {
        console.log(`\n测试: ${url}`);
        try {
            const agent = proxyUrl ? new HttpsProxyAgent(proxyUrl) : undefined;
            const response = await fetch(url, {
                method: 'GET',
                timeout: 15000,
                agent: agent,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (compatible; TestBot/1.0)'
                }
            });

            console.log(`✅ 响应状态: ${response.status} ${response.statusText}`);
            console.log(`   Content-Type: ${response.headers.get('content-type') || 'N/A'}`);

        } catch (error) {
            console.log(`❌ 连接失败`);
            console.log(`   错误: ${error.message}`);
            console.log(`   类型: ${error.name}`);
            if (error.code) console.log(`   错误代码: ${error.code}`);
        }
    }
}

testSimpleConnection().catch(console.error);