#!/usr/bin/env python3

import os
from bs4 import BeautifulSoup


def log(message):
    print(f"[CONFLUENCE-CONTENT-PY] {message}")


def format_file_path_with_breaks(file_path, max_length=48):
    """在适当位置为文件路径添加换行，保持目录完整性"""
    if not file_path or len(file_path) <= max_length:
        return escape_html_entities(file_path) if file_path else ""

    # 分割路径
    if "/" in file_path:
        parts = file_path.split("/")
        separator = "/"
    elif "\\" in file_path:
        parts = file_path.split("\\")
        separator = "\\"
    else:
        # 如果没有分隔符，直接返回转义后的内容
        return escape_html_entities(file_path)

    result_parts = []
    current_line = ""

    for i, part in enumerate(parts):
        # 转义每个路径部分
        escaped_part = escape_html_entities(part)

        # 如果是第一个部分
        if not current_line:
            current_line = escaped_part
        else:
            # 检查添加这个部分后是否会超过最大长度
            test_line = current_line + separator + escaped_part
            if len(test_line) <= max_length:
                current_line = test_line
            else:
                # 超过了，保存当前行（需要在末尾添加分隔符）
                result_parts.append(current_line + separator)
                # 开始新行，直接用当前部分
                current_line = escaped_part

    # 添加最后一部分
    if current_line:
        result_parts.append(current_line)

    # 用<br/>连接各部分
    return "<br/>".join(result_parts)


def escape_html_entities(content):
    """转义HTML特殊字符，保持换行格式"""
    if not content:
        return ""

    # 确保内容是字符串类型
    content = str(content)

    # 先转义HTML实体，然后将换行转换为<br/>标签以在Confluence中显示
    escaped = (
        content.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&#x27;")
        .replace("\n", "<br/>")
    )

    # 移除可能导致XML解析问题的控制字符
    import re

    escaped = re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]", "", escaped)

    return escaped


def escape_html_entities_preserve_strong(content):
    """转义HTML特殊字符，但保留strong标签，用于Confluence表格"""
    if not content:
        return ""

    # 确保内容是字符串类型
    content = str(content)

    # 改进的策略：先转义所有内容，然后用占位符替换Markdown格式的粗体
    import re

    # 第一步：提取所有Markdown格式的粗体 **text**
    markdown_bold_pattern = r"\*\*(.*?)\*\*"
    markdown_placeholders = {}
    temp_content = content

    for i, match in enumerate(re.finditer(markdown_bold_pattern, temp_content)):
        placeholder = f"__MD_BOLD_{i}__"
        markdown_placeholders[placeholder] = match.group(1)  # 只保存文本内容
        temp_content = temp_content.replace(match.group(0), placeholder)

    # 第二步：提取所有已存在的HTML strong标签
    html_strong_pattern = r"<strong>(.*?)</strong>"
    html_placeholders = {}

    for i, match in enumerate(
        re.finditer(html_strong_pattern, temp_content, re.IGNORECASE)
    ):
        placeholder = f"__HTML_STRONG_{i}__"
        html_placeholders[placeholder] = match.group(1)  # 只保存文本内容
        temp_content = temp_content.replace(match.group(0), placeholder)

    # 第三步：转义所有HTML实体和换行
    escaped = (
        temp_content.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&#x27;")
        .replace("\n", "<br/>")
    )

    # 第四步：恢复strong标签（Markdown和HTML）
    for placeholder, text_content in markdown_placeholders.items():
        # Markdown粗体转换为strong标签，内容已经被转义
        escaped = escaped.replace(placeholder, f"<strong>{text_content}</strong>")

    for placeholder, text_content in html_placeholders.items():
        # HTML strong标签恢复，内容已经被转义
        escaped = escaped.replace(placeholder, f"<strong>{text_content}</strong>")

    # 移除可能导致XML解析问题的控制字符
    escaped = re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]", "", escaped)

    return escaped


def escape_html_entities_preserve_newlines(content):
    """转义HTML特殊字符，将换行符转换为<br/>标签（用于表格单元格）"""
    if not content:
        return ""

    # 确保内容是字符串类型
    content = str(content)

    # 先将换行符转换为<br/>标签
    content = content.replace("\n", "<br/>")

    # 转义HTML实体
    escaped = (
        content.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&#x27;")
    )

    # 将转义后的<br/>改回<br/>，以便在Confluence中渲染为换行
    escaped = escaped.replace("&lt;br/&gt;", "<br/>")

    # 移除可能导致XML解析问题的控制字符
    import re

    escaped = re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]", "", escaped)

    # 移除自动添加的<p>标签，因为在表格单元格中不需要
    return escaped


