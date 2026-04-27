import { launch, Page, Browser, ElementHandle, TimeoutError, ProtocolError } from 'puppeteer';
import { Command } from 'commander';
import path, { dirname } from 'path';
import fs from 'fs';
import { JSDOM } from 'jsdom';
import prettier from 'prettier';
import { createHighlighter, type Highlighter } from 'shiki';
import { fileURLToPath } from 'url';
import os from 'os';
import { PrismaClient } from '@prisma/client';
import fetch from 'node-fetch';
import { sanitizeEmailForCookie } from '../lib/cookieUtils.js';
import { getModelApiName, isValidLLMModel, type LLMModel } from '../lib/llmConfig.js';

// 获取当前文件的目录和文件名
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const __parentdir = dirname(__dirname);

// import * as cheerio from 'cheerio';

// 为了在 Puppeteer 中使用 window 对象, 需要声明 window 对象的属性
declare global {
  interface Window {
    __prevOutputLength?: number;
    __stableCount?: number;
  }
}

const log = {
  info: (...messages: any[]) => {
    const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
    const message = `[AUTO-REVIEW-TS] ${formatted}\n`;
    process.stdout.write(message, 'utf8', () => {
      process.stdout.uncork();
    });
  },
  error: (...messages: any[]) => {
    const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
    const message = `[AUTO-REVIEW-TS] ERROR: ${formatted}\n`;
    process.stderr.write(message, 'utf8', () => {
      process.stderr.uncork();
    });
  },
  warn: (...messages: any[]) => {
    const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
    const message = `[AUTO-REVIEW-TS] WARN: ${formatted}\n`;
    process.stderr.write(message, 'utf8', () => {
      process.stderr.uncork();
    });
  }
};

const program = new Command();
program
  .requiredOption('--repo-name <name>', 'Repository name', '')
  .requiredOption('--commit-functions <path>', 'Commit functions path', 'commit.functions')
  .requiredOption('--output <path>', 'Output file path', 'comment.html')
  .option('--headless', 'Whether using headless mode or not', false)
  .option('--email <email>', 'Use email to determine user preferences', '');

program.parse(process.argv);

const options = program.opts();

const commonDesignContext = String.raw`
# Design Context
The following design context is provided to help you understand the C++ code changes:
- All code under file paths containing '/cloud/' is assumed to run in a **multithreaded environment**.
- All files or C++ classes whose names start with 'Cld' are also considered to run in a **multithreaded environment**.
- Code snippets to be reviewed are considered to run in a **multithreaded environment** if they start with the tag [multithreaded].
`;

const promptTags = {
  asm: "[multithreaded]",
};

function getPromptTag() {
  if (!options.repoName || options.repoName.trim() === '') {
    log.error('Repository name MUST be provided !!!');
    process.exit(1);
  }
  // Check if the key exists in promptTags before accessing
  if (options.repoName in promptTags) {
    return promptTags[options.repoName as keyof typeof promptTags] + "\n";
  }
  return '\n';
}

function getPromptFromFile(promptFilePath?: string): string {
  const filePath = promptFilePath || path.join(dirname(__parentdir), 'CppCodeAuditor', 'prompt.txt');
  if (!fs.existsSync(filePath)) {
    log.error(`Prompt file not found: ${filePath}`);
    process.exit(1);
  }
  return fs.readFileSync(filePath, 'utf8');
}

function getInputContent() {
  if (!fs.existsSync(options.commitFunctions)) {
    log.error(`commit functions file not found: ${options.commitFunctions}`);
    process.exit(1);
  }
  return fs.readFileSync(options.commitFunctions, 'utf8');
}

const inputContent = commonDesignContext + getPromptFromFile() + getPromptTag() + getInputContent();

const style = String.raw`
.review-container {
  max-width: 900px;
  margin: 32px auto;
  padding: 12px;
  background: #f9f9fb;
  border-radius: 12px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
  font-family: "Segoe UI", "Arial", sans-serif;
  color: #222;
}
.thinking {
  background: #eaf4ff;
  border-left: 4px solid #2196f3;
  padding: 8px 12px;
  margin-bottom: 18px;
  border-radius: 6px;
  font-style: italic;
}
.file-report-style {
  background: #f5f9f7;
  border-left: 4px solid #4caf50;
  padding: 8px 12px;
  margin-top: 12px;
  border-radius: 6px;
  box-shadow: 0 1px 8px rgba(0, 0, 0, 0.03);
}
h3,
h4 {
  color: #1a237e;
  margin-top: 8px;
  margin-bottom: 4px;
  font-weight: 600;
}
p {
  margin: 0px;
}
.h3-style {
  color: #1a237e;
  margin-top: 12px;
  margin-bottom: 12px;
  font-size: 1.1em;
  font-weight: bold;
  list-style-type: none;
}
.h4-style {
  color: #1a237e;
  margin-top: 8px;
  margin-bottom: 4px;
  font-size: 1em;
  font-weight: 600;
  list-style-type: none;
}
.risk {
  background: #fff3e0;
  border-left: 4px solid #ff9800;
  padding: 10px 12px;
  margin-top: 12px;
  margin-bottom: 12px;
  border-radius: 6px;
}
.risk strong {
  color: #d84315;
}
.function,
.description,
.solution,
.example {
  margin-top: 6px;
}
.severity {
  margin-top: 4px;
}
.summary {
  margin-top: 4px;
}
.severity span {
  color: #ff0084ff;
  padding: 2px;
  font-size: 0.9em;
  font-weight: 550;
}
.severity span.minor {
  color: #002fffff;
}
ul {
  margin: 4px;
}
`;

function writeOutputFile(outputContent: string) {
  fs.writeFileSync(options.output, outputContent);
  log.info(`Output written to ${options.output}`);
}

function getScreenshotPath() {
  const output_file = options.output;
  const commit_functions = options.commitFunctions;
  const screenshot_dir = path.dirname(output_file);
  const commit_functions_filename = path.basename(commit_functions);
  const commit_functions_filename_without_ext = commit_functions_filename.split('.')[0];
  const screenshot_path = path.join(screenshot_dir, `${commit_functions_filename_without_ext}.screenshot`);
  return screenshot_path;
}

const screenshotPath = getScreenshotPath();

let todayHistoryLengthBeforeJob = 0;

// 获取"Today"元素的所有兄弟元素数量
async function getChatHistoryCount(page: Page) {
  return await page.evaluate(() => {
    // 首先找到Chat History元素
    const historyButton = document.evaluate(
      '//ul/li[.//span[text()="Chat History"]]',
      document,
      null,
      XPathResult.FIRST_ORDERED_NODE_TYPE,
      null
    ).singleNodeValue;

    if (!historyButton) {
      return 0;
    }

    // 获取 historyButton的class, 如果不含有ant-menu-submenu-open类，说明它是收起状态, 需要点击展开
    if (historyButton instanceof HTMLElement && typeof historyButton.className === 'string') {
      const classList = historyButton.className.split(' ');
      if (!classList.includes('ant-menu-submenu-open')) {
        historyButton.click();
      }
    }

    // 计算下级ul元素数量 - 确保historyButton是Element类型
    if (historyButton instanceof Element) {
      const childUlElements = Array.from(historyButton.querySelectorAll(':scope > ul'));
      return childUlElements.length;
    }

    return 0;
  });
}

async function chooseBestMode(page: Page) {
  const modelsPriority = ["Coherent"];  // "Coherent" "Accurate" "Insightful" "Smart" 
  let quotaAvailable = false;

  for (const modelName of modelsPriority) {
    // 先获取按钮元素，保持鼠标位置
    const modelButton = page.locator('::-p-xpath(//div[@class="chat-right-buttons"]/button[contains(@class, "model-selection")][//span[text()="Smart" or text()="Insightful" or text()="Coherent" or text()="Accurate" or text()="Secure" or text()="Robust"]])');
    await modelButton.click();
    log.info("Clicked model choose button");

    // // 等待下拉菜单出现
    // await page.waitForSelector(`::-p-xpath(//ul[contains(@class, "ant-dropdown-menu")]`, { visible: true, timeout: 1000 });
    // log.info("Dropdown menu appeared");

    // 直接在下拉菜单中查找并点击对应的选项，不移动鼠标
    const modelOption = page.locator(`::-p-xpath(//li[contains(@class, "ant-dropdown-menu-item")]//span[text()="${modelName}"])`);
    await modelOption.click();
    log.info(`Clicked model li of ${modelName}`);

    await page.waitForSelector('::-p-text(messages left for today)')
    const spanElementHandle = await page.$('::-p-text(messages left for today)');
    const leftMessageCountText = await spanElementHandle?.evaluate(element => element.textContent);
    const leftMessageCount = leftMessageCountText?.split('/')[0].trim();
    const messageTotalQuota = leftMessageCountText?.split('/')[1].trim();
    log.info(`Found span with text containing "messages left for today", count = ${leftMessageCount}`);
    if (leftMessageCount && parseInt(leftMessageCount) > 0 && messageTotalQuota) {
      quotaAvailable = true;
      // todayHistoryLengthBeforeJob = await getTodaySiblingsCount(page);
      break;
    }
  }

  if (!quotaAvailable) {
    throw new Error("No quota available for any model");
  }
}

