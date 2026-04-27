import fetch from 'node-fetch';
import { HttpsProxyAgent } from 'https-proxy-agent';

console.log('=== 测试具体的Gerrit API ===');
console.log('测试时间:', new Date().toISOString());

async function testGerritAPI() {
    const gerritUser = process.env.GERRIT_USERNAME;
    const gerritPass = process.env.GERRIT_PASSWORD;
    const proxyUrl = process.env.https_proxy || process.env.HTTPS_PROXY;

    console.log('用户名:', gerritUser ? '已设置' : '❌ 未设置');
    console.log('密码:', gerritPass ? '已设置' : '❌ 未设置');
    console.log('代理:', proxyUrl || '未设置');

    if (!gerritUser || !gerritPass) {
        console.log('❌ 缺少认证信息');
        return;
    }

    // 测试的API端点
    const apiUrl = 'https://gerrit.company.example.com/gerrit/a/changes/1234567/detail?o=CURRENT_REVISION&o=MESSAGES&o=LABELS&o=DETAILED_ACCOUNTS';

    console.log(`\n测试API: ${apiUrl}`);

    try {
        const agent = proxyUrl ? new HttpsProxyAgent(proxyUrl) : undefined;

        console.log('开始API请求...');
        const startTime = Date.now();

        const response = await fetch(apiUrl, {
            method: 'GET',
            headers: {
                'Authorization': `Basic ${Buffer.from(`${gerritUser}:${gerritPass}`).toString('base64')}`,
                'Content-Type': 'application/json',
                'User-Agent': 'AutoReview-Debug/1.0'
            },
            timeout: 20000, // 20秒超时
            agent: agent
        });

        const elapsed = Date.now() - startTime;
        console.log(`请求完成，耗时: ${elapsed}ms`);
        console.log(`状态: ${response.status} ${response.statusText}`);
        console.log(`Content-Type: ${response.headers.get('content-type')}`);
        console.log(`Content-Length: ${response.headers.get('content-length')}`);

        if (response.ok) {
            const responseText = await response.text();
            console.log(`响应长度: ${responseText.length} 字符`);

            // 处理Gerrit的特殊前缀
            const jsonText = responseText.replace(/^\)\]\}'\n/, '');
            console.log(`去除前缀后长度: ${jsonText.length} 字符`);

            try {
                const data = JSON.parse(jsonText);
                console.log('✅ JSON解析成功');
                console.log(`项目: ${data.project || 'N/A'}`);
                console.log(`Change-Id: ${data.change_id || 'N/A'}`);
                console.log(`状态: ${data.status || 'N/A'}`);
                console.log(`可合并: ${data.mergeable || false}`);
                console.log(`作者: ${data.owner?.name || 'N/A'}`);

                // 检查revisions
                const revisions = data.revisions || {};
                console.log(`修订版本数量: ${Object.keys(revisions).length}`);
                if (Object.keys(revisions).length > 0) {
                    const firstRevision = Object.values(revisions)[0];
                    console.log(`第一个修订版本号: ${firstRevision._number || 'N/A'}`);
                    console.log(`第一个修订引用: ${firstRevision.ref || 'N/A'}`);
                }

            } catch (parseError) {
                console.log('❌ JSON解析失败');
                console.log(`解析错误: ${parseError.message}`);
                console.log(`前100字符: ${jsonText.substring(0, 100)}`);
            }

        } else {
            const errorText = await response.text();
            console.log('❌ API请求失败');
            console.log(`错误响应: ${errorText.substring(0, 500)}`);
        }

    } catch (error) {
        console.log('❌ 请求异常');
        console.log(`错误类型: ${error.name}`);
        console.log(`错误信息: ${error.message}`);
        if (error.code) console.log(`错误代码: ${error.code}`);
        if (error.cause) console.log(`根本原因: ${error.cause}`);
    }
}

testGerritAPI().catch(console.error);