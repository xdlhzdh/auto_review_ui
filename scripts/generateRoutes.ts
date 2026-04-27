import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// Resolve __dirname in ES module scope
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// app 目录路径
const appDir = path.resolve(__dirname, "../app");
// 输出文件路径
const outputFile = path.resolve(__dirname, "../routes.json");

/**
 * 递归扫描 app 目录，生成路由路径数组
 */
function scanDir(dir: string, base: string = ""): string[] {
    return fs.readdirSync(dir).flatMap(file => {
        const fullPath = path.join(dir, file);
        const relativePath = path.join(base, file);

        if (fs.statSync(fullPath).isDirectory()) {
            // 递归子目录
            return scanDir(fullPath, relativePath);
        }

        // 只处理 page.tsx 或 page.jsx 文件
        if (file === "page.tsx" || file === "page.jsx") {
            // 转换为 URL 风格路径
            let routePath = "/" + relativePath.replace(/\/page\.(tsx|jsx)$/, "").replace(/\\/g, "/");
            // 根路径特殊处理
            if (routePath === "/") return ["/"];
            return [routePath];
        }

        return [];
    });
}

// 扫描 app 目录生成路由表
const routes = scanDir(appDir);

// 写入 routes.json
fs.writeFileSync(outputFile, JSON.stringify(routes, null, 2));
console.log("Generated routes.json:", routes);