async function setClipboardPermission(browser: Browser, domainUrl: string = 'https://gpt.company.example.com') {
  const context = browser.defaultBrowserContext();
  try {
    await context.overridePermissions(domainUrl, ['clipboard-read', 'clipboard-sanitized-write', 'clipboard-write']);
    return true;
  } catch (error) {
    log.error('Failed to set clipboard permissions:' + error);
    return false;
  }
}

async function getOutputMessageBubbleFromClipboard(page: Page, browser: Browser) {
  // 设置剪贴板权限
  const permissionGranted = await setClipboardPermission(browser);
  if (!permissionGranted) {
    log.error('Clipboard permission not granted');
    return null;
  }
  // 创建一个可清理的对话框处理器
  const dialogHandler = async (dialog: { message: () => string | string[]; accept: () => any; dismiss: () => any; }) => {
    try {
      if (dialog.message().includes('clipboard') || dialog.message().includes('Clipboard')) {
        await dialog.accept();
        log.info('Automatically allowed clipboard permission');
      } else {
        await dialog.dismiss();
        log.info('Automatically denied non-clipboard permission');
      }
    } catch (error) {
      log.error('Dialog handling failed');
    }
  };

  // 添加事件监听器
  page.on('dialog', dialogHandler);

  try {
    // 在点击复制按钮前，先清空剪贴板
    await page.evaluate(async () => {
      try {
        if (navigator.clipboard) {
          await navigator.clipboard.writeText('');
        }
      } catch (error) {
        log.warn('Failed to clear clipboard, but continuing...');
      }
    });

    // 尝试查找并点击复制按钮
    let copyButton: ElementHandle | null = null;
    try {
      const copyButtonSelector = '.copy-button';
      copyButton = await page.waitForSelector(copyButtonSelector, { timeout: 2000 });
    } catch (error) {
      log.error('Copy button not found');
      return null;
    }

    if (!copyButton) {
      log.error('Copy button not found');
      return null;
    }

    // 获取复制前的剪贴板内容作为基准
    const clipboardBefore = await page.evaluate(async () => {
      try {
        if (navigator.clipboard) {
          return await navigator.clipboard.readText();
        }
        return '';
      } catch (error) {
        return '';
      }
    });

    try {
      await copyButton.evaluate(el => (el as HTMLElement).click());
      log.info('✅ Copy button clicked successfully');
    } catch (error) {
      log.error('Failed to click copy button:' + error);
      return null;
    }

    try {
      // 2. 等待“对勾”图标出现
      const checkmarkIconSelector = '.copy-button div[aria-label="icon"][data-ccfk-icon-name="tick.svg"]';
      await page.waitForSelector(checkmarkIconSelector, { timeout: 5000 });
      log.info('Checkmark icon detected!');

      // 3. 由于状态是短暂的，接着等待它恢复原状
      const originalIconSelector = '.copy-button div[aria-label="icon"][data-ccfk-icon-name="copy.svg"]';
      await page.waitForSelector(originalIconSelector, { timeout: 5000 });
      log.info('Checkmark icon reverted to Copy icon!');
    } catch (error) {
      if (error instanceof Error) {
        log.error('Icon state change not detected within time:' + error.message);
      } else {
        log.error('Icon state change not detected within time:' + error);
      }
      return null;
    }

    const maxPollingAttempts = 10;
    const pollingInterval = 500;
    let messageBubble: string | null = null;

    for (let i = 0; i < maxPollingAttempts; i++) {
      await new Promise(resolve => setTimeout(resolve, pollingInterval));

      const currentClipboard = await page.evaluate(async () => {
        try {
          if (navigator.clipboard) {
            return await navigator.clipboard.readText();
          }
          return null;
        } catch (error) {
          return null;
        }
      });

      // 检查剪贴板内容是否发生变化且不为空
      if (currentClipboard &&
        currentClipboard !== clipboardBefore &&
        currentClipboard.trim().length > 0 &&
        currentClipboard.includes('review-container')) {
        messageBubble = currentClipboard;
        log.info(`✅ Clipboard content detected after ${(i + 1) * pollingInterval}ms`);
        break;
      }
      log.info(`Polling attempt ${i + 1}: Clipboard content not ready yet...`);
    }

    // // 使用现代Clipboard API从页面剪贴板获取内容
    // const messageBubble = await page.evaluate(async () => {
    //   try {
    //     if (!navigator.clipboard) {
    //       console.error('Clipboard API not supported in this browser environment');
    //       return null;
    //     }
    //     return await navigator.clipboard.readText();
    //   } catch (error) {
    //     console.error('Failed to read clipboard content:', error);
    //     return null;
    //   }
    // });

    if (messageBubble) {
      log.info('✅ Clipboard read successfully');
    }
    return messageBubble;
  } finally {
    // 确保事件监听器被移除，防止内存泄漏
    page.off('dialog', dialogHandler);
  }
}

/**
 * 提取 HTML 中的所有代码块中的原始代码字符
 * @param html HTML 字符串
 * @returns 所有代码块的纯文本内容数组
 */
// export function extractCodeFromHtml(html: string): string[] {
//   const $ = cheerio.load(html);
//   const codeBlocks: string[] = [];

//   $('div.custom-syntax-highlighter > code').each((_, el) => {
//     let codeContent = '';

//     // 遍历每一行，去除行号的<span>，并把剩下的代码包括换行符拼接起来
//     $(el).children('span').each((_, lineContainer) => {
//       const lineContent = $(lineContainer).clone()
//         .find('span.linenumber').remove().end()
//         .text();

//       codeContent += lineContent;
//     });

//     codeBlocks.push(codeContent);
//   });

//   return codeBlocks;
// }

async function scrollToBottomSmooth(page: Page) {
  await page.evaluate(() => {
    window.scrollTo({
      top: document.body.scrollHeight,
      behavior: 'smooth'
    });
  });
}