def clean_conclusion_text(conclusion_text):
    """清理conclusion文本，移除Severity信息"""
    if not conclusion_text:
        return ""

    import re

    # 移除"Severity: xxx"这种模式（更全面的匹配）
    cleaned = re.sub(
        r"Severity:\s*(Critical|Major|Minor|Info)\s*[,.]?\s*",
        "",
        conclusion_text,
        flags=re.IGNORECASE,
    )

    # 移除末尾的单独 Severity 信息（如 "Severity: Major" 等）
    cleaned = re.sub(
        r"\s*[,.]?\s*Severity:\s*(Critical|Major|Minor|Info)\s*[,.]?\s*$",
        "",
        cleaned,
        flags=re.IGNORECASE,
    )

    # 移除其他可能的 Severity 格式
    cleaned = re.sub(
        r"\s*[,.]?\s*(Critical|Major|Minor|Info)\s+Severity\s*[,.]?\s*",
        "",
        cleaned,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(
        r"\s*[,.]?\s*Severity\s*[,.]?\s*$", "", cleaned, flags=re.IGNORECASE
    )

    # 移除多余的空格和标点
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    cleaned = re.sub(r"^[,.\s]+|[,.\s]+$", "", cleaned)

    return cleaned


def format_risk_content_for_table(content):
    """格式化风险内容为纯文本格式，适合在表格中显示，关键字处于行首并加粗"""
    if not content:
        return ""

    import re

    # 首先识别Example Code部分，保留其换行和缩进
    example_code_pattern = r"(Example Code:.*?)$"
    example_code_matches = list(
        re.finditer(example_code_pattern, content, re.DOTALL | re.IGNORECASE)
    )

    # 保存Example Code的原始内容
    example_code_content = {}
    for i, match in enumerate(example_code_matches):
        placeholder = f"__EXAMPLE_CODE_{i}__"
        example_code_content[placeholder] = match.group(1)
        content = content.replace(match.group(1), placeholder)

    # 对非Example Code部分，将换行替换为空格
    formatted_text = content.replace("\n", " ").replace("\r", "")

    # 去除多余的空格
    formatted_text = re.sub(r"\s+", " ", formatted_text).strip()

    # 处理各种Risk格式，确保关键字处于行首位置并使用Markdown格式

    # 1. 处理 "xxx Risk(xx)" 格式
    risk_with_parens_pattern = r"^(\w+\s+Risk\s*\([^)]+\))"
    formatted_text = re.sub(
        risk_with_parens_pattern,
        lambda m: f"**{m.group(1)}**",
        formatted_text,
        flags=re.IGNORECASE,
    )

    # 2. 处理不在句子开头的简单Risk格式
    severity_risk_pattern = (
        r"(?<!^)(?<!\w)(Critical|Major|Minor|Info)\s+Risk\b(?!\s*\()"
    )
    formatted_text = re.sub(
        severity_risk_pattern,
        r"\n**\1 Risk**\n",
        formatted_text,
        flags=re.IGNORECASE,
    )

    # 处理单独的关键词，使用Markdown格式
    formatted_text = re.sub(
        r"(?<!\w)(Description):?(?!\w)",
        r"\n**Description:**\n",
        formatted_text,
        flags=re.IGNORECASE,
    )

    formatted_text = re.sub(
        r"(?<!\w)(Solution):?(?!\w)",
        r"\n**Solution:**\n",
        formatted_text,
        flags=re.IGNORECASE,
    )

    # 恢复Example Code的原始内容
    for placeholder, original_content in example_code_content.items():
        if original_content.lower().startswith("example code"):
            lines = original_content.split(":", 1)
            if len(lines) > 1:
                title = lines[0].strip()
                code_content = lines[1].strip()
                formatted_content = f"\n**{title}:**\n{code_content}"
            else:
                formatted_content = f"\n**{original_content}**"
        else:
            formatted_content = original_content

        formatted_text = formatted_text.replace(placeholder, formatted_content)

    # 清理开头和结尾多余的换行
    formatted_text = re.sub(r"^\n+", "", formatted_text)
    formatted_text = re.sub(r"\n+$", "", formatted_text)

    return formatted_text


def format_issue_description(issue_text):
    """格式化Issue Description，处理风险内容格式，支持Risk/Description/Solution/Example Code等关键词"""
    if not issue_text:
        return ""

    import re

    # 检查是否包含风险相关内容（Risk、Description、Solution、Example Code等）
    has_risk_content = any(
        keyword.lower() in issue_text.lower()
        for keyword in ["risk", "description:", "solution:", "example code:"]
    )

    if has_risk_content:
        # 如果包含风险内容，使用format_risk_content处理，但不转义HTML
        formatted_text = format_risk_content(issue_text)
        return formatted_text
    else:
        # 对于普通文本，将换行转换为空格
        formatted_text = issue_text.replace("\n", " ").replace("\r", "")
        # 去除多余的空格
        formatted_text = re.sub(r"\s+", " ", formatted_text).strip()
        return formatted_text


def format_thinking_process(thinking_text):
    """格式化thinking process，将Analysis Pass和Synthesis等关键词加粗并单独起一行"""
    if not thinking_text:
        return ""

    import re

    # 要加粗并单独起一行的关键词（只包含thinking process相关的关键词）
    bold_keywords = [
        "First Analysis Pass",
        "Second Analysis Pass",
        "Third Analysis Pass",
        "Analysis Pass",
        "Synthesis",
    ]

    # 先将所有换行替换为空格
    formatted_text = thinking_text.replace("\n", " ").replace("\r", "")

    # 去除多余的空格
    formatted_text = re.sub(r"\s+", " ", formatted_text).strip()

    # 创建一个综合的正则表达式来匹配所有关键词（按长度倒序排列避免重复匹配）
    bold_keywords_sorted = sorted(bold_keywords, key=len, reverse=True)
    escaped_keywords = [re.escape(keyword) for keyword in bold_keywords_sorted]
    combined_pattern = r"\b(" + "|".join(escaped_keywords) + r")\b"

    # 一次性替换所有匹配项
    formatted_text = re.sub(
        combined_pattern,
        lambda m: f"<br/><br/><strong>{m.group(1)}</strong><br/>",
        formatted_text,
        flags=re.IGNORECASE,
    )

    # 清理多余的连续<br/>标签
    formatted_text = re.sub(r"(<br/>){3,}", "<br/><br/>", formatted_text)

    # 移除开头和结尾的所有<br/>标签（支持多个连续的）
    formatted_text = formatted_text.strip()
    # 移除开头的所有<br/>标签
    formatted_text = re.sub(r"^(<br/>)+", "", formatted_text)
    # 移除结尾的所有<br/>标签
    formatted_text = re.sub(r"(<br/>)+$", "", formatted_text)

    return formatted_text


def format_risk_content(content):
    """格式化风险内容，将Risk/Description/Solution等关键词加粗并单独起一行，根据内容类型处理换行"""
    if not content:
        return ""

    import re

    # 首先识别Example Code部分
    example_code_pattern = r"(Example Code:.*?)$"
    example_code_matches = list(
        re.finditer(example_code_pattern, content, re.DOTALL | re.IGNORECASE)
    )

    # 保存Example Code的原始内容
    example_code_content = {}
    for i, match in enumerate(example_code_matches):
        placeholder = f"__EXAMPLE_CODE_{i}__"
        example_code_content[placeholder] = match.group(1)
        content = content.replace(match.group(1), placeholder)

    # 对非Example Code部分，将换行替换为空格
    formatted_text = content.replace("\n", " ").replace("\r", "")

    # 去除多余的空格
    formatted_text = re.sub(r"\s+", " ", formatted_text).strip()

    # 处理各种Risk格式 - 使用一致的<strong>标签格式

    # 1. 处理 "xxx Risk(xx)" 格式
    risk_with_parens_pattern = r"^(\w+\s+Risk\s*\([^)]+\))"
    formatted_text = re.sub(
        risk_with_parens_pattern,
        lambda m: f"<strong>{m.group(1)}</strong>",
        formatted_text,
        flags=re.IGNORECASE,
    )

    # 2. 处理不在句子开头的简单Risk格式
    severity_risk_pattern = (
        r"(?<!^)(?<!\w)(Critical|Major|Minor|Info)\s+Risk\b(?!\s*\()"
    )
    formatted_text = re.sub(
        severity_risk_pattern,
        r"<br/><br/><strong>\1 Risk</strong>",
        formatted_text,
        flags=re.IGNORECASE,
    )

    # 处理单独的关键词 - 统一使用<strong>标签
    formatted_text = re.sub(
        r"(?<!\w)(Description):?(?!\w)",
        r"<br/><br/><strong>Description:</strong> ",
        formatted_text,
        flags=re.IGNORECASE,
    )

    formatted_text = re.sub(
        r"(?<!\w)(Solution):?(?!\w)",
        r"<br/><br/><strong>Solution:</strong> ",
        formatted_text,
        flags=re.IGNORECASE,
    )

    # 恢复Example Code的原始内容
    for placeholder, original_content in example_code_content.items():
        if original_content.lower().startswith("example code"):
            lines = original_content.split(":", 1)
            if len(lines) > 1:
                title = lines[0].strip()
                code_content = lines[1].strip()
                code_content = code_content.replace("\n", "<br/>")
                formatted_content = (
                    f"<br/><br/><strong>{title}:</strong><br/>{code_content}"
                )
            else:
                formatted_content = f"<br/><br/><strong>{original_content}</strong>"
        else:
            formatted_content = original_content.replace("\n", "<br/>")

        formatted_text = formatted_text.replace(placeholder, formatted_content)

    # 清理开头和结尾多余的<br/>标签
    formatted_text = re.sub(r"^(<br/>)+", "", formatted_text)
    formatted_text = re.sub(r"(<br/>)+$", "", formatted_text)

    return formatted_text


def format_recommendations_with_numbers(recommendations):
    """将建议列表格式化为带编号的字符串，保持适当的换行格式"""
    if not recommendations:
        return ""

    if isinstance(recommendations, str):
        return recommendations

    if isinstance(recommendations, list):
        if not recommendations:
            return ""

        # 先过滤出有效的建议，然后添加连续编号
        valid_recommendations = []
        for rec in recommendations:
            if rec and rec.strip():
                valid_recommendations.append(rec.strip())

        # 为有效建议添加连续编号，并在每个建议之间保持换行
        formatted_recommendations = []
        for i, rec in enumerate(valid_recommendations, 1):
            formatted_recommendations.append(f"{i}. {rec}")

        # 使用换行分隔建议，确保每个建议占一行
        return "<br/><br/>".join(formatted_recommendations)

    return str(recommendations)


def extract_text_content(html_content):
    """提取HTML内容中的纯文本，去除HTML标签，保持换行格式和代码缩进"""
    if not html_content:
        return ""

    # 如果包含HTML标签，使用BeautifulSoup提取文本
    if "<" in html_content and ">" in html_content:
        soup = BeautifulSoup(html_content, "html.parser")

        # 特殊处理thinking process的结构：h4-style的li作为标题，ul作为内容块
        # 先处理h4-style的li标签（标题）
        for li in soup.find_all("li", class_="h4-style"):
            li.insert_before("\n\n")
            li.insert_after("\n")

        # 处理ul标签，在其前后添加换行
        for ul in soup.find_all("ul"):
            ul.insert_before("\n")
            ul.insert_after("\n")

        # 处理普通的li标签
        for li in soup.find_all("li"):
            if "h4-style" not in li.get("class", []):
                li.insert_after("\n")

        # 在块级元素后添加换行，保持原有的段落结构
        for br in soup.find_all("br"):
            br.replace_with("\n")
        for p in soup.find_all(["p", "div"]):
            p.append("\n")

        # 获取文本，保持换行
        text = soup.get_text()

        # 保持必要的换行，但保留行前的缩进空格（不使用strip()）
        lines = text.split("\n")
        clean_lines = []
        for line in lines:
            # 只移除行尾的空格，保留行前的缩进空格
            line = line.rstrip()
            # 保留非空行，但清理过多的连续空行
            if line.strip() or (
                len(clean_lines) > 0
                and clean_lines[-1].strip()
                and len(
                    [
                        line_item
                        for line_item in clean_lines[-3:]
                        if not line_item.strip()
                    ]
                )
                < 2
            ):
                clean_lines.append(line)

        # 移除开头和结尾的连续空行
        while clean_lines and not clean_lines[0].strip():
            clean_lines.pop(0)
        while clean_lines and not clean_lines[-1].strip():
            clean_lines.pop()

        clean_text = "\n".join(clean_lines)
        return clean_text

    # 对于纯文本，直接返回去除首尾空格后的内容
    return html_content.strip()


def extract_severity_from_text(text):
    """从文本中提取严重性等级"""
    text_lower = text.lower()
    severity_keywords = {
        "critical": "CRITICAL",
        "major": "MAJOR",
        "minor": "MINOR",
        "info": "INFO",
    }

    for keyword, severity in severity_keywords.items():
        if keyword in text_lower:
            return severity
    return "INFO"


def get_severity_emoji(severity):
    """获取严重性等级对应的emoji（HTML实体格式）"""
    severity_upper = severity.upper()
    emoji_map = {
        "CRITICAL": "&#x1F534;",  # 🔴 红色圆圈
        "MAJOR": "&#x1F7E0;",  # 🟠 橙色圆圈
        "MINOR": "&#x1F7E1;",  # 🟡 黄色圆圈
        "INFO": "&#x1F535;",  # 🔵 蓝色圆圈
    }
    return emoji_map.get(severity_upper, "&#x1F535;")  # 默认返回蓝色圆圈


def get_highest_severity(severities):
    """获取最高的严重性等级"""
    severity_order = {"CRITICAL": 4, "MAJOR": 3, "MINOR": 2, "INFO": 1}
    if not severities:
        return "INFO"

    highest_severity = "INFO"
    highest_value = 0

    for severity in severities:
        value = severity_order.get(severity.upper(), 1)
        if value > highest_value:
            highest_value = value
            highest_severity = severity.upper()

    return highest_severity


def extract_review_sections(review_html):
    """从review HTML中提取不同部分，改进的解析逻辑"""
    if not review_html:
        return {
            "issues": [],
            "recommendations": "",
            "conclusion": "",
            "thinking_process": "",
            "severity": "INFO",
        }

    log(f"开始解析review HTML，长度: {len(review_html)}")
    soup = BeautifulSoup(review_html, "html.parser")

    sections = {
        "issues": [],
        "recommendations": [],
        "conclusion": [],
        "thinking_process": "",
        "severity": "INFO",
    }

    # 检测格式类型
    has_risk_list = False

    # 查找文件级别的风险块 (format 2)
    risk_divs = soup.find_all("div", class_="risk")
    file_report_divs = soup.find_all("div", class_="file-report-style")

    if risk_divs or file_report_divs:
        has_risk_list = True

    severities = []

    if has_risk_list:
        # 格式2：以文件为单位，有issue列表
        log("检测到多文件格式，解析各个文件的风险和建议...")

        # 提取每个风险块的信息
        for risk_div in risk_divs:
            # 提取严重性
            strong_tags = risk_div.find_all("strong")
            for strong in strong_tags:
                if "risk" in strong.get_text().lower():
                    severity_text = strong.get_text()
                    severity = extract_severity_from_text(severity_text)
                    severities.append(severity)
                    log(f"提取到严重性: {severity} 从文本: {severity_text}")

            # 提取整个风险块内容作为问题 - 包括Description、Solution、Example Code等
            # 先提取风险标题
            risk_title = ""
            title_strong = risk_div.find("strong")
            if title_strong:
                risk_title = title_strong.get_text().strip()

            # 提取各个部分的内容
            risk_parts = []
            if risk_title:
                risk_parts.append(risk_title)

            # 提取description - 保留HTML格式但提取文本内容
            description_div = risk_div.find("div", class_="description")
            if description_div:
                description = extract_text_content(str(description_div))
                if description:
                    risk_parts.append(description)

            # 提取solution - 保留HTML格式但提取文本内容
            solution_div = risk_div.find("div", class_="solution")
            if solution_div:
                solution = extract_text_content(str(solution_div))
                if solution:
                    risk_parts.append(solution)

            # 提取example code - 保留HTML格式但提取文本内容
            example_div = risk_div.find("div", class_="example")
            if example_div:
                example = extract_text_content(str(example_div))
                if example:
                    risk_parts.append(example)

            # 组合所有部分并格式化
            if risk_parts:
                complete_risk_content = "\n".join(risk_parts)
                formatted_risk = format_risk_content(complete_risk_content)
                sections["issues"].append(formatted_risk)
                log(f"提取到完整风险内容: {complete_risk_content[:100]}...")

            # 不从solution提取recommendations，只从"Improve Recommendations"段落提取
            # solution_div = risk_div.find("div", class_="solution")
            # 这里不再提取solution作为recommendations

        # 提取Improve Recommendations部分 - 查找明确的"Improve Recommendations"段落
        h4_tags = soup.find_all("h4")
        for h4 in h4_tags:
            if (
                "improve" in h4.get_text().lower()
                and "recommendation" in h4.get_text().lower()
            ):
                # 查找h4后面的内容
                next_sibling = h4.find_next_sibling()
                while next_sibling:
                    if next_sibling.name in ["ul", "div", "p"]:
                        recommendation_text = extract_text_content(str(next_sibling))
                        if recommendation_text:
                            # 如果是ul列表，按li元素分割
                            if next_sibling.name == "ul":
                                li_elements = next_sibling.find_all("li")
                                for li in li_elements:
                                    li_text = extract_text_content(str(li)).strip()
                                    if li_text and len(li_text) > 5:
                                        sections["recommendations"].append(li_text)
                                        log(
                                            f"提取到Improve Recommendations (li): {li_text[:100]}..."
                                        )
                            else:
                                # 对于普通文本，只按换行分割，避免按句号分割
                                lines = recommendation_text.split("\n")
                                for line in lines:
                                    line = line.strip()
                                    if line and len(line) > 10:
                                        sections["recommendations"].append(line)
                                        log(
                                            f"提取到Improve Recommendations: {line[:100]}..."
                                        )
                        break
                    next_sibling = next_sibling.find_next_sibling()

        # 也查找专门的improve-recommendations类
        improve_divs = soup.find_all("div", class_="improve-recommendations")
        for improve_div in improve_divs:
            # 检查是否包含ul列表
            ul_elements = improve_div.find_all("ul")
            if ul_elements:
                for ul in ul_elements:
                    li_elements = ul.find_all("li")
                    for li in li_elements:
                        li_text = extract_text_content(str(li)).strip()
                        if (
                            li_text
                            and len(li_text) > 5
                            and li_text not in sections["recommendations"]
                        ):
                            sections["recommendations"].append(li_text)
                            log(
                                f"通过class提取到Improve Recommendations (li): {li_text[:100]}..."
                            )
            else:
                improve_text = extract_text_content(str(improve_div))
                if improve_text:
                    # 对于普通文本，按换行分割
                    lines = improve_text.split("\n")
                    for line in lines:
                        line = line.strip()
                        if (
                            line
                            and len(line) > 10
                            and line not in sections["recommendations"]
                        ):
                            sections["recommendations"].append(line)
                            log(
                                f"通过class提取到Improve Recommendations: {line[:100]}..."
                            )

        # 从各个文件的comment段落中提取summary（移除Summary:前缀）
        file_summaries = []

        # 查找所有文件的comment段落
        comment_divs = soup.find_all("div", class_="comment")
        for comment_div in comment_divs:
            comment_text = extract_text_content(str(comment_div))
            if comment_text:
                file_summaries.append(comment_text)
                log(f"提取到文件comment: {comment_text[:100]}...")

        # 查找summary类的div，并处理Summary:前缀和Severity信息
        summary_divs = soup.find_all("div", class_="summary")
        for summary_div in summary_divs:
            summary_text = extract_text_content(str(summary_div))
            if summary_text:
                # 移除Summary:前缀（如果存在）
                cleaned_summary = summary_text
                if cleaned_summary.startswith("Summary:"):
                    cleaned_summary = cleaned_summary[8:].strip()
                elif "Summary:" in cleaned_summary:
                    # 如果Summary:不在开头，提取Summary:后面的内容
                    parts = cleaned_summary.split("Summary:", 1)
                    if len(parts) > 1:
                        cleaned_summary = parts[1].strip()

                # 清理Severity信息
                cleaned_summary = clean_conclusion_text(cleaned_summary)

                if cleaned_summary and cleaned_summary not in file_summaries:
                    file_summaries.append(cleaned_summary)
                    log(f"提取到summary (已清理): {cleaned_summary[:100]}...")

        # 查找所有包含"summary"的div或span
        all_elements = soup.find_all(["div", "span", "p"])
        for element in all_elements:
            element_text = element.get_text().strip()
            if element_text.lower().startswith("summary:"):
                # 提取Summary:后面的内容
                summary_content = element_text[8:].strip()  # 移除"Summary:"
                # 清理Severity信息
                summary_content = clean_conclusion_text(summary_content)
                if summary_content and summary_content not in file_summaries:
                    file_summaries.append(summary_content)
                    log(f"通过文本搜索提取到summary: {summary_content[:100]}...")

        # 合并所有summary，保持换行
        if file_summaries:
            sections["conclusion"] = file_summaries
            log(f"合并了 {len(file_summaries)} 个文件的summary")

        # 提取Conclusion部分
        for h4 in h4_tags:
            if "conclusion" in h4.get_text().lower():
                # 查找h4后面的div
                next_sibling = h4.find_next_sibling()
                while next_sibling:
                    if next_sibling.name in ["div", "p"]:
                        conclusion_text = extract_text_content(str(next_sibling))
                        if (
                            conclusion_text
                            and conclusion_text not in sections["conclusion"]
                        ):
                            sections["conclusion"].append(conclusion_text)
                            log(f"提取到结论: {conclusion_text[:100]}...")
                        break
                    next_sibling = next_sibling.find_next_sibling()

    else:
        # 格式1：没有issue list，只有整个review的conclusion
        log("检测到单一结论格式，解析整体总结...")

        # 提取severity span — 使用 CSS 选择器匹配位于 div.severity 内的 span
        # 例如: <div class="severity"><span>Major</span></div>
        severity_spans = soup.select("div.severity span")
        for span in severity_spans:
            severity_text = span.get_text()
            severity = extract_severity_from_text(severity_text)
            severities.append(severity)
            log(f"提取到严重性span: {severity} 从: {severity_text}")

        # 提取summary div，并处理Summary:前缀和Severity信息
        summary_divs = soup.find_all("div", class_="summary")
        for div in summary_divs:
            summary_text = extract_text_content(str(div))
            if summary_text:
                # 移除Summary:前缀（如果存在）
                cleaned_summary = summary_text
                if cleaned_summary.startswith("Summary:"):
                    cleaned_summary = cleaned_summary[8:].strip()
                elif "Summary:" in cleaned_summary:
                    # 如果Summary:不在开头，提取Summary:后面的内容
                    parts = cleaned_summary.split("Summary:", 1)
                    if len(parts) > 1:
                        cleaned_summary = parts[1].strip()

                # 清理Severity信息
                cleaned_summary = clean_conclusion_text(cleaned_summary)

                if cleaned_summary:
                    sections["conclusion"].append(cleaned_summary)
                    log(f"提取到摘要 (已清理): {cleaned_summary[:100]}...")

        # 查找所有包含"summary:"的文本元素
        all_elements = soup.find_all(["div", "span", "p"])
        for element in all_elements:
            element_text = element.get_text().strip()
            if element_text.lower().startswith("summary:"):
                # 提取Summary:后面的内容
                summary_content = element_text[8:].strip()  # 移除"Summary:"
                # 清理Severity信息
                summary_content = clean_conclusion_text(summary_content)
                if summary_content and summary_content not in sections["conclusion"]:
                    sections["conclusion"].append(summary_content)
                    log(f"通过文本搜索提取到summary: {summary_content[:100]}...")

        # 查找所有包含"conclusion"的标签
        all_tags = soup.find_all()
        for tag in all_tags:
            if tag.name and "conclusion" in tag.get_text().lower():
                # 查找后续内容
                next_element = tag.find_next()
                if next_element:
                    conclusion_text = extract_text_content(str(next_element))
                    if (
                        conclusion_text
                        and conclusion_text not in sections["conclusion"]
                    ):
                        sections["conclusion"].append(conclusion_text)
                        log(f"通过标签查找到结论: {conclusion_text[:100]}...")

    # 提取thinking process (两种格式都有)
    thinking_divs = soup.find_all("div", class_="thinking")
    if thinking_divs:
        thinking_texts = []
        for div in thinking_divs:
            thinking_text = extract_text_content(str(div))
            if thinking_text:
                thinking_texts.append(thinking_text)
                log(f"提取到思考过程: {thinking_text[:100]}...")
        sections["thinking_process"] = "\n\n".join(thinking_texts)

    # 查找h3标题下的thinking process
    h3_tags = soup.find_all("h3")
    for h3 in h3_tags:
        if "thinking" in h3.get_text().lower() and "process" in h3.get_text().lower():
            # 查找h3后面的div
            next_sibling = h3.find_next_sibling()
            while next_sibling:
                if next_sibling.name == "div" and "thinking" in next_sibling.get(
                    "class", []
                ):
                    thinking_text = extract_text_content(str(next_sibling))
                    if thinking_text:
                        sections["thinking_process"] = thinking_text
                        log(f"通过h3标签提取到思考过程: {thinking_text[:100]}...")
                    break
                next_sibling = next_sibling.find_next_sibling()

    # 合并多个建议和结论 - 使用新的格式化函数
    sections["recommendations"] = (
        format_recommendations_with_numbers(sections["recommendations"])
        if sections["recommendations"]
        else ""
    )
    sections["conclusion"] = (
        "\n\n".join(sections["conclusion"]) if sections["conclusion"] else ""
    )

    # 确定最高严重性等级
    sections["severity"] = get_highest_severity(severities)

    # 如果没有提取到任何有用信息，将整个内容作为recommendations
    if (
        not sections["recommendations"]
        and not sections["issues"]
        and not sections["conclusion"]
    ):
        full_text = extract_text_content(review_html)
        if full_text:
            sections["recommendations"] = full_text

    log(
        f"最终解析结果 - 严重性: {sections['severity']}, 结论长度: {len(sections['conclusion'])}"
    )
    return sections


def validate_confluence_xml(content):
    """验证生成的Confluence XML是否有效"""
    try:
        from xml.etree import ElementTree as ET
        import re

        # 预处理内容，移除可能有问题的部分
        cleaned_content = content

        # 移除style属性中的特殊字符
        cleaned_content = re.sub(
            r'style="[^"]*"', 'style="color: black;"', cleaned_content
        )

        # 确保所有标签正确闭合
        cleaned_content = re.sub(r"<br\s*/?>", "<br/>", cleaned_content)

        # 为Confluence命名空间添加定义
        wrapped_content = f"""<root xmlns:ac="http://www.atlassian.com/schema/confluence/4.0">{cleaned_content}</root>"""
        ET.fromstring(wrapped_content)
        return True, None
    except ET.ParseError as e:
        # 提供更详细的错误信息
        lines = content.split("\n")
        if hasattr(e, "lineno") and e.lineno is not None and e.lineno <= len(lines):
            error_line = lines[e.lineno - 1] if e.lineno > 0 else ""
            return False, f"{str(e)}\nError line content: {error_line[:200]}..."
        return False, str(e)
    except Exception as e:
        return False, f"Unexpected error: {str(e)}"


def generate_confluence_storage_format(
    current_content,
    copilot_comment,
    review_report,
    review_link,
    commit_id,
    patch_set,
):
    """生成Confluence兼容的页面内容，完全避免数字编号"""

    # 如果review_report是文件路径，则读取文件内容
    if review_report and isinstance(review_report, str):
        try:
            # 检查是否为文件路径
            if os.path.isfile(review_report):
                with open(review_report, "r", encoding="utf-8") as f:
                    review_html_content = f.read()
                # 清理临时文件
                try:
                    os.unlink(review_report)
                except OSError:
                    pass  # 忽略清理错误
            else:
                # 如果不是文件路径，假设是HTML内容
                review_html_content = review_report
        except Exception as e:
            log(f"Error reading review report file: {e}")
            review_html_content = review_report  # 回退到原始内容
    else:
        review_html_content = review_report or ""

    sections = extract_review_sections(review_html_content)

    # 生成commit内容（不包含页面头部）
    commit_content = generate_commit_content(
        copilot_comment, sections, review_link, commit_id, patch_set
    )

    # 如果当前内容为空，则包含页面头部
    if not current_content:
        page_header = generate_page_header()
        result_content = page_header + commit_content
    else:
        # 如果当前内容不为空，只返回commit内容
        result_content = commit_content

    # 验证生成的XML是否有效
    result_content_copy = result_content  # 备份原始内容
    is_valid, error_msg = validate_confluence_xml(result_content_copy)
    if not is_valid:
        log(f"WARNING: Generated XML is invalid: {error_msg}")
        # 尝试更彻底的内容清理
        result_content_copy = fix_xml_content(result_content_copy)

        # 再次验证
        is_valid_after_fix, _ = validate_confluence_xml(result_content_copy)
        if not is_valid_after_fix:
            log("WARNING: Content still invalid after cleaning, using minimal fallback")
            # result_content = generate_fallback_content(
            #     commit_id, review_link, patch_set
            # )

    return result_content


def generate_page_header():
    """生成页面头部"""
    return """
<ac:structured-macro ac:name="panel" ac:schema-version="1">
  <ac:parameter ac:name="bgColor">#E3F2FD</ac:parameter>
  <ac:parameter ac:name="borderStyle">solid</ac:parameter>
  <ac:parameter ac:name="borderColor">#2196F3</ac:parameter>
  <ac:parameter ac:name="borderWidth">2px</ac:parameter>
  <ac:rich-text-body>
    <p style="text-align: center; font-size: 24px; font-weight: bold; color: #1976D2; margin: 10px 0;">&#x1F50D; Code Review Results</p>
    <p style="text-align: center; color: #424242; margin: 5px 0;">Comprehensive analysis and feedback for all commits</p>
  </ac:rich-text-body>
</ac:structured-macro>

"""


def generate_commit_content(
    copilot_comment, sections, review_link, commit_id, patch_set
):
    """生成单个commit的内容（不包含页面头部）"""

    # 处理copilot_comment：判断是否有有效的评论
    comments_list = []
    has_valid_comments = False

    if isinstance(copilot_comment, list):
        # 过滤掉空的或无效的评论
        comments_list = [
            comment
            for comment in copilot_comment
            if comment and isinstance(comment, dict)
        ]
        has_valid_comments = len(comments_list) > 0
    elif isinstance(copilot_comment, dict) and copilot_comment:
        # 检查是否是有效的评论对象（至少有一个有意义的字段）
        meaningful_fields = [
            "functionName",
            "filePath",
            "functionLocation",
            "reviewComments",
        ]
        has_meaningful_data = all(
            copilot_comment.get(field)
            and copilot_comment.get(field) not in ["", "N/A", "Unknown"]
            for field in meaningful_fields
        )
        if has_meaningful_data:
            comments_list = [copilot_comment]
            has_valid_comments = True

    # 构建commit信息，使用更美观的patch格式
    commit_display = (
        f"&#x1F4CB; Commit: <code>{escape_html_entities(commit_id[:8])}</code>"
    )

    # 只有当patch_set不为空时才显示，使用与commit ID相同的code样式
    if patch_set and str(patch_set).strip():
        commit_display += f" <code>Patch #{patch_set}</code>"

    # 主要内容区域，完全避免标题编号
    commit_section = f"""
<ac:structured-macro ac:name="panel" ac:schema-version="1">
  <ac:parameter ac:name="bgColor">#F5F5F5</ac:parameter>
  <ac:parameter ac:name="borderStyle">solid</ac:parameter>
  <ac:parameter ac:name="borderColor">#BDBDBD</ac:parameter>
  <ac:parameter ac:name="borderWidth">1px</ac:parameter>
  <ac:rich-text-body>
    <p style="font-size: 16px; font-weight: bold; color: #424242; margin: 10px 0;">{commit_display}</p>
"""

    # 构建commit信息，使用更美观的patch格式
    commit_display = (
        f"&#x1F4CB; Commit: <code>{escape_html_entities(commit_id[:8])}</code>"
    )

    # 只有当patch_set不为空时才显示，使用与commit ID相同的code样式
    if patch_set and str(patch_set).strip():
        commit_display += f" <code>Patch #{patch_set}</code>"

    # 主要内容区域，完全避免标题编号
    commit_section = f"""
<ac:structured-macro ac:name="panel" ac:schema-version="1">
  <ac:parameter ac:name="bgColor">#F5F5F5</ac:parameter>
  <ac:parameter ac:name="borderStyle">solid</ac:parameter>
  <ac:parameter ac:name="borderColor">#BDBDBD</ac:parameter>
  <ac:parameter ac:name="borderWidth">1px</ac:parameter>
  <ac:rich-text-body>
    <p style="font-size: 16px; font-weight: bold; color: #424242; margin: 10px 0;">{commit_display}</p>
"""

    # Overall Thinking Process - 使用新的格式化函数处理风险内容
    if sections.get("thinking_process"):
        # 使用新的格式化函数，能够正确处理包含风险内容的思考过程
        formatted_thinking = format_thinking_process(sections["thinking_process"])
        commit_section += f"""
    <p style="font-size: 14px; font-weight: bold; color: #7B1FA2; margin: 20px 0 10px 0;">&#x1F914; Overall Thinking Process</p>
    <ac:structured-macro ac:name="panel" ac:schema-version="1">
      <ac:parameter ac:name="bgColor">#F3E5F5</ac:parameter>
      <ac:parameter ac:name="borderStyle">solid</ac:parameter>
      <ac:parameter ac:name="borderColor">#E1BEE7</ac:parameter>
      <ac:rich-text-body>
        <p style="margin: 10px;">{formatted_thinking}</p>
      </ac:rich-text-body>
    </ac:structured-macro>
"""

    # Improve Recommendations - 直接使用已格式化的内容
    if sections.get("recommendations"):
        commit_section += f"""
    <p style="font-size: 14px; font-weight: bold; color: #1565C0; margin: 20px 0 10px 0;">&#x1F4A1; Improve Recommendations</p>
    <ac:structured-macro ac:name="panel" ac:schema-version="1">
      <ac:parameter ac:name="bgColor">#E3F2FD</ac:parameter>
      <ac:parameter ac:name="borderStyle">solid</ac:parameter>
      <ac:parameter ac:name="borderColor">#BBDEFB</ac:parameter>
      <ac:rich-text-body>
        <p style="margin: 10px;">{sections["recommendations"]}</p>
      </ac:rich-text-body>
    </ac:structured-macro>
"""

    # Conclusion - 使用段落而不是标题，在Summary中包含Severity信息
    commit_section += """
    <p style="font-size: 14px; font-weight: bold; color: #2E7D32; margin: 20px 0 10px 0;">&#x1F4CA; Conclusion</p>"""

    # 显示Summary - 确保清理掉Severity信息，然后手动添加高亮的Severity
    conclusion_text = (
        sections.get("conclusion") or "Code review completed successfully."
    )
    # 清理conclusion文本中可能残留的Severity信息
    cleaned_conclusion = clean_conclusion_text(conclusion_text)
    severity_level = sections.get("severity", "INFO")

    commit_section += """
    <ac:structured-macro ac:name="panel" ac:schema-version="1">
      <ac:parameter ac:name="bgColor">#E8F5E8</ac:parameter>
      <ac:parameter ac:name="borderStyle">solid</ac:parameter>
      <ac:parameter ac:name="borderColor">#C8E6C9</ac:parameter>
      <ac:rich-text-body>"""

    commit_section += f"""
        <p style="margin: 5px;"><strong>Severity:</strong> {severity_level} {get_severity_emoji(severity_level)}</p>
        <p style="margin: 5px;"><strong>Summary:</strong> {escape_html_entities(cleaned_conclusion)}</p>
      </ac:rich-text-body>
    </ac:structured-macro>
"""

    # Issues List - 使用更安全的表格生成方式
    if has_valid_comments:
        commit_section += """
    <p style="font-size: 14px; font-weight: bold; color: #C62828; margin: 20px 0 10px 0;">&#x1F6A8; Issues List</p>
    <ac:structured-macro ac:name="table" ac:schema-version="1">
      <ac:rich-text-body>
        <table style="border-collapse: collapse; width: 100%; border: 1px solid #BDBDBD;">
            <thead>
                <tr style="background-color: #F5F5F5;">
                    <th style="border: 1px solid #BDBDBD; padding: 8px; text-align: left; font-weight: bold;">Issue #</th>
                    <th style="border: 1px solid #BDBDBD; padding: 8px; text-align: left; font-weight: bold;">Function</th>
                    <th style="border: 1px solid #BDBDBD; padding: 8px; text-align: left; font-weight: bold;">File Path</th>
                    <th style="border: 1px solid #BDBDBD; padding: 8px; text-align: left; font-weight: bold;">Location</th>
                    <th style="border: 1px solid #BDBDBD; padding: 8px; text-align: left; font-weight: bold;">Issue Description</th>
                    <th style="border: 1px solid #BDBDBD; padding: 8px; text-align: left; font-weight: bold;">Status</th>
                    <th style="border: 1px solid #BDBDBD; padding: 8px; text-align: left; font-weight: bold;">Additional Comments</th>
                    <th style="border: 1px solid #BDBDBD; padding: 8px; text-align: left; font-weight: bold;">Confirm Date</th>
                </tr>
            </thead>
            <tbody>"""

        # 为每个评论生成表格行
        for index, comment in enumerate(comments_list, 1):
            # 提取问题描述的纯文本内容，在表格中不使用HTML格式化
            issue_description = extract_text_content(comment.get("reviewComments", ""))

            # 对于表格显示，需要创建纯文本版本，不包含HTML标签
            # 检查是否包含风险相关内容
            has_risk_content = any(
                keyword.lower() in issue_description.lower()
                for keyword in ["risk", "description:", "solution:", "example code:"]
            )

            if has_risk_content:
                # 对于风险内容，创建纯文本格式（不含HTML标签）
                formatted_description = format_risk_content_for_table(issue_description)

                # 在表格中，需要手动处理缩进空格，避免被HTML忽略
                # 将行前的空格转换为不会被忽略的格式
                lines = formatted_description.split("\n")
                processed_lines = []
                for line in lines:
                    # 计算行前空格数量
                    leading_spaces = len(line) - len(line.lstrip(" "))
                    if leading_spaces > 0:
                        # 将前导空格转换为Unicode不间断空格
                        line = "\u00a0" * leading_spaces + line.lstrip(" ")
                    processed_lines.append(line)
                formatted_description = "\n".join(processed_lines)

                # 将Markdown格式的粗体转换为HTML strong标签，以便在Confluence表格中正确显示
                import re

                formatted_description = re.sub(
                    r"\*\*(.*?)\*\*", r"<strong>\1</strong>", formatted_description
                )
            else:
                # 对于普通文本，将换行转换为空格
                formatted_description = issue_description.replace("\n", " ").replace(
                    "\r", ""
                )
                import re

                formatted_description = re.sub(
                    r"\s+", " ", formatted_description
                ).strip()

            # 转义HTML特殊字符，但保留strong标签
            escaped_issue_description = escape_html_entities_preserve_strong(
                formatted_description
            )

            # 格式化文件路径，在合适位置添加换行
            formatted_file_path = format_file_path_with_breaks(
                comment.get("filePath", ""), 48
            )

            commit_section += f"""
                <tr>
                    <td style="border: 1px solid #BDBDBD; padding: 8px;">{index}</td>
                    <td style="border: 1px solid #BDBDBD; padding: 8px;">{escape_html_entities(comment.get("functionName", ""))}</td>
                    <td style="border: 1px solid #BDBDBD; padding: 8px;">{formatted_file_path}</td>
                    <td style="border: 1px solid #BDBDBD; padding: 8px;">{escape_html_entities(comment.get("functionLocation", ""))}</td>
                    <td style="border: 1px solid #BDBDBD; padding: 8px;">{escaped_issue_description}</td>
                    <td style="border: 1px solid #BDBDBD; padding: 8px;">{escape_html_entities(comment.get("feedback", ""))}</td>
                    <td style="border: 1px solid #BDBDBD; padding: 8px;">{escape_html_entities_preserve_newlines(comment.get("additionalComment", ""))}</td>
                    <td style="border: 1px solid #BDBDBD; padding: 8px;">{escape_html_entities(comment.get("feedbackDate", ""))}</td>
                </tr>"""

        commit_section += """
            </tbody>
        </table>
      </ac:rich-text-body>
    </ac:structured-macro>"""
    else:
        # 如果没有有效评论，显示简洁的无问题信息
        commit_section += """
    <ac:structured-macro ac:name="panel" ac:schema-version="1">
      <ac:parameter ac:name="bgColor">#E8F5E8</ac:parameter>
      <ac:parameter ac:name="borderStyle">solid</ac:parameter>
      <ac:parameter ac:name="borderColor">#4CAF50</ac:parameter>
      <ac:rich-text-body>
        <p style="text-align: center; color: #2E7D32; font-weight: bold; margin: 10px;">&#x2705; No issues identified in this review</p>
      </ac:rich-text-body>
    </ac:structured-macro>"""

    # 添加Review Link
    commit_section += f'''
    <p style="margin: 15px 0 5px 0;"><strong style="color: #3366FF;">&#x1F517; Review Link:</strong> <a href="{escape_html_entities(review_link)}" target="_blank" style="color: #3366FF;">{escape_html_entities(review_link)}</a></p>
  </ac:rich-text-body>
</ac:structured-macro>
'''

    return commit_section


def fix_xml_content(content):
    """修复XML内容中的常见问题"""
    import re

    if not content:
        return content

    # 1. 修复未正确闭合的标签
    fixed_content = content

    # 2. 移除可能有问题的样式属性，使用简化版本
    fixed_content = re.sub(r'style="[^"]*"', 'style="color: black;"', fixed_content)

    # 3. 确保所有br标签正确闭合
    fixed_content = re.sub(r"<br\s*/?>", "<br/>", fixed_content)

    # 4. 修复可能不匹配的strong标签
    fixed_content = fix_unmatched_strong_tags(fixed_content)

    # 5. 移除或转义任何剩余的问题字符
    fixed_content = re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]", "", fixed_content)

    # 6. 确保表格结构完整
    fixed_content = fix_table_structure(fixed_content)

    return fixed_content


