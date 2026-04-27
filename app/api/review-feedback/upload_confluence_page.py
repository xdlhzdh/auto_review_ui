import argparse
import json
import os

try:
    from atlassian import Confluence
except ImportError:
    raise ImportError(
        "Please install atlassian-python-api: pip install atlassian-python-api"
    )

from confluence_content import (
    generate_confluence_storage_format,
    add_commit_to_change_in_confluence
)

def log(message):
    print(f"[UPLOAD-CONFLUENCE-PAGE-PY] {message}")

# Username and password for the confluence login
USERNAME = os.getenv("CONFLUENCE_USERNAME")
PASSWORD = os.getenv("CONFLUENCE_PASSWORD")


# Root page details
ROOT_PAGE_ID = os.getenv("CONFLUENCE_ROOT_PAGE_ID")
SPACE_KEY = "MANO"
URL = "https://confluence.company.example.com"


class UploadCopilotComment(object):
    def __init__(
        self,
        feature_name,
        project_name,
        change_id,
        commit_id,
        copilot_comment,
        review_report,
        patch_set,
    ):
        self.feature_name = feature_name
        self.change_id = change_id  # changeId作为页面标题
        self.commit_id = commit_id  # commitId用于区分不同的review
        # 处理 copilot_comment 文件路径
        try:
            # 检查 copilot_comment 是文件路径还是 JSON 字符串
            if os.path.isfile(copilot_comment):
                # 如果是文件路径，从文件中读取 JSON
                with open(copilot_comment, "r", encoding="utf-8") as f:
                    self.copilot_comment = json.load(f)
                # 清理临时文件
                try:
                    os.unlink(copilot_comment)
                except OSError:
                    pass  # 忽略清理错误
            else:
                # 如果是 JSON 字符串，直接解析
                self.copilot_comment = json.loads(copilot_comment)
        except json.JSONDecodeError as e:
            raise ValueError(f"Invalid JSON format for copilot comments: {e}")
        except FileNotFoundError:
            raise ValueError(f"Copilot comments file not found: {copilot_comment}")
        except Exception as e:
            raise ValueError(f"Error reading copilot comments: {e}")

        self.review_report = review_report
        self.patch_set = patch_set
        self.review_link = f"https://gpt-review.company.example.com/review?repo={project_name}&commit={commit_id}"
        self.login()
        self.get_all_exist_sub_folders()
        self.get_or_create_sub_folder()
        self.get_all_pages_for_one_folder()
        self.create_or_get_page()
        self.update_copilot_comment()

    def login(self):
        try:
            self.con = Confluence(url=URL, username=USERNAME, password=PASSWORD)
            if not self.con:
                raise RuntimeError("Failed to initialize Confluence client.")
            if not self.con.get_space(SPACE_KEY):
                raise RuntimeError(
                    "Login failed: Unable to access the specified space."
                )
            log("Login successful.")
        except Exception as e:
            raise RuntimeError(f"Login failed: {e}")

    def get_all_exist_sub_folders(self):
        self.all_sub_folder = []
        child_pages = self.con.get_page_child_by_type(
            ROOT_PAGE_ID, type="page", start=0, limit=3000
        )
        if child_pages:
            for item in child_pages:
                self.all_sub_folder.append({"id": item["id"], "title": item["title"]})

    def get_or_create_sub_folder(self):
        for item in self.all_sub_folder:
            if item["title"] == self.feature_name:
                self.sub_folder_id = item["id"]
                return
        new_page = self.con.create_page(
            space=SPACE_KEY,
            title=self.feature_name,
            body=self.feature_name,
            parent_id=ROOT_PAGE_ID,
        )
        if new_page and "id" in new_page:
            self.sub_folder_id = new_page["id"]
        else:
            raise RuntimeError("Failed to create new sub-folder or retrieve its ID.")

    def get_all_pages_for_one_folder(self):
        self.all_sub_pages = []
        child_pages = self.con.get_page_child_by_type(
            self.sub_folder_id, type="page", start=0, limit=3000
        )
        if child_pages:
            for item in child_pages:
                self.all_sub_pages.append({"id": item["id"], "title": item["title"]})

    def create_or_get_page(self):
        for item in self.all_sub_pages:
            if item["title"] == self.change_id:  # 使用changeId作为页面标题
                self.page_id = item["id"]
                return
        new_page = self.con.create_page(
            space=SPACE_KEY,
            title=self.change_id,  # 使用changeId作为页面标题
            body="",
            parent_id=self.sub_folder_id,
        )
        if new_page and "id" in new_page:
            self.page_id = new_page["id"]
        else:
            raise RuntimeError("Failed to create new page or retrieve its ID.")

    def update_copilot_comment(self):
        page = self.con.get_page_by_id(self.page_id, expand="body.storage,version")
        if not page:
            raise RuntimeError(f"Failed to retrieve page with ID {self.page_id}.")
        current_content = page["body"]["storage"]["value"]

        # 生成新的commit内容
        new_commit_content = generate_confluence_storage_format(
            "",  # 空字符串，只生成commit内容
            self.copilot_comment,
            self.review_report,
            self.review_link,
            self.commit_id,
            self.patch_set,
        )

        # 使用智能追加功能处理commit
        log(f"Processing commit {self.commit_id[:8]} for change {self.change_id}")
        new_content = add_commit_to_change_in_confluence(
            current_content,
            self.commit_id,
            new_commit_content,
            self.change_id,
            self.patch_set,
        )

        # 验证生成的内容
        from confluence_content import validate_confluence_xml

        is_valid, error_msg = validate_confluence_xml(new_content)
        if not is_valid:
            log(f"WARNING: Generated content has XML issues: {error_msg}")
            # 进行基本的内容清理
            new_content = new_content.replace("&", "&amp;").replace("<br/>", " ")

        try:
            self.con.update_page(
                page_id=self.page_id,
                title=self.change_id,  # 使用changeId作为页面标题
                body=new_content,
                type="page",
                representation="storage",
                minor_edit=False,
                version_comment="Updated by auto review system",
            )
            log(f"Update copilot comments successfully! We can check the comments on the Confluence page: {URL}/display/{SPACE_KEY}/{self.change_id}")
        except Exception as e:
            log(f"Error updating page: {e}")
            # 如果更新失败，尝试使用简化的内容格式
            from confluence_content import escape_html_entities

            fallback_content = f'''<ac:structured-macro ac:name="panel" ac:schema-version="1" xmlns:ac="http://www.atlassian.com/schema/confluence/4.0">
              <ac:parameter ac:name="bgColor">#E3F2FD</ac:parameter>
              <ac:rich-text-body>
                <p><strong>Code Review Results</strong></p>
                <p>Commit: {escape_html_entities(self.commit_id[:8])}</p>
                <p>Patch: {escape_html_entities(str(self.patch_set))}</p>
                <p>Review Link: <a href="{escape_html_entities(self.review_link)}">{escape_html_entities(self.review_link)}</a></p>
                <p>Status: Review completed with automated feedback</p>
              </ac:rich-text-body>
            </ac:structured-macro>'''

            try:
                self.con.update_page(
                    page_id=self.page_id,
                    title=self.change_id,
                    body=fallback_content,
                    type="page",
                    representation="storage",
                    minor_edit=False,
                    version_comment="Fallback update due to content issues",
                )
                log("Updated with fallback content due to XML validation issues.")
            except Exception as fallback_error:
                log(f"Even fallback update failed: {fallback_error}")
                raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Parse argument to upload copilot comments."
    )
    parser.add_argument(
        "-f",
        "--feature_name",
        help="Feature id or pronto id to create one folder to store coplit comments for each gerrit ticket",
    )
    parser.add_argument(
        "-p",
        "--project_name",
        help="Project name for each gerrit ticket",
    )
    parser.add_argument(
        "-t",
        "--change_id",
        help="Gerrit change id to create one page to store coplit comments for each change",
    )
    parser.add_argument(
        "-i",
        "--commit_id",
        help="Commit id to identify specific commit within the change",
    )
    parser.add_argument(
        "-c", "--copilot_comment", help="copilot comments json string or json file path"
    )
    parser.add_argument("-r", "--review_report", help="complete review HTML file path")
    parser.add_argument(
        "-s",
        "--patch_set",
        help="patch set number (extracted from ref if not provided)",
    )
    args = parser.parse_args()

    if (
        not args.feature_name
        or not args.project_name
        or not args.change_id
        or not args.commit_id
        or not args.copilot_comment
        or not args.review_report
    ):
        raise ValueError(
            "All arguments --feature_name, --project_name, --change_id, --commit_id, and --copilot_comment --review_report are required."
        )

    if USERNAME and PASSWORD:
        uploader = UploadCopilotComment(
            args.feature_name,
            args.project_name,
            args.change_id,
            args.commit_id,
            args.copilot_comment,
            args.review_report,
            args.patch_set,
        )
    else:
        raise ValueError("Confluence credentials are not set.")