async function getOutputMessageBubbleFromDom(page: Page) {
  try {
    const historyButtonXPath = '::-p-xpath(//ul/li[.//span[text()="Chat History"]]/ul[1])';
    await page.click(historyButtonXPath);
    await new Promise(resolve => setTimeout(resolve, 10000));
    await scrollToBottomSmooth(page);
  } catch (error) {
    log.error(`Failed to get output message bubble from DOM: ${(error as Error).message}`);
    return null;
  }
  const messageBubbleSelector = 'div#message-bubble0';
  const messageBubbleNode = await page.waitForSelector(messageBubbleSelector, { timeout: 1000 });
  if (!messageBubbleNode) {
    log.error('No <div id="message-bubble0"> element found in DOM');
    return null;
  }
  const messageBubble = await messageBubbleNode.evaluate(node => node.outerHTML);
  if (!messageBubble) {
    log.error('<div id="message-bubble0"> element has no outerHTML property');
    return null;
  }
  log.info('✅ DOM read <div id="message-bubble0"> successfully');

  // 验证HTML格式正确性
  try {
    // 使用JSDOM解析HTML内容
    const dom = new JSDOM(messageBubble);
    const document = dom.window.document;

    // 实现需求: **Never** place any HTML tags (e.g., `<h4>`, `<p>`, `<div>`, `<strong>`, `<span>`, `<ul>`, `<ol>`, `<li>`, `<pre>`, `<code>`, etc.) **inside** a `<code>` tag.
    const codeElements = document?.querySelectorAll('code.language-cpp');
    let hasHtmlTags = false;
    if (codeElements) {
      for (const codeElement of codeElements) {
        // 检查code标签内是否包含HTML标签
        const forbiddenTags = ['h4', 'p', 'div', 'strong', 'span', 'ul', 'ol', 'li', 'pre', 'code'];

        // 检查是否有任何禁止的标签在code元素内
        for (const tag of forbiddenTags) {
          if (codeElement.querySelector(tag)) {
            log.error(`HTML格式不符合预期结构要求: <code>标签内不应包含${tag}标签`);
            hasHtmlTags = true;
            break;
          }
        }

        const forbiddenTagsWithAngleBrackets = ['<h4>', '<p>', '<div>', '<strong>', '<span>', '<ul>', '<ol>', '<li>', '<pre>', '<code>'];
        // 检查codeElement.textContent是否包含禁止的标签
        for (const tag of forbiddenTagsWithAngleBrackets) {
          if (codeElement.textContent && codeElement.textContent.includes(tag)) {
            log.error(`HTML格式不符合预期结构要求: <code>标签内不应包含${tag}标签`);
            hasHtmlTags = true;
            break;
          }
        }
      }
    }

    if (hasHtmlTags) {
      return null;
    }

    // 检查必要的结构是否存在且格式正确
    const reviewContainer = document.querySelector('div.review-container');
    const thinkingHeading = reviewContainer?.querySelector(':scope > h3.h3-style');
    const thinkingContainer = reviewContainer?.querySelector(':scope > div.thinking');
    const reportHeading = reviewContainer?.querySelector(':scope > div > h3.h3-style');

    // 验证关键元素
    if (!reviewContainer || !thinkingHeading || !thinkingContainer || !reportHeading) {
      log.error('HTML structure does not meet expected requirements');
      log.error('reviewContainer:' + !!reviewContainer);
      log.error('thinkingHeading:' + !!thinkingHeading);
      log.error('thinkingContainer:' + !!thinkingContainer);
      log.error('reportHeading:' + !!reportHeading);
      log.error('reviewContainer innerHTML:' + reviewContainer?.innerHTML);
      return null;
    }

    // 验证HTML标签是否正确闭合(JSDOM已经隐式验证了这点，如果解析成功就表明基本格式正确)
    log.info('✅ HTML format validation passed');
  } catch (error) {
    log.error('Invalid HTML format:' + error);
  }
  return messageBubble;
}

// /** Legacy method to wait for output to finish */
// async function waitOutputFinish(page: Page) {
//     try {
//         page.on('console', async (msg) => {
//             const args = await Promise.all(msg.args().map(arg => arg.jsonValue().catch(() => arg)));
//             console.log('PAGE LOG:', ...args);
//         });

//         // // 确保元素存在
//         // await page.waitForSelector('h5 > code > em');

//         // // 重置全局变量
//         // await page.evaluate(() => {
//         //     window.__prevOutputLength = undefined;
//         //     window.__stableCount = 0;
//         // });
//         try {
//             await page.waitForFunction(
//                 // const selector = 'div#message-bubble0';
//                 // const messageBubbleNode = document.querySelector(selector);

//                 // if (!messageBubbleNode || !messageBubbleNode.outerHTML) return false;

//                 // console.log('Checking output stability...');
//                 // const currentOutputLength = messageBubbleNode.outerHTML.length;
//                 // console.log('Current output length:', currentOutputLength);
//                 // if (window.__prevOutputLength === undefined) {
//                 //     window.__prevOutputLength = currentOutputLength;
//                 //     window.__stableCount = 0;
//                 // }

//                 // if (currentOutputLength === window.__prevOutputLength) {
//                 //     window.__stableCount = (window.__stableCount || 0) + 1;
//                 // } else {
//                 //     window.__stableCount = 0;
//                 // }

//                 // window.__prevOutputLength = currentOutputLength;
//                 // console.log('Stable count:', window.__stableCount);
//                 // return window.__stableCount >= 3;

//                 () => {
//                     const em = document.querySelector('h5 > code > em');
//                     console.log('EM text:', em?.textContent);
//                     return em?.textContent?.includes('This is an AI generated response using');
//                 },
//                 { polling: 500, timeout: 30000 }
//             );
//             console.log('Success!');
//         } catch (error) {
//             console.error('Wait failed:', (error as Error).message);
//             const errorState = await page.evaluate(() => !!document.querySelector('div[class*="error"]'));
//             if (errorState) {
//                 console.log('Reloading due to error state...');
//                 await page.reload({ waitUntil: 'networkidle0' });
//                 await page.waitForFunction(
//                     () => {
//                         const em = document.querySelector('h5 > code > em');
//                         return em?.textContent?.includes('This is an AI generated response using');
//                     },
//                     { polling: 500, timeout: 30000 }
//                 );
//             } else {
//                 throw error;
//             }
//         }
//     } catch (error) {
//         console.error('Error waiting for output to finish:', error);
//         throw error;
//     }
// }

let highlighterPromise: Promise<Highlighter> | null = null;
let highlighterInstance: Highlighter | null = null;

const THEME_NAME = 'github-dark';
const LANG_NAME = 'cpp';

/**
 * 获取或创建 Shiki highlighter 实例 (单例模式)
 * 这个函数确保 highlighter 只被初始化一次。
 */
async function getHighlighter(): Promise<Highlighter> {
  if (highlighterInstance) {
    return highlighterInstance;
  }

  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: [THEME_NAME],  // 加载主题
      langs: [LANG_NAME]
    }).then(highlighter => {
      highlighterInstance = highlighter;
      return highlighter;
    }).catch(error => {
      // 如果初始化失败，重置 promise 以便下次调用时可以重试
      highlighterPromise = null;
      log.error("Failed to initialize highlighter");
      throw error; // 重新抛出错误
    });
  }
  return highlighterPromise;
}

/**
 * 使用 Shiki 高亮 C++ 代码。
 * 这个函数会复用 highlighter 实例以提高性能。
 * @param code 要高亮的 C++ 代码字符串
 * @returns 返回高亮后的 HTML 字符串，如果发生错误则返回原始代码
 */
export async function highlightCpp(code: string): Promise<string> {
  try {
    const highlighter = await getHighlighter();
    let html = highlighter.codeToHtml(code, {
      lang: LANG_NAME,
      theme: THEME_NAME  // 使用主题
    });
    // // 删除开头的空行
    // html = html.replace(/<code><span class="line"><\/span>\r?\n/, '<code>');
    // // 删除尾部的空行
    // html = html.replace(/<span class="line"><span[^>]*>\s*<\/span><\/span>(?:\r?\n)?<\/code>/, '</code>');
    return html;
  } catch (error) {
    log.error("Error highlighting C++ code:" + error);
    return code; // 返回原始代码或错误提示
  }
}