def fix_unmatched_strong_tags(content):
    """修复不匹配的strong标签"""
    import re

    # 统计所有格式的strong标签（包括大小写变体）
    open_tags = re.findall(r"<strong\b[^>]*>", content, re.IGNORECASE)
    close_tags = re.findall(r"</strong\s*>", content, re.IGNORECASE)

    open_count = len(open_tags)
    close_count = len(close_tags)

    if open_count != close_count:
        log(
            f"WARNING: Unmatched strong tags detected: {open_count} open, {close_count} close"
        )

        # 如果不匹配，采用更激进的策略：移除所有strong标签
        # 先转义所有strong标签
        content = re.sub(
            r"<strong\b[^>]*>", "&lt;strong&gt;", content, flags=re.IGNORECASE
        )
        content = re.sub(
            r"</strong\s*>", "&lt;/strong&gt;", content, flags=re.IGNORECASE
        )

        log("All strong tags have been escaped due to mismatch")

    return content


def fix_table_structure(content):
    """确保表格结构完整"""
    import re

    # 检查表格标签是否正确配对
    table_opens = len(re.findall(r"<table\b[^>]*>", content))
    table_closes = len(re.findall(r"</table>", content))

    if table_opens != table_closes:
        log(f"WARNING: Unmatched table tags: {table_opens} open, {table_closes} close")
        # 简单的修复：确保每个表格都有闭合标签
        if table_opens > table_closes:
            content += "</table>" * (table_opens - table_closes)

    return content


