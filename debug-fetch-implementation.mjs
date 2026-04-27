// 检查是否支持agent选项
import { HttpsProxyAgent } from 'https-proxy-agent';

console.log('=== 检查fetch实现 ===');

// 检查fetch的来源
console.log('fetch类型:', typeof fetch);
console.log('fetch.name:', fetch.name);
console.log('fetch.toString()前100字符:', fetch.toString().substring(0, 100));

async function testFetchWithAgent() {
    const proxyUrl = 'http://10.144.1.10:8080';
    const agent = new HttpsProxyAgent(proxyUrl);

    console.log('\n=== 测试不同的fetch配置 ===');

    // 测试1：原生fetch + agent（可能不支持）
    console.log('\n测试1: 原生fetch + agent');
    try {
        const response = await fetch('https://httpbin.org/ip', {
            agent: agent,
            timeout: 5000
        });
        const data = await response.json();
        console.log('✅ 成功，返回IP:', data.origin);
    } catch (error) {
        console.log('❌ 失败:', error.message);
    }

    // 测试2：使用node-fetch import
    console.log('\n测试2: node-fetch import');
    try {
        const { default: nodeFetch } = await import('node-fetch');
        const response = await nodeFetch('https://httpbin.org/ip', {
            agent: agent,
            timeout: 5000
        });
        const data = await response.json();
        console.log('✅ 成功，返回IP:', data.origin);
    } catch (error) {
        console.log('❌ 失败:', error.message);
    }

    // 测试3：手动设置代理环境变量
    console.log('\n测试3: 环境变量代理');
    const originalProxy = process.env.https_proxy;
    process.env.https_proxy = proxyUrl;
    try {
        const response = await fetch('https://httpbin.org/ip', {
            timeout: 5000
        });
        const data = await response.json();
        console.log('✅ 成功，返回IP:', data.origin);
    } catch (error) {
        console.log('❌ 失败:', error.message);
    }
    process.env.https_proxy = originalProxy; // 恢复原值
}

testFetchWithAgent().catch(console.error);