async function formatMessageBubbleToFormatedHtml(messageBubble: string) {
  // 使用JSDOM提取<style>元素和div .review-container元素
  const dom = new JSDOM(messageBubble);
  const document = dom.window.document;
  const reviewContainerElement = document.querySelector('div.review-container');
  if (!reviewContainerElement) {
    throw new Error('Failed to extract <div class="review-container"> root element');
  }

  // 创建新的HTML文档
  const newDocument = dom.window.document.implementation.createHTMLDocument('C++ Code Review Report');

  // 设置HTML语言属性
  newDocument.documentElement.setAttribute('lang', 'en');

  // 清空并重建head元素
  while (newDocument.head.firstChild) {
    newDocument.head.removeChild(newDocument.head.firstChild);
  }

  // 添加meta标签
  const metaCharset = newDocument.createElement('meta');
  metaCharset.setAttribute('charset', 'UTF-8');
  newDocument.head.appendChild(metaCharset);

  // 添加title
  const title = newDocument.createElement('title');
  title.textContent = 'C++ Code Review Report';
  newDocument.head.appendChild(title);

  // // 添加初始化脚本
  // const initScript = newDocument.createElement('script');
  // initScript.textContent = `
  //   document.addEventListener("DOMContentLoaded", function () {
  //     Prism.highlightAll();
  //   });
  //   `;
  // newDocument.head.appendChild(initScript);

  // 添加样式
  const styleElement = document.createElement('style');
  styleElement.textContent = style;
  newDocument.head.appendChild(styleElement);

  // // 提取<div class="code-container">元素，调用extractCodeFromHtml函数，并用提取后的代码块内容替换到原来的位置
  // const codeContainers = reviewContainer.querySelectorAll('div.code-container');
  // if (codeContainers && codeContainers.length > 0) {
  //   Array.from(codeContainers).reverse().forEach(container => {
  //     // 提取代码块内容
  //     const extractedCodes = extractCodeFromHtml(container.outerHTML);
  //     const parent = container.parentElement;

  //     // 如果成功提取到代码内容
  //     if (extractedCodes.length > 0 && parent && parent.tagName.toLowerCase() === 'div') {
  //       // 创建新的代码容器
  //       const newContainer = document.createElement('div');
  //       newContainer.className = 'code-container';

  //       // 为每段提取的代码创建pre和code元素
  //       extractedCodes.forEach(codeContent => {
  //         const pre = document.createElement('pre');
  //         pre.setAttribute('style', 'white-space: pre-wrap; word-wrap: break-word; overflow-wrap: break-word');
  //         const code = document.createElement('code');
  //         code.className = 'language-cpp';
  //         code.textContent = codeContent; // 使用textContent防止XSS
  //         pre.appendChild(code);
  //         newContainer.appendChild(pre);
  //       });
  //       parent.replaceChild(newContainer, container);
  //     }
  //   });
  // }

  // 如果第一个和最后一个element是<p>"</p>，则删除
  const firstElement = reviewContainerElement.firstElementChild;
  const lastElement = reviewContainerElement.lastElementChild;
  if (firstElement && firstElement.tagName.toLowerCase() === 'p' && firstElement.textContent === '"' &&
    lastElement && lastElement.tagName.toLowerCase() === 'p' && lastElement.textContent === '"') {
    reviewContainerElement.removeChild(lastElement);
    reviewContainerElement.removeChild(firstElement);
  }

  // 在pre标签中添加code标签
  const preElements = reviewContainerElement.querySelectorAll('pre');
  if (preElements && preElements.length > 0) {
    for (const pre of Array.from(preElements).reverse()) {
      // 如果pre标签中已经有code标签，则不处理
      if (pre.querySelector('code')) continue;
      if (!pre.textContent) continue;
      //   // 创建新的code标签
      //   const code = newDocument.createElement('code');
      //   code.textContent = pre.textContent; // 更安全，避免XSS
      //   code.setAttribute('class', 'language-cpp');
      //   pre.innerHTML = '';
      //   pre.setAttribute('style', 'white-space: pre-wrap; word-wrap: break-word; overflow-wrap: break-word');
      //   pre.removeAttribute('class');
      //   pre.appendChild(code);
      // });

      // 用生成的代码高亮HTML(<pre><code>)替换掉原来的<pre>标签
      const preCodeHtmlStr = await highlightCpp(pre.textContent);
      const tempDiv = newDocument.createElement('div');
      tempDiv.innerHTML = preCodeHtmlStr;
      const newPre = tempDiv.querySelector('pre');
      if (!newPre) continue;
      pre.replaceWith(newPre);
    }
  }

  // 如果<code class="language-cpp">标签存在，检查父节点是不是<pre>标签。如果不是，通过highlightCpp函数高亮代码，并替换掉原来的<code>标签
  const codeElements = reviewContainerElement.querySelectorAll('code.language-cpp');
  // 反向遍历，避免在循环中修改DOM导致的问题
  if (codeElements && codeElements.length > 0) {
    for (const code of Array.from(codeElements).reverse()) {
      const parent = code.parentElement;
      if (parent && parent.tagName.toLowerCase() !== 'pre') {
        // const pre = newDocument.createElement('pre');
        // pre.setAttribute('style', 'white-space: pre-wrap; word-wrap: break-word; overflow-wrap: break-word');
        // code.setAttribute('class', 'language-cpp');
        // pre.appendChild(code.cloneNode(true));
        // parent.replaceChild(pre, code);
        if (!code.textContent) continue;
        const highlightedCode = await highlightCpp(code.textContent);
        const tempDiv = newDocument.createElement('div');
        tempDiv.innerHTML = highlightedCode;
        const newPre = tempDiv.querySelector('pre');
        if (!newPre) continue;
        parent.replaceChild(newPre, code);
      }
    }
  }

  // 提取<div class="language-cpp">元素，提取里面的代码块内容通过highlightCpp生成<pre><code>，最后替换掉原来的<div class="language-cpp">元素
  const languageCppElements = reviewContainerElement.querySelectorAll('div.example > div.language-cpp');
  if (languageCppElements && languageCppElements.length > 0) {
    // 反向遍历，确保替换时不会影响后续元素的索引
    for (const container of Array.from(languageCppElements).reverse()) {
      const parent = container.parentElement;
      if (!parent) continue;
      const parentClone = parent.cloneNode(true);
      // 收集代码片段
      const codeSegments = [];
      let nonPTagContent = '';

      // 处理所有子节点
      for (const node of Array.from(container.childNodes)) {
        if (node.nodeName.toLowerCase() === 'p') {
          // 保存之前的非 p 标签内容
          if (nonPTagContent) {
            codeSegments.push(nonPTagContent);
            nonPTagContent = '';
          }
          // 保存 p 标签内容
          if (node.textContent) {
            codeSegments.push(node.textContent);
          }
        } else {
          // 累积非 p 标签内容
          nonPTagContent += node.textContent || '';
        }
      }

      // 保存最后的非 p 标签内容
      if (nonPTagContent) {
        codeSegments.push(nonPTagContent);
      }

      // 为每个代码段创建 code 元素
      for (const segment of codeSegments) {
        // const code = document.createElement('code');
        // code.className = 'language-cpp';
        // code.textContent = segment;
        // pre.appendChild(code);
        const highlightedCode = await highlightCpp(segment);
        const tempDiv = newDocument.createElement('div');
        tempDiv.innerHTML = highlightedCode;
        const newPre = tempDiv.querySelector('pre');
        if (!newPre) continue;
        // 给新的pre标签设置margin-top: 10px 和 overflow-wrap: normal
        const currentStyle = newPre.getAttribute('style') || '';
        newPre.setAttribute('style', currentStyle + (currentStyle ? '; ' : '') + 'margin-top: 10px; white-space: pre-wrap; overflow-wrap: normal');
        parentClone.appendChild(newPre);
      }
      const containerClone = (parentClone as Element).querySelector('div.language-cpp');
      // 删除原始的<div class="language-cpp">元素
      if (containerClone) {
        parentClone.removeChild(containerClone);
      }
      // 替换原始元素
      if (parentClone.firstChild) {
        parent.replaceWith(parentClone);
      }
    }
  }

  // 将review-container元素添加到body
  newDocument.body.appendChild(reviewContainerElement.cloneNode(true));

  // 返回完整的HTML字符串
  const rawHtml = '<!DOCTYPE html>\n' + newDocument.documentElement.outerHTML;
  return prettier.format(rawHtml, {
    parser: 'html',
    printWidth: 100,
    tabWidth: 2,
    useTabs: false
  });
}

async function waitOutputFinish(page: Page) {
  const stableSelector_one = '::-p-xpath(//div[@class="chat-message"]//div[@class="message-bubble"]//code[contains(text(), "AI generated response using ")])'
  const stableSelector_two = '::-p-xpath(//strong[contains(text(), "CompanyGPT")])';
  const outputSelector = 'div#message-bubble0';
  const historyButtonXPath = '::-p-xpath(//ul/li[.//span[text()="Chat History"]]/ul[1])'
  let reloadAttempts = 0;
  const maxReloadAttempts = 1;
  while (true) {
    try {
      await waitForDomStable(page, { selector_one: stableSelector_one, selector_two: stableSelector_two, stableTime: 10000, timeout: 300000 });
      await page.waitForSelector(outputSelector, { timeout: 20000 });
      const todayHistoryLengthAfterJob = await getChatHistoryCount(page);
      if (todayHistoryLengthAfterJob - todayHistoryLengthBeforeJob === 1) {
        return;
      } else {
        throw new Error('New output NOT generated');
      }
    } catch (error) {
      log.error('Waiting for output failed: ' + (error as Error).message);
      if (reloadAttempts >= maxReloadAttempts) {
        throw new Error('Max reload attempts reached');
      }
      try {
        log.info('Reloading page ...');
        await page.reload({ waitUntil: 'domcontentloaded' });
        reloadAttempts++;
        const todayHistoryLengthAfterJob = await getChatHistoryCount(page);
        if (todayHistoryLengthAfterJob - todayHistoryLengthBeforeJob === 1) {
          await page.click(historyButtonXPath);
          await new Promise(resolve => setTimeout(resolve, 10000));
          await scrollToBottomSmooth(page);
          await page.screenshot({ path: `${screenshotPath}-2.png` });
        } else {
          throw new Error('New output NOT generated after reload');
        }
      } catch (error) {
        throw new Error(`Reloading page failed:  ${(error as Error).message}`);
      }
    }
  }
}