def generate_fallback_content(commit_id, review_link, patch_set=None):
    """生成简化的回退内容，确保XML有效"""
    patch_info = f" Patch #{patch_set}" if patch_set else ""

    return f"""
<ac:structured-macro ac:name="panel" ac:schema-version="1">
  <ac:parameter ac:name="bgColor">#E3F2FD</ac:parameter>
  <ac:parameter ac:name="borderStyle">solid</ac:parameter>
  <ac:parameter ac:name="borderColor">#2196F3</ac:parameter>
  <ac:parameter ac:name="borderWidth">2px</ac:parameter>
  <ac:rich-text-body>
    <p style="text-align: center; font-size: 24px; font-weight: bold; color: #1976D2; margin: 10px 0;">Code Review Results</p>
    <p style="text-align: center; color: #424242; margin: 5px 0;">Comprehensive analysis and feedback for all commits</p>
  </ac:rich-text-body>
</ac:structured-macro>

<ac:structured-macro ac:name="panel" ac:schema-version="1">
  <ac:parameter ac:name="bgColor">#F5F5F5</ac:parameter>
  <ac:parameter ac:name="borderStyle">solid</ac:parameter>
  <ac:parameter ac:name="borderColor">#BDBDBD</ac:parameter>
  <ac:parameter ac:name="borderWidth">1px</ac:parameter>
  <ac:rich-text-body>
    <p style="font-size: 16px; font-weight: bold; color: #424242; margin: 10px 0;">Commit: {escape_html_entities(commit_id[:8])}{patch_info}</p>
    <p style="margin: 15px 0 5px 0;"><strong style="color: #3366FF;">Review Link:</strong> <a href="{escape_html_entities(review_link)}" target="_blank" style="color: #3366FF;">{escape_html_entities(review_link)}</a></p>
    <p style="margin: 15px 0 5px 0;"><strong>Note:</strong> Content formatting encountered issues. Please check the source data for special characters or malformed HTML.</p>
  </ac:rich-text-body>
</ac:structured-macro>
"""


def replace_commit_content_in_confluence(
    current_content, commit_id, new_commit_content
):
    """
    在Confluence页面中替换特定commit的整个内容

    Args:
        current_content: 当前页面的HTML内容
        commit_id: 要替换的commit ID
        new_commit_content: 新的commit内容

    Returns:
        str: 更新后的HTML内容
    """
    from bs4 import BeautifulSoup

    if not current_content:
        # 如果当前内容为空，直接返回新内容
        return new_commit_content

    soup = BeautifulSoup(current_content, "html.parser")
    commit_short_id = commit_id[:8]

    # 查找包含该commit ID的panel
    code_elements = soup.find_all("code")
    target_panel = None

    for code_elem in code_elements:
        if commit_short_id in code_elem.get_text():
            # 找到包含该code元素的最近的panel容器
            target_panel = code_elem.find_parent(
                "ac:structured-macro", {"ac:name": "panel"}
            )
            if not target_panel:
                target_panel = code_elem.find_parent("div")
            break

    # 解析新内容以获取commit panel（跳过header panel）
    new_soup = BeautifulSoup(new_commit_content, "html.parser")
    new_panels = new_soup.find_all("ac:structured-macro", {"ac:name": "panel"})

    # 找到包含commit信息的panel（通常是第二个panel，第一个是header）
    new_commit_panel = None
    if len(new_panels) > 1:
        # 使用第二个panel作为commit panel
        new_commit_panel = new_panels[1]
    elif len(new_panels) == 1:
        # 如果只有一个panel，检查是否包含commit信息
        panel_text = new_panels[0].get_text()
        if "commit" in panel_text.lower():
            new_commit_panel = new_panels[0]

    if target_panel and new_commit_panel:
        # 替换整个panel
        target_panel.replace_with(new_commit_panel)
        log(f"Successfully replaced commit panel for {commit_short_id}")
    elif new_commit_panel:
        # 如果找不到现有的commit内容，则在页面末尾添加新内容
        log(f"Could not find existing commit {commit_short_id}, appending new content")
        body_tag = soup.find("body")
        if body_tag:
            body_tag.append(new_commit_panel)
        else:
            soup.append(new_commit_panel)
    else:
        log(
            f"Could not find suitable commit panel in new content for {commit_short_id}"
        )

    return str(soup)