async function removeHistoryFromUi(page: Page) {
  while (true) {
    try {
      const chatHistoryButton = await page.$(`::-p-xpath(//ul/li[.//span[text()="Chat History"]])`);
      if (!chatHistoryButton) {
        break;
      }
      await chatHistoryButton.hover();
      const dropdownTrigger = await page.$(`::-p-xpath(//ul/li[.//span[text()="Chat History"]]/ul)`);
      if (!dropdownTrigger) {
        break;
      }
      const className = await dropdownTrigger.evaluate(el => el.getAttribute('class'));
      if (className && className.includes('ant-menu-hidden')) {
        if (await dropdownTrigger.isIntersectingViewport()) {
          await dropdownTrigger.click();
        } else {
          await dropdownTrigger.scrollIntoView();
          await dropdownTrigger.click();
        }
      }
      // 继续找dropdownTrigger的子元素中div[@class="chat-history-scroll"]中的第一个li元素，找到非直接子元素button
      const firstHistoryItem = await page.$('::-p-xpath(//ul/li[.//span[text()="Chat History"]]/ul//div[@class="chat-history-scroll"]/li[1]//button)');
      if (!firstHistoryItem) {
        break;
      }
      await firstHistoryItem.click();
      await page.locator('::-p-xpath(//ul/li/span[text()="Delete"])').click();
      await page.locator('::-p-xpath(//button[.//span[text()="Delete anyway"]])').click();
    } catch (error) {
      log.error(`Error removing history item: ` + error);
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
}

async function waitForHomePageReady(page: Page) {
  log.info('Waiting for home page to be ready...');
  await page.waitForSelector('::-p-xpath(//ul/li/span[text()="New Chat"])', { timeout: 5000 });
}

interface WaitForDomStableOptions {
  selector_one?: string | null;
  selector_two?: string | null;
  stableTime?: number;
  checkInterval?: number;
  timeout?: number;
}

async function waitForDomStable(page: Page, options: WaitForDomStableOptions = {}) {
  const {
    selector_one = null,
    selector_two = null,
    stableTime = 5000,
    checkInterval = 1000,
    timeout = 10000
  } = options;

  log.info(`Waiting for DOM to stabilize (timeout: ${timeout}ms, stableTime: ${stableTime}ms)`);

  // 选择器检测部分保持不变
  if (selector_one) {
    log.info(`Waiting for selector: ${selector_one}`);
    try {
      await page.waitForSelector(selector_one, { timeout });
    } catch (error) {
      if (error instanceof TimeoutError || (error instanceof ProtocolError && error.message.includes('Runtime.callFunctionOn timed out.'))) {
        log.error(`Timeout waiting for selector: ${selector_one}`);
      } else {
        log.error(`Error waiting for selector: ${selector_one}`);
      }
      throw error;
    }
  }

  if (selector_two) {
    log.info(`Waiting for selector: ${selector_two}`);
    try {
      await page.waitForSelector(selector_two, { timeout });
    } catch (error) {
      if (error instanceof TimeoutError || (error instanceof ProtocolError && error.message.includes('Runtime.callFunctionOn timed out.'))) {
        log.error(`Timeout waiting for selector: ${selector_two}`);
      } else {
        log.error(`Error waiting for selector: ${selector_two}`);
      }

      throw error;
    }
  }

  log.info('Start waiting for DOM to stabilize');

  // 添加强制稳定超时，避免无限等待
  const forceStableTimeout = Math.min(timeout, 1200000);

  // 增加监控和日志信息
  let stabilityStartTime = Date.now();
  let monitoringInterval = setInterval(() => {
    const elapsed = Date.now() - stabilityStartTime;
    if (elapsed > forceStableTimeout) {
      log.info(`Elapsed ${elapsed}ms, forcibly considered stable`);
      clearInterval(monitoringInterval);
    } else if (elapsed > timeout / 2) {
      log.info(`Waiting for DOM stability: ${elapsed}ms / ${timeout}ms`);
    }
  }, 10000); // 每10秒记录一次

  try {
    // 使用带超时的Promise包装waitForFunction调用
    return await Promise.race([
      page.waitForFunction(
        ({ stableTime, checkInterval, timeout, forceStableTimeout }) => {
          return new Promise((resolve, reject) => {
            const startTime = Date.now();
            let lastMutation = Date.now();
            let significantChanges = 0;

            // 更智能的MutationObserver，只关注重要变化
            const observer = new MutationObserver((mutations) => {
              // 过滤掉不重要的变化，比如样式更改或隐藏元素的变化
              const important = mutations.filter(m => {
                // 忽略class变化和style属性变化
                if (m.type === 'attributes' &&
                  (m.attributeName === 'class' ||
                    m.attributeName === 'style' ||
                    m.attributeName === 'aria-hidden' ||
                    m.attributeName === 'tabindex')) {
                  return false;
                }

                // 忽略隐藏元素的变化
                if (m.target instanceof HTMLElement) {
                  const style = window.getComputedStyle(m.target);
                  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
                    return false;
                  }

                  // 忽略动画和过渡效果导致的变化
                  // 仅当属性变化时，才考虑忽略动画/过渡效果,
                  // 否则，像添加子节点(childList)这样的重要内容变化可能会被错误地忽略。
                  if ((style.transition || style.animation) && m.type === 'attributes') {

                    return false;
                  }

                  // 忽略某些特定元素类型的变化
                  const tagName = m.target.tagName.toLowerCase();
                  if (['svg', 'path', 'g', 'circle', 'rect'].includes(tagName)) {
                    return false;
                  }
                }

                // // 忽略文本节点中的微小变化 (如光标闪烁等)
                // if (m.type === 'characterData' && m.target.nodeValue &&
                //   m.oldValue && Math.abs(m.oldValue.length - m.target.nodeValue.length) < 3) {
                //   return false;
                // }

                return true;
              });

              if (important.length > 0) {
                lastMutation = Date.now();
                significantChanges++;
              }
            });

            observer.observe(document.body, {
              childList: true,
              subtree: true,
              attributes: true,
              characterData: true,
              attributeOldValue: true,
              characterDataOldValue: true
            });

            // 强制稳定超时处理 (无论如何都会结束)
            const forceStableId = setTimeout(() => {
              clearTimeout(forceStableId);
              clearInterval(intervalId);
              observer.disconnect();
              console.log('[Browser] DOM considered stable after force timeout');
              resolve(true);
            }, forceStableTimeout);

            // 定时检查稳定状态
            const intervalId = setInterval(() => {
              const now = Date.now();
              // 如果长时间没有重要变化或总时间过长，视为稳定
              if (now - lastMutation >= stableTime) {
                // 不要重构
                clearInterval(intervalId);
                clearTimeout(forceStableId);
                observer.disconnect();
                console.log(`[Browser] DOM stable after ${now - startTime}ms with ${significantChanges} significant changes`);
                resolve(true);
              }
            }, checkInterval);
          });
        },
        { timeout: timeout + 5000 },
        {
          stableTime,
          checkInterval,
          timeout,
          forceStableTimeout
        }
      ),
      // 添加一个安全超时，确保无论如何都会结束
      new Promise((_resolve, reject) => {
        setTimeout(() => reject(new Error('Safety timeout for DOM stabilization')),
          timeout + 10000);
      })
    ]);
  } catch (error) {
    log.error("DOM stabilization failed:" + (error instanceof Error ? error.message : String(error)));
    return true;
  } finally {
    clearInterval(monitoringInterval);
    log.info("DOM stability check completed");
  }
}

async function checkComeBackPage(page: Page): Promise<boolean> {
  const errorElement = await page.waitForSelector('span ::-p-text(CompanyGPT will be back soon!)', { timeout: 2000 }).catch(() => null);
  if (errorElement) {
    log.error('Error state detected, refreshing page...');
    await page.reload({ waitUntil: 'domcontentloaded' });
    return true;
  }
  return false;
}

async function pageNavigation(page: Page): Promise<void> {
  await page.goto('https://gpt.company.example.com', { waitUntil: 'domcontentloaded' });

  await page.waitForFunction(() => {
    return document.body && document.readyState === 'complete';
  }, { timeout: 10000 }).catch(() => log.warn('Page loading, continuing...'));
}

async function traditionalLogin(page: Page, username: string, password: string): Promise<void> {
  // 输入邮箱
  try {
    await page.waitForSelector('input[type="email"]', { timeout: 2000 });
    await page.locator('input[type="email"]').fill(username);
    await page.locator('input[type="submit"]').click();
    log.info('✅ Email input completed!');
  } catch (error) {
    log.info('No need to input email');
  }
  await waitForDomStable(page, { timeout: 60000 });
  // 关闭Permissions Request页面
  try {
    const acceptButton = await page.waitForSelector('input[type="submit"][value="Accept"]', { timeout: 2000 });
    await acceptButton?.click();
    log.info('✅ Clicked Accept button on Permissions Request page!');
  } catch (error) {
    log.info('Permissions Request page did not appear, skipping click');
  }
  // 输入密码
  try {
    await page.waitForSelector('input[type="password"]', { timeout: 2000 });
    await page.locator('input[type="password"]').fill(password);
    await page.locator('input[type="submit"]').click();
    await waitForDomStable(page, { timeout: 60000 });
    log.info('✅ Password input completed, logged in!');
  } catch (error) {
    log.info('No need to input password');
  }
}

async function oboRequest(page: Page, email: string): Promise<void> {
  const prisma = new PrismaClient();

  try {
    // 方法1: 尝试从数据库直接获取OBO token
    const user = await prisma.user.findUnique({
      where: { email: email },
      select: {
        delegatedAccessToken: true,
        delegatedAccessTokenExpiredOn: true,
        delegatedIdToken: true
      }
    });

    let delegatedAT: string | null = null;
    let delegatedIT: string | null = null;

    const callRefreshApi = async () => {
      log.info('🔄 Calling refresh API to get a new token');
      const sanitizedEmail = sanitizeEmailForCookie(email);
      const response = await fetch('http://localhost:3000/api/auth/refresh', {
        method: 'GET',
        headers: {
          'Cookie': `user_email=${sanitizedEmail}`
        },
        redirect: 'manual'  // 关键：不自动跟随重定向
      });

      // --- 诊断代码开始 ---
      log.info(`API response status: ${response.status}`);
      if (response.status >= 300 && response.status < 400) {
        log.warn(`API returned a redirect to: ${response.headers.get('location')}`);
      }
      // --- 诊断代码结束 ---

      // 检查是否是重定向响应
      if (response.status === 302 || response.status === 307) {
        const location = response.headers.get('location');
        if (location) {
          const url = new URL(location, 'http://localhost:3000');
          const errorParam = url.searchParams.get('error');
          if (errorParam) {
            let errorMessage = `Authentication error: ${errorParam}. Please re-authenticate.`;
            switch (errorParam) {
              case 'refresh_token_expired':
                errorMessage = 'Refresh token has expired. Please re-authenticate by logging in again.';
                break;
              case 'access_token_invalid':
                errorMessage = 'Access token is invalid or expired. A refresh attempt was made, but failed. Please re-authenticate.';
                break;
              case 'obo_access_token_invalid':
                errorMessage = 'OBO (On-Behalf-Of) access token is invalid or expired. Please re-authenticate.';
                break;
              case 'interaction_required':
                errorMessage = 'Token refresh requires interactive authentication (e.g., MFA). Please re-authenticate.';
                break;
              case 'obo_interaction_required':
                errorMessage = 'OBO flow requires additional interactive authentication. Please re-authenticate.';
                break;
              case 'no_user':
              case 'user_not_authenticated':
                errorMessage = 'User not found or not authenticated. Please re-authenticate.';
                break;
              case 'no_account':
                errorMessage = 'No account found in server-side cache. Please re-authenticate.';
                break;
              case 'token_acquisition_failed':
                errorMessage = 'General token acquisition failed. Please re-authenticate.';
                break;
              case 'obo_token_acquisition_failed':
                errorMessage = 'OBO token acquisition failed. Please re-authenticate.';
                break;
              case 'db_update_failed':
                errorMessage = 'Failed to update user token state in the database. Please try again.';
                break;
            }
            throw new Error(errorMessage);
          } else {
            throw new Error('Authentication failed with redirect but no error parameter.');
          }
        } else {
          throw new Error('Authentication failed with redirect but no location header.');
        }
      }

      if (!response.ok) {
        throw new Error(`API refresh failed: ${response.status} ${response.statusText}`);
      }

      const updatedUser = await prisma.user.findUnique({
        where: { email: email },
        select: {
          delegatedAccessToken: true,
          delegatedIdToken: true
        }
      });

      if (!updatedUser || !updatedUser.delegatedAccessToken) {
        throw new Error('Failed to get refreshed OBO token from database');
      }

      delegatedAT = updatedUser.delegatedAccessToken;
      delegatedIT = updatedUser.delegatedIdToken;
      log.info('✅ Token refreshed successfully');
    };

    if (user && user.delegatedAccessToken && user.delegatedAccessTokenExpiredOn) {
      const expiryTime = new Date(user.delegatedAccessTokenExpiredOn).getTime();
      const currentTime = Date.now();
      const fiveMinutesInMs = 5 * 60 * 1000;

      if (expiryTime > currentTime + fiveMinutesInMs) {
        log.info('✅ Using cached OBO token from database');
        delegatedAT = user.delegatedAccessToken;
        delegatedIT = user.delegatedIdToken;
      } else {
        await callRefreshApi();
      }
    } else {
      await callRefreshApi();
    }

    if (!delegatedAT || !delegatedIT) {
      const error = new Error('Failed to obtain a valid delegated access token.');
      log.error(error.message);
      throw error;
    }

    // 构造重定向URL
    const params = new URLSearchParams({
      access_token: delegatedAT,
      id_token: delegatedIT,
      token_type: "Bearer",
      expires_in: "3600",
    });

    // 从环境变量中获取DELEGATED_REDIRECT_URI，默认为https://gpt.company.example.com/Auth
    const redirectUri = process.env.DELEGATED_REDIRECT_URI || 'https://gpt.company.example.com/Auth';
    log.info('Redirect URI: ' + redirectUri);
    const redirectUrl = `${redirectUri}#${params.toString()}`;
    log.info('🚀 Navigating to Company GPT with OBO token');
    await page.goto(redirectUrl);

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log.error(`OBO authentication failed: ${errorMessage}`);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * 获取用户设置（GPT 来源和 LLM 模式）
 */
async function getUserSettings(email: string): Promise<{ preferredGPTSource: string; preferredLLMMode: string }> {
  const sanitizedEmail = sanitizeEmailForCookie(email);
  const response = await fetch('http://localhost:3000/api/settings', {
    method: 'GET',
    headers: {
      'Cookie': `user_email=${sanitizedEmail}`
    }
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch user settings: ${response.status} ${response.statusText}`);
  }

  const settings = await response.json() as { preferredGPTSource: string; preferredLLMMode: string };
  log.info(`User settings: GPT Source = ${settings.preferredGPTSource}, LLM Mode = ${settings.preferredLLMMode}`);

  return {
    preferredGPTSource: settings.preferredGPTSource,
    preferredLLMMode: settings.preferredLLMMode
  };
}

/**
 * 通过 API 方式进行代码审查
 */
async function mainWithApi(email: string, modelName: string): Promise<number> {
  log.info('User email: ' + email);
  log.info(`Using model: ${modelName}`);

  try {
    // 从环境变量获取 Copilot 服务 URL
    const copilotServiceUrl = process.env.COPILOT_SERVICE_URL || 'http://localhost:8081';

    // 检查模型名是否包含 "codex"（不区分大小写），如果是则使用 /v1/responses API
    const useResponsesApi = modelName.toLowerCase().includes('codex');
    const endpoint = useResponsesApi ? '/v1/responses' : '/v1/chat/completions';
    const apiUrl = `${copilotServiceUrl}${endpoint}?email=${encodeURIComponent(email)}`;

    log.info(`Calling API: ${apiUrl}`);

    // 根据 API 类型构建不同的请求体
    let requestBody: any;
    if (useResponsesApi) {
      // Responses API 使用 input 字段，可以是字符串或数组
      // 设置 stream: false 确保返回非流式响应，因为当前代码使用 json() 解析，只支持非流式
      // 增加 max_output_tokens 以避免响应被截断（codex 模型可能需要更多 token）
      requestBody = {
        model: modelName,
        input: [{ role: "user", content: inputContent }],
        max_output_tokens: 16000,
        stream: false
      };
    } else {
      // Chat Completions API 使用 messages 字段
      requestBody = {
        model: modelName,
        messages: [{ role: "user", content: inputContent }],
        max_tokens: 5000
      };
    }

    const apiResponse = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });

    if (!apiResponse.ok) {
      throw new Error(`API call failed: ${apiResponse.status} ${apiResponse.statusText}`);
    }

    // 检查响应类型，如果意外返回流式响应则报错
    const contentType = apiResponse.headers.get('content-type') || '';
    if (contentType.includes('text/event-stream')) {
      throw new Error('Received streaming response but expected non-streaming. This should not happen when stream: false is set.');
    }

    let apiResult: {
      // Responses API 格式
      output_text?: string;
      output?: Array<{
        type?: string;
        content?: Array<{
          type?: string;
          text?: string;
          refusal?: string;
          [key: string]: any;
        }>;
        [key: string]: any;
      }>;
      // Chat Completions API 格式
      choices?: Array<{ message?: { content: string }; text?: string }>;
      text?: string;
      [key: string]: any;
    };
    try {
      apiResult = await apiResponse.json() as typeof apiResult;
    } catch (jsonError) {
      throw new Error(`Failed to parse API response: ${jsonError instanceof Error ? jsonError.message : String(jsonError)}`);
    }

    // 提取返回的文本内容
    let responseText: string;
    if (useResponsesApi) {
      // 检查响应是否完整
      const status = (apiResult as any).status;
      const incompleteDetails = (apiResult as any).incomplete_details;
      if (status === 'incomplete' && incompleteDetails) {
        const reason = incompleteDetails.reason || 'unknown';
        throw new Error(`Response incomplete due to: ${reason}. Consider increasing max_output_tokens.`);
      }

      // Responses API 返回 output_text 字段
      if (apiResult.output_text) {
        responseText = apiResult.output_text;
      } else if (apiResult.output && Array.isArray(apiResult.output) && apiResult.output.length > 0) {
        // 如果 output_text 不存在，从 output 数组中提取文本
        const textParts: string[] = [];

        for (const item of apiResult.output) {
          // 处理 type: "message" 的项
          if (item.type === 'message') {
            if (Array.isArray(item.content)) {
              for (const block of item.content) {
                if (block.type === 'output_text' && block.text) {
                  textParts.push(block.text);
                } else if (block.type === 'refusal' && block.refusal) {
                  textParts.push(block.refusal);
                } else if (block.text && typeof block.text === 'string') {
                  // 备用：直接提取 text 字段
                  textParts.push(block.text);
                }
              }
            } else if (typeof item.content === 'string') {
              // content 可能是字符串
              textParts.push(item.content);
            }
          } else if (item.type === 'reasoning') {
            // 处理 reasoning 类型，尝试从 summary 中提取文本
            if (Array.isArray((item as any).summary)) {
              for (const summaryBlock of (item as any).summary) {
                if (summaryBlock.text && typeof summaryBlock.text === 'string') {
                  textParts.push(summaryBlock.text);
                }
              }
            }
          }

          // 备用：直接提取 text 字段（适用于任何类型）
          if (item.text && typeof item.text === 'string') {
            textParts.push(item.text);
          }

          // 备用：尝试提取 content 字段（如果是字符串）
          if (typeof item.content === 'string') {
            textParts.push(item.content);
          }
        }

        if (textParts.length > 0) {
          responseText = textParts.join('\n');
        } else {
          // 检查是否只有 reasoning 但没有实际输出
          const hasOnlyReasoning = apiResult.output?.every(item => item.type === 'reasoning');
          if (hasOnlyReasoning) {
            const error = new Error('Response contains only reasoning but no actual text output. The response may be incomplete or truncated.');
            (error as any).responseData = apiResult;
            throw error;
          }

          // 在错误中包含响应结构以便调试
          const error = new Error('Unexpected Responses API response format: no output_text or extractable content found');
          (error as any).responseData = apiResult;
          throw error;
        }
      } else {
        // 在错误中包含响应结构以便调试
        const error = new Error('Unexpected Responses API response format: no output_text or output found');
        (error as any).responseData = apiResult;
        throw error;
      }
    } else {
      // Chat Completions API 返回 choices 数组
      if (apiResult.choices && apiResult.choices[0]) {
        // GitHub Copilot 格式: choices[0].message.content
        if (apiResult.choices[0].message && apiResult.choices[0].message.content) {
          responseText = apiResult.choices[0].message.content;
        }
        // 备用格式: choices[0].text
        else if (apiResult.choices[0].text) {
          responseText = apiResult.choices[0].text;
        } else {
          throw new Error('Unexpected API response format: choices exists but no content found');
        }
      } else if (apiResult.text) {
        responseText = apiResult.text;
      } else {
        throw new Error('Unexpected API response format');
      }
    }

    // 格式化输出（保持与原有格式一致）
    const htmlContent = await formatMessageBubbleToFormatedHtml(responseText);
    writeOutputFile(htmlContent);

    return 0;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log.error('API method failed: ' + errorMessage);

    // 如果错误包含响应数据，记录完整的响应结构以便调试
    if (error instanceof Error && (error as any).responseData) {
      log.error('Response data:', JSON.stringify((error as any).responseData, null, 2));
    }

    throw error;
  }
}

/**
 * 通过浏览器自动化方式进行代码审查
 */
async function mainWithBrowser(): Promise<number> {
  // 检查认证参数：要么提供email参数（OBO），要么提供username和password（传统登录）
  const email = options.email;
  const username = process.env.COMPANY_GPT_USERNAME;
  const password = process.env.COMPANY_GPT_PASSWORD;

  if (!email && (!username || !password)) {
    throw new Error("Either --email parameter (for OBO) or both COMPANY_GPT_USERNAME and COMPANY_GPT_PASSWORD environment variables (for traditional login) must be provided")
  }

  log.info('Headless mode: ' + options.headless);
  if (email) {
    log.info('Using OBO authentication with email: ' + email);
  } else {
    log.info('Using traditional authentication with username: ' + username);
  }

  // 准备浏览器启动参数
  const launchArgs = [
    '--no-sandbox',
    '--disable-background-networking',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-popup-blocking',
    '--disable-sync',
    '--disable-default-apps',
    '--disable-component-update',
    '--disable-client-side-phishing-detection',
    '--metrics-recording-only',
    '--safebrowsing-disable-auto-update',
    '--disable-password-store',
    '--password-store=basic',
    '--disable-save-password-bubble',
    '--disable-setuid-sandbox',
    '--no-first-run',               // 禁用首次运行向导
    '--no-default-browser-check',   // 禁用默认浏览器检查
    '--start-maximized',
    '--restore-last-session=false', // 禁止恢复上次会话
    '--disable-features=CloudMessaging,VoiceTrigger,TranslateUI,AutofillServerCommunication,MediaRouter,OptimizationHintsFetching,NotificationTriggers,InterestFeedContentSuggestions,IntentChip,AssistantIntentHandling',
  ];

  // 如果是headless模式，添加额外的参数
  if (options.headless) {
    launchArgs.push(
      '--headless=new',
      '--disable-dev-shm-usage',
      '--window-size=1920,1080'
    );
  }

  const chromeProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chrome-profile-'));
  launchArgs.push(`--user-data-dir=${chromeProfileDir}`);

  function cleanup() {
    try {
      fs.rmSync(chromeProfileDir, { recursive: true, force: true });
      log.info(`Deleted temp Chrome profile dir: ${chromeProfileDir}`);
    } catch (err) {
      log.error(`Failed to delete temp Chrome profile dir: ${err}`);
    }
  }

  // 检测是否在 Docker 容器中
  function isRunningInDocker(): boolean {
    try {
      // 检查 /.dockerenv 文件是否存在
      if (fs.existsSync('/.dockerenv')) {
        return true;
      }

      // 检查 /proc/1/cgroup 是否包含 docker
      if (fs.existsSync('/proc/1/cgroup')) {
        const cgroup = fs.readFileSync('/proc/1/cgroup', 'utf8');
        if (cgroup.includes('docker') || cgroup.includes('container')) {
          return true;
        }
      }

      return false;
    } catch (error) {
      // 如果检查失败，默认认为不在容器中
      return false;
    }
  }

  // 根据环境选择 Chrome 可执行文件路径
  const chromeExecutablePath = isRunningInDocker()
    ? '/usr/bin/chromium-browser'  // Docker 容器中使用 chromium-browser
    : '/bin/google-chrome-stable'; // 宿主机中使用 google-chrome-stable

  log.info(`Using Chrome executable: ${chromeExecutablePath}`);

  const browser: Browser = await launch({
    // Use system-installed Chrome/Chromium instead of Puppeteer's bundled version
    executablePath: chromeExecutablePath,
    // DOM stabilization failed: Runtime.callFunctionOn timed out. Increase the 'protocolTimeout' setting in launch/connect calls for a higher timeout if needed.
    protocolTimeout: 300000,
    args: launchArgs,
    headless: options.headless
  });
  const page: Page = await browser.newPage();

  // // Capture console logs from the browser and redirect them to the Node.js logger
  // page.on('console', async (msg) => {
  //   const msgArgs = msg.args();
  //   const logArgs = [];
  //   for (let i = 0; i < msgArgs.length; ++i) {
  //     try {
  //       logArgs.push(await msgArgs[i].jsonValue());
  //     } catch (e) {
  //       logArgs.push(msgArgs[i]); // Fallback for non-serializable values
  //     }
  //   }
  //   log.info('Browser Console:', ...logArgs);
  // });

  if (!options.headless) {
    const { width, height } = await page.evaluate(() => ({
      width: window.screen.width,
      height: window.screen.height
    }));
    await page.setViewport({ width, height: height - 120 });
  } else {
    await page.setViewport({ width: 1920, height: 960 });
  }

  // 添加导航重试逻辑
  const maxNavigationRetries = 3;

  for (let retry = 0; retry < maxNavigationRetries; retry++) {
    try {
      log.info(`Navigating to Company GPT (attempt ${retry + 1}/${maxNavigationRetries})...`);
      await pageNavigation(page);
      log.info('✅ Page navigation successful!');
      break;
    } catch (error) {
      log.error(`Navigation failed (attempt ${retry + 1}/${maxNavigationRetries}):` + (error instanceof Error ? error.message : String(error)));

      if (retry === maxNavigationRetries - 1) {
        throw new Error(`Unable to navigate to Company GPT after ${maxNavigationRetries} attempts`);
      }

      // 在重试前暂停片刻
      log.info('Waiting 5 seconds before retry...');
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }

  try {
    let reloadAttempts = 0;
    const maxReloadAttempts = 3;
    while (reloadAttempts < maxReloadAttempts) {
      const backState = await checkComeBackPage(page);
      if (!backState) {
        log.info('Page is normal, no need to refresh');
        break;
      }
      reloadAttempts++;
      log.info(`Reload attempt ${reloadAttempts} of ${maxReloadAttempts}`);
      if (reloadAttempts >= maxReloadAttempts) {
        throw new Error(`Still detected error state after ${maxReloadAttempts} retries: "CompanyGPT will be back soon!"`);
      }
    }
    await waitForDomStable(page, { timeout: 120000 });

    // 根据是否提供email参数选择登录方式
    // if (email) {
    if (false) {
      await oboRequest(page, email);
      log.info('✅ OBO login completed!');
    } else {
      await traditionalLogin(page, username!, password!);
      log.info('✅ Traditional login completed!');
    }
    // 关闭首页提示
    try {
      const homeTipsButton = await page.waitForSelector('body > div.ReactModalPortal > div.ReactModal__Content.ReactModal__Content--after-open button', { timeout: 3000 });
      await homeTipsButton?.click();
      log.info('✅ Closed homepage tip!');
    } catch (error) {
      log.info('Homepage tip button did not appear, skipping click');
    }
    // 输入提示词并获取输出消息，最多试两次
    let promptAttempt = 0;
    let maxPromptAttempts = 2;
    let messageBubble: string | null = null;
    while (promptAttempt < maxPromptAttempts) {
      try {
        await pageNavigation(page);
        await waitForHomePageReady(page);
        await removeHistoryFromUi(page);
        log.info('✅ Removed history!');
        // 选择最好的模型
        await chooseBestMode(page);
        log.info('✅ Model selection completed!');
        // 设置剪贴板权限
        const permissionGranted = await setClipboardPermission(browser);
        if (!permissionGranted) {
          log.error('Clipboard permission not granted');
          return 1;
        }
        // 复制 inputContent 到剪贴板
        await page.evaluate(async (text) => {
          await navigator.clipboard.writeText(text);
        }, inputContent);
        console.log('✅ Prompt copied to clipboard!');
        // 粘贴到目标输入框
        await page.locator('span[data-slate-placeholder="true"]').click();
        await page.keyboard.down('Control');
        await page.keyboard.press('V');
        await page.keyboard.up('Control');
        // 等待输入框内容稳定
        await new Promise(resolve => setTimeout(resolve, 2000));
        console.log('✅ Prompt pasted from clipboard!');
        await page.screenshot({ path: `${screenshotPath}-1.png` });
        // 点击发送
        // Chrome 105+支持playwright的button:has()选择器
        await page.locator('button:has(div[data-ccfk-icon-name="arrow-up.svg"])').click();
        log.info('✅ Prompt sent!');
        // 等待返回结果
        await waitOutputFinish(page);
        log.info('✅ Output completed!');
        await page.screenshot({ path: `${screenshotPath}-2.png` });
      } catch (error) {
        if (error instanceof Error) {
          log.error('Failed to wait for output message:' + error.message);
        } else {
          log.error('Failed to wait for output message:' + error);
        }
        promptAttempt++;
        if (promptAttempt < maxPromptAttempts) {
          log.info(`Prompt retry ${promptAttempt} time(s)`);
          continue;
        } else {
          throw new Error('Prompt retry still failed');
        }
      }
      messageBubble = await getOutputMessageBubbleFromClipboard(page, browser);
      if (!messageBubble) {
        log.error('Failed to get output message from clipboard, re-obtain from history');
        try {
          const historyButtonXPath = '::-p-xpath(//ul/li[.//span[text()="Chat History"]]/ul[1])';
          await page.click(historyButtonXPath);
          await new Promise(resolve => setTimeout(resolve, 10000));
          await scrollToBottomSmooth(page);
        } catch (error) {
          log.error(`Failed to get history: ${(error as Error).message}`);
          return 1;
        }
        messageBubble = await getOutputMessageBubbleFromClipboard(page, browser);
      }
      if (messageBubble) {
        log.info('✅ Output message obtained!');
        break;
      } else {
        promptAttempt++;
        if (promptAttempt < maxPromptAttempts) {
          log.info(`Prompt retry ${promptAttempt} time(s)`);
          continue;
        } else {
          throw new Error('Prompt retry still failed');
        }
      }
    }
    if (!messageBubble) {
      if (promptAttempt > 1) {
        log.error(`Still failed to get output message after ${promptAttempt - 1} retries, exiting task`);
      } else {
        log.error(`Failed to get output message, exiting task`);
      }
      return 1;
    }
    const htmlContent = await formatMessageBubbleToFormatedHtml(messageBubble);
    writeOutputFile(htmlContent);
    return 0;
  } catch (e) {
    log.error('Fatal error: ' + (e instanceof Error ? e.message : String(e)));
    throw e;
  } finally {
    // 确保关闭浏览器
    await browser.close();
    // 清理全局资源
    highlighterPromise = null;
    highlighterInstance = null;
    cleanup();
  }
}

/**
 * 主入口函数 - 根据用户设置选择使用 API 方式或浏览器自动化方式
 */
async function main(): Promise<number> {
  const email = options.email;

  // 如果没有提供 email，使用浏览器自动化方式
  if (!email) {
    log.info('No email provided, using browser automation method');
    return await mainWithBrowser();
  }

  try {
    // 获取用户设置
    const settings = await getUserSettings(email);
    log.info(`GPT Source: ${settings.preferredGPTSource}`);

    // 根据 GPT 来源选择方法
    if (settings.preferredGPTSource === 'Company GPT') {
      log.info('Using Company GPT - browser automation method');
      return await mainWithBrowser();
    } else if (settings.preferredGPTSource === 'GitHub Copilot') {
      log.info('Using GitHub Copilot - API method');

      // 根据用户设置映射模型名称
      const llmMode = settings.preferredLLMMode as LLMModel;
      if (!isValidLLMModel(llmMode)) {
        log.error(`Invalid LLM mode: ${llmMode}`);
        return 1;
      }

      const modelName = getModelApiName(llmMode);
      log.info(`Using model: ${llmMode} (API name: ${modelName})`);

      return await mainWithApi(email, modelName);
    } else {
      log.warn(`Unknown GPT source: ${settings.preferredGPTSource}, using browser automation method`);
      return await mainWithBrowser();
    }
  } catch (error) {
    log.error('Failed to get user settings: ' + (error instanceof Error ? error.message : String(error)));
    return 1;
  }
}

(async () => {
  try {
    const exitCode = await main();
    process.exit(exitCode || 0);
  } catch (e) {
    log.error(`Unhandled error in main(): ${e}`);
    process.exit(1);
  }
})();