def append_new_commit_to_confluence(
    current_content,
    commit_id,
    new_commit_content,
    change_id=None,
    allow_duplicate_commits=False,
):
    """
    在Confluence页面中追加新的commit块，适用于同一个change id的新commit

    当同一个change id有新的commit时，不替换现有内容，而是在页面末尾追加新的commit块
    对于相同的commit ID，默认会替换现有内容而不是重复添加

    Args:
        current_content: 当前页面的HTML内容
        commit_id: 新的commit ID
        new_commit_content: 新的commit内容
        change_id: change ID（可选，用于调试信息）
        allow_duplicate_commits: 是否允许重复的commit ID（默认False）

    Returns:
        str: 更新后的HTML内容
    """
    from bs4 import BeautifulSoup

    if not current_content:
        # 如果当前内容为空，直接返回新内容
        return new_commit_content

    soup = BeautifulSoup(current_content, "html.parser")
    commit_short_id = commit_id[:8]

    # 检查该commit是否已经存在（除非允许重复commit）
    if not allow_duplicate_commits:
        code_elements = soup.find_all("code")
        for code_elem in code_elements:
            if commit_short_id in code_elem.get_text():
                log(
                    f"Commit {commit_short_id} already exists, replacing existing content instead of duplicating"
                )
                return replace_commit_content_in_confluence(
                    current_content, commit_id, new_commit_content
                )

    log(
        f"Appending commit {commit_short_id} to page{f' for change {change_id}' if change_id else ''}"
    )

    # 解析新内容以获取commit panel（跳过header panel）
    new_soup = BeautifulSoup(new_commit_content, "html.parser")
    new_panels = new_soup.find_all("ac:structured-macro", {"ac:name": "panel"})

    # 找到包含commit信息的panel
    new_commit_panel = None
    for panel in new_panels:
        panel_text = panel.get_text()
        # 查找包含"Commit:"字样的panel
        if "commit:" in panel_text.lower() and commit_short_id in panel_text:
            new_commit_panel = panel
            break

    # 如果没找到commit panel，尝试找第二个panel（跳过header）
    if not new_commit_panel and len(new_panels) > 1:
        new_commit_panel = new_panels[1]
    elif not new_commit_panel and len(new_panels) == 1:
        # 检查是否是commit panel而不是header panel
        panel_text = new_panels[0].get_text()
        if "commit" in panel_text.lower() or commit_short_id in panel_text:
            new_commit_panel = new_panels[0]

    if new_commit_panel:
        # 在页面末尾追加新的commit块
        log(f"Successfully appending commit {commit_short_id} to page")

        # 直接追加到根元素
        soup.append(new_commit_panel)
    else:
        log(
            f"Could not find suitable commit panel in new content for {commit_short_id}"
        )
        # 调试信息：显示找到的panels
        log(f"Found {len(new_panels)} panels in new content")
        for i, panel in enumerate(new_panels):
            log(f"Panel {i + 1}: {panel.get_text()[:100]}...")

    return str(soup)


def add_or_update_commit_in_confluence(
    current_content, commit_id, new_commit_content, change_id=None, force_append=False
):
    """
    智能地在Confluence页面中添加或更新commit内容

    如果commit已存在，则替换；如果是新commit，则追加到页面末尾
    如果force_append为True，则强制追加而不是替换

    Args:
        current_content: 当前页面的HTML内容
        commit_id: commit ID
        new_commit_content: 新的commit内容
        change_id: change ID（可选，用于调试信息）
        force_append: 是否强制追加（不检查commit是否已存在）

    Returns:
        str: 更新后的HTML内容
    """
    if force_append:
        log(f"Force appending commit {commit_id[:8]} to page")
        return append_new_commit_to_confluence(
            current_content, commit_id, new_commit_content, change_id
        )

    from bs4 import BeautifulSoup

    if not current_content:
        # 如果当前内容为空，直接返回新内容
        return new_commit_content

    soup = BeautifulSoup(current_content, "html.parser")
    commit_short_id = commit_id[:8]

    # 检查该commit是否已经存在
    code_elements = soup.find_all("code")
    commit_exists = False

    for code_elem in code_elements:
        if commit_short_id in code_elem.get_text():
            commit_exists = True
            break

    if commit_exists:
        log(f"Commit {commit_short_id} exists, updating existing content")
        return replace_commit_content_in_confluence(
            current_content, commit_id, new_commit_content
        )
    else:
        log(
            f"Commit {commit_short_id} is new, appending to page{f' for change {change_id}' if change_id else ''}"
        )
        return append_new_commit_to_confluence(
            current_content, commit_id, new_commit_content, change_id
        )


def add_commit_to_change_in_confluence(
    current_content,
    commit_id,
    new_commit_content,
    change_id,
    patch_set=None,
    allow_duplicate_commits=False,
):
    """
    专门处理同一个change中新commit的添加

    当同一个change id有新的commit时，总是追加到页面下面，而不是替换
    这适用于Gerrit等系统中同一个change有多个patch set的情况
    对于相同的commit ID，默认会替换现有内容而不是重复添加

    Args:
        current_content: 当前页面的HTML内容
        commit_id: 新的commit ID
        new_commit_content: 新的commit内容
        change_id: change ID
        patch_set: patch set编号（可选）
        allow_duplicate_commits: 是否允许重复的commit ID（默认False）

    Returns:
        str: 更新后的HTML内容
    """
    from bs4 import BeautifulSoup

    if not current_content:
        # 如果当前内容为空，直接返回新内容
        return new_commit_content

    soup = BeautifulSoup(current_content, "html.parser")
    commit_short_id = commit_id[:8]

    # 检查该commit是否已经存在（除非允许重复commit）
    if not allow_duplicate_commits:
        code_elements = soup.find_all("code")
        commit_found = False

        log(f"搜索现有commit {commit_short_id}，找到 {len(code_elements)} 个code元素")

        for i, code_elem in enumerate(code_elements):
            code_text = code_elem.get_text().strip()
            log(f"Code元素{i + 1}: '{code_text}'")

            if commit_short_id in code_text:
                # 更精确的匹配：确保这是一个commit ID而不是其他内容的一部分
                parent_p = code_elem.find_parent("p")
                if parent_p and (
                    "commit:" in parent_p.get_text().lower()
                    or "📋" in parent_p.get_text()
                ):
                    log(
                        f"✅ 找到现有commit {commit_short_id}，父元素: {parent_p.get_text()[:50]}..."
                    )
                    log(
                        f"Commit {commit_short_id} already exists in change {change_id}, replacing existing content"
                    )
                    commit_found = True
                    break
                else:
                    log("❌ Code元素包含commit ID但不是commit标题，跳过")

        if commit_found:
            return replace_commit_content_in_confluence(
                current_content, commit_id, new_commit_content
            )
        else:
            log(f"✅ 未找到现有commit {commit_short_id}，将进行追加操作")

    # 对于同一个change的新commit，追加到页面
    log(
        f"Adding new commit {commit_short_id} for change {change_id}{f' patch set {patch_set}' if patch_set else ''}"
    )

    # 解析新内容以获取commit panel（跳过header panel）
    new_soup = BeautifulSoup(new_commit_content, "html.parser")
    new_panels = new_soup.find_all("ac:structured-macro", {"ac:name": "panel"})

    # 找到包含commit信息的panel
    new_commit_panel = None
    for panel in new_panels:
        panel_text = panel.get_text()
        # 查找包含"Commit:"字样的panel
        if "commit:" in panel_text.lower() and commit_short_id in panel_text:
            new_commit_panel = panel
            break

    # 如果没找到commit panel，尝试找第二个panel（跳过header）
    if not new_commit_panel and len(new_panels) > 1:
        new_commit_panel = new_panels[1]
    elif not new_commit_panel and len(new_panels) == 1:
        # 如果只有一个panel，检查是否包含commit信息
        panel_text = new_panels[0].get_text()
        if "commit" in panel_text.lower():
            new_commit_panel = new_panels[0]

    if new_commit_panel:
        # 在页面末尾追加新的commit块
        log(
            f"Successfully appending commit {commit_short_id} to page for change {change_id}"
        )

        # 直接追加到根元素
        soup.append(new_commit_panel)
    else:
        log(
            f"Could not find suitable commit panel in new content for {commit_short_id}"
        )
        # 调试信息：显示找到的panels
        log(f"Found {len(new_panels)} panels in new content")
        for i, panel in enumerate(new_panels):
            log(f"Panel {i + 1}: {panel.get_text()[:100]}...")

    return str(soup)


def get_commit_count_for_change(current_content, change_id=None):
    """
    获取当前页面中的commit数量，可选择性地只计算特定change的commit

    Args:
        current_content: 当前页面的HTML内容
        change_id: change ID（可选，如果提供则只计算该change的commit）

    Returns:
        int: commit数量
    """
    if not current_content:
        return 0

    from bs4 import BeautifulSoup

    soup = BeautifulSoup(current_content, "html.parser")

    # 查找所有包含"Commit:"文本的段落
    commit_count = 0

    # 方法1: 查找包含"📋 Commit:"的段落
    all_p_tags = soup.find_all("p")
    for p in all_p_tags:
        p_text = p.get_text()
        if "📋 Commit:" in p_text or "Commit:" in p_text:
            commit_count += 1

    # 方法2: 如果方法1没找到，尝试查找code标签中的commit ID
    if commit_count == 0:
        code_elements = soup.find_all("code")
        for code_elem in code_elements:
            code_text = code_elem.get_text()

            # 检查是否包含commit ID格式（8位十六进制字符）
            import re

            if re.search(r"^[a-f0-9]{8}$", code_text.strip()):
                commit_count += 1

    return commit_count


def update_commit_feedback(
    current_content, commit_id, file_path, function_location, feedback_data
):
    """
    更新Confluence页面中特定commit的issue feedback
    只更新Status, Additional Comments和Confirm Date字段，不更新问题描述

    Args:
        current_content: 当前页面的HTML内容
        commit_id: 要更新的commit ID
        file_path: 文件路径
        function_location: 函数位置
        feedback_data: 反馈数据 {feedback, additionalComment, feedbackDate}

    Returns:
        str: 更新后的HTML内容
    """
    from bs4 import BeautifulSoup

    if not current_content:
        raise ValueError("Current content is empty")

    soup = BeautifulSoup(current_content, "html.parser")

    # 查找对应commit的section
    commit_short_id = commit_id[:8]

    # 方法1: 通过commit ID查找
    commit_code_elements = soup.find_all("code")
    target_commit_section = None

    for code_elem in commit_code_elements:
        if commit_short_id in code_elem.get_text():
            # 找到包含该code元素的最近的panel容器
            target_commit_section = code_elem.find_parent(
                "ac:structured-macro", {"ac:name": "panel"}
            )
            if not target_commit_section:
                target_commit_section = code_elem.find_parent("div")
            break

    if not target_commit_section:
        raise ValueError(f"Commit section for {commit_short_id} not found")

    # 在该section中查找issues table
    table = target_commit_section.find("table")
    if not table:
        raise ValueError(f"Issues table not found in commit {commit_short_id} section")

    # 查找对应的issue行（通过file path和function location匹配）
    tbody = table.find("tbody")
    if not tbody:
        raise ValueError("Table body not found")

    rows = tbody.find_all("tr")
    target_row = None

    for row in rows:
        cells = row.find_all("td")
        if len(cells) >= 8:  # 确保有足够的列
            # 检查文件路径（第3列，索引2）和位置（第4列，索引3）
            file_cell = cells[2].get_text(strip=True)
            location_cell = cells[3].get_text(strip=True)

            if file_path in file_cell and function_location in location_cell:
                target_row = row
                break

    if not target_row:
        raise ValueError(f"Issue row not found for {file_path}:{function_location}")

    # 更新反馈相关的列（只更新指定的字段，不更新问题描述）
    cells = target_row.find_all("td")
    if len(cells) >= 8:
        # 更新Status列（第6列，索引5）
        if feedback_data.get("feedback"):
            cells[5].clear()
            cells[5].string = feedback_data["feedback"]

        # 更新Additional Comments列（第7列，索引6）
        if feedback_data.get("additionalComment"):
            cells[6].clear()
            # 暂时放一个占位符
            cells[6].string = "__PLACEHOLDER_COMMENT__"

        # 更新Confirm Date列（第8列，索引7）
        if feedback_data.get("feedbackDate"):
            cells[7].clear()
            cells[7].string = feedback_data["feedbackDate"]

    # 转换为字符串
    result = str(soup)

    # 在字符串级别替换占位符，避免BeautifulSoup的转义
    if feedback_data.get("additionalComment"):
        comment_text = feedback_data["additionalComment"].replace("\n", "<br/>")
        result = result.replace("__PLACEHOLDER_COMMENT__", comment_text)

    return result


def update_commit_feedback_legacy_compatible(
    current_content, commit_id, file_path, function_location, feedback_data
):
    """
    兼容新旧格式的feedback更新函数
    自动检测页面格式并使用相应的更新逻辑
    """
    from bs4 import BeautifulSoup

    if not current_content:
        raise ValueError("Current content is empty")

    soup = BeautifulSoup(current_content, "html.parser")

    # 检测页面格式
    is_new_format = "ac:structured-macro" in current_content

    if is_new_format:
        log("🔍 检测到新格式页面，使用新格式更新逻辑")
        return update_commit_feedback(
            current_content, commit_id, file_path, function_location, feedback_data
        )
    else:
        log("🔍 检测到旧格式页面，使用旧格式更新逻辑")
        return _update_old_format_feedback(
            soup, file_path, function_location, feedback_data
        )


def _update_old_format_feedback(soup, file_path, function_location, feedback_data):
    """处理旧格式页面的feedback更新"""
    log("🔧 尝试在旧格式页面中更新feedback")
    log(f"   目标文件: {file_path}")
    log(f"   目标位置: {function_location}")

    # 在旧格式中，查找包含文件路径和位置的表格行
    tables = soup.find_all("table")

    for table_idx, table in enumerate(tables):
        tbody = table.find("tbody")
        if not tbody:
            tbody = table  # 有些表格可能没有explicit tbody

        rows = tbody.find_all("tr")
        log(f"   检查表格 {table_idx + 1}，包含 {len(rows)} 行")

        for row_idx, row in enumerate(rows):
            cells = row.find_all(["td", "th"])
            if len(cells) < 2:  # 需要至少2列
                continue

            row_text = " ".join(cell.get_text(strip=True) for cell in cells)

            # 调试信息：显示每行的内容
            if row_idx < 3:  # 只显示前3行以避免过多输出
                log(f"     行 {row_idx + 1}: {row_text[:100]}...")

            # 更灵活的匹配：检查是否包含文件名（不要求完整路径）
            file_name = file_path.split("/")[-1] if "/" in file_path else file_path

            if file_name in row_text or file_path in row_text:
                log(f"   找到包含文件的行 {row_idx + 1}: {row_text[:150]}...")

                # 查找并更新状态列
                status_updated = False
                comment_updated = False

                for cell_idx, cell in enumerate(cells):
                    cell_text = cell.get_text(strip=True)

                    # 尝试识别状态列
                    if cell_text in [
                        "Review",
                        "Fix",
                        "OK",
                        "Confirmed",
                        "Fixed",
                        "Pending",
                        "Done",
                    ]:
                        if feedback_data.get("feedback") and not status_updated:
                            log(
                                f"     更新状态列 {cell_idx + 1}: '{cell_text}' → '{feedback_data['feedback']}'"
                            )
                            cell.clear()
                            cell.append(feedback_data["feedback"])
                            status_updated = True

                    # 尝试识别评论列（通常是较长的文本或空列）
                    elif (
                        len(cell_text) > 20
                        or cell_text in ["", "-", "N/A", "None"]
                        or "comment" in cell_text.lower()
                    ):
                        if (
                            feedback_data.get("additionalComment")
                            and not comment_updated
                        ):
                            log(
                                f"     更新评论列 {cell_idx + 1}: '{cell_text[:30]}...' → '{feedback_data['additionalComment'][:30]}...'"
                            )
                            cell.clear()
                            cell.append(feedback_data["additionalComment"])
                            comment_updated = True

                # 如果没有找到合适的列，在最后一列添加评论
                if (
                    not comment_updated
                    and feedback_data.get("additionalComment")
                    and len(cells) > 0
                ):
                    last_cell = cells[-1]
                    current_text = last_cell.get_text(strip=True)
                    if current_text:
                        last_cell.append(f" | {feedback_data['additionalComment']}")
                    else:
                        last_cell.clear()
                        last_cell.append(feedback_data["additionalComment"])
                    log(
                        f"     在最后一列添加评论: '{feedback_data['additionalComment'][:50]}...'"
                    )
                    comment_updated = True

                log(
                    f"   ✅ 旧格式更新完成 - 状态: {'✓' if status_updated else '✗'}, 评论: {'✓' if comment_updated else '✗'}"
                )
                return str(soup)

    # 如果没有找到匹配的行，抛出错误
    raise ValueError(
        f"Issue row not found for {file_path} in old format page. Please check if the file path matches exactly."
    )


def find_and_update_issue_feedback(
    current_content, commit_id, file_path, function_location, feedback_data
):
    """
    在Confluence页面中查找并更新特定issue的feedback

    这是update_commit_feedback的别名，提供更清晰的函数名
    """
    return update_commit_feedback(
        current_content, commit_id, file_path, function_location, feedback_data
    )
