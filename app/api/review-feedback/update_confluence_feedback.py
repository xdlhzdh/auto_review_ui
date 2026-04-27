import argparse
import base64
import binascii
import json
import os

try:
    from atlassian import Confluence
except ImportError:
    raise ImportError(
        "Please install atlassian-python-api: pip install atlassian-python-api"
    )

from confluence_content import update_commit_feedback_legacy_compatible


def log(message):
    print(f"[UPDATE-CONFLUENCE-FEEDBACK-PY] {message}")


# Username and password for the confluence login
USERNAME = os.getenv("CONFLUENCE_USERNAME")
PASSWORD = os.getenv("CONFLUENCE_PASSWORD")

# Root page details
ROOT_PAGE_ID = os.getenv("CONFLUENCE_ROOT_PAGE_ID")
SPACE_KEY = "MANO"
URL = "https://confluence.company.example.com"


class UpdateConfluenceFeedback(object):
    def __init__(
        self,
        feature_name,
        project_name,
        change_id,
        commit_id,
        file_path,
        function_location,
        feedback_data,
    ):
        self.feature_name = feature_name
        self.change_id = change_id
        self.commit_id = commit_id
        self.file_path = file_path
        self.function_location = function_location
        self.feedback_data = feedback_data

        log("🚀 Starting Confluence feedback update:")
        log(f"   Feature: {feature_name}")
        log(f"   Change ID: {change_id}")
        log(f"   Commit ID: {commit_id}")
        log(f"   File: {file_path}")
        log(f"   Location: {function_location}")
        log(f"   Feedback: {feedback_data}")

        try:
            self.login()
            self.find_page()
            self.update_feedback()
            log("✅ Confluence update completed successfully")
        except Exception as e:
            log(f"❌ Confluence update failed: {e}")
            raise

    def login(self):
        max_retries = 3
        timeout = 5

        for attempt in range(max_retries):
            try:
                log(
                    f"Attempting to login to Confluence (attempt {attempt + 1}/{max_retries})..."
                )

                # 创建 Confluence 连接，设置超时时间
                self.con = Confluence(
                    url=URL, username=USERNAME, password=PASSWORD, timeout=timeout
                )

                if not self.con:
                    raise RuntimeError("Failed to initialize Confluence client.")

                # 验证连接是否有效
                if not self.con.get_space(SPACE_KEY):
                    raise RuntimeError(
                        "Login failed: Unable to access the specified space."
                    )

                log("Login successful.")
                return

            except Exception as e:
                if attempt < max_retries - 1:
                    log(f"Login attempt {attempt + 1} failed: {e}")
                    log("Retrying immediately...")
                else:
                    log(f"All {max_retries} login attempts failed.")
                    raise RuntimeError(
                        f"Login failed after {max_retries} attempts: {e}"
                    )

    def find_page(self):
        """找到对应的Confluence页面"""
        # 首先找到feature folder
        child_pages = self.con.get_page_child_by_type(
            ROOT_PAGE_ID, type="page", start=0, limit=3000
        )

        feature_folder_id = None
        if child_pages:
            for item in child_pages:
                if item["title"] == self.feature_name:
                    feature_folder_id = item["id"]
                    break

        if not feature_folder_id:
            raise RuntimeError(f"Feature folder '{self.feature_name}' not found")

        # 然后找到changeId页面
        change_pages = self.con.get_page_child_by_type(
            feature_folder_id, type="page", start=0, limit=3000
        )

        self.page_id = None
        if change_pages:
            for item in change_pages:
                if item["title"] == self.change_id:
                    self.page_id = item["id"]
                    break

        if not self.page_id:
            raise RuntimeError(
                f"Change page '{self.change_id}' not found in feature '{self.feature_name}'"
            )

    def update_feedback(self):
        """更新页面中的feedback信息"""
        page = self.con.get_page_by_id(self.page_id, expand="body.storage,version")
        if not page:
            raise RuntimeError(f"Failed to retrieve page with ID {self.page_id}.")

        current_content = page["body"]["storage"]["value"]

        try:
            new_content = update_commit_feedback_legacy_compatible(
                current_content,
                self.commit_id,
                self.file_path,
                self.function_location,
                self.feedback_data,
            )

            self.con.update_page(
                page_id=self.page_id,
                title=self.change_id,
                body=new_content,
                type="page",
            )

            log(
                f"Successfully updated feedback for commit {self.commit_id} in page {self.change_id}"
            )
            log(f"Updated file: {self.file_path}, location: {self.function_location}")

        except ValueError as e:
            if "Commit section" in str(e) and "not found" in str(e):
                log(f"🔍 Commit {self.commit_id[:8]} not found in Confluence page")
                log("📋 Available commits in page:")

                # 显示页面中存在的commits用于调试
                from bs4 import BeautifulSoup

                soup = BeautifulSoup(current_content, "html.parser")
                code_elements = soup.find_all("code")
                found_commits = []
                for code_elem in code_elements:
                    text = code_elem.get_text().strip()
                    # 检查是否是commit ID格式（8位十六进制）
                    if len(text) == 8 and all(
                        c in "0123456789abcdefABCDEF" for c in text
                    ):
                        parent_p = code_elem.find_parent("p")
                        if parent_p and (
                            "commit:" in parent_p.get_text().lower()
                            or "📋" in parent_p.get_text()
                        ):
                            found_commits.append(text)

                if found_commits:
                    for i, commit in enumerate(found_commits, 1):
                        log(f"   {i}. {commit}")
                else:
                    log("   ❌ No commits found in page")

                log(
                    f"💡 Solution: Ensure commit {self.commit_id[:8]} has been uploaded to Confluence before updating feedback"
                )
                raise RuntimeError(
                    f"Commit {self.commit_id[:8]} not found in Confluence page. Available commits: {found_commits}"
                )
            else:
                raise RuntimeError(f"Failed to update feedback: {e}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Update feedback in Confluence page.")
    parser.add_argument(
        "-f",
        "--feature_name",
        required=True,
        help="Feature name (folder name in Confluence)",
    )
    parser.add_argument(
        "-p",
        "--project_name",
        required=True,
        help="Project name",
    )
    parser.add_argument(
        "-c",
        "--change_id",
        required=True,
        help="Change ID (page title in Confluence)",
    )
    parser.add_argument(
        "-i",
        "--commit_id",
        required=True,
        help="Commit ID to identify specific commit",
    )
    parser.add_argument(
        "--file_path",
        required=True,
        help="File path of the feedback item",
    )
    parser.add_argument(
        "--function_location",
        required=True,
        help="Function location of the feedback item",
    )
    parser.add_argument(
        "--feedback_data_base64",
        required=True,
        help="Feedback data as Base64-encoded JSON string",
    )

    args = parser.parse_args()

    if not all(
        [
            args.feature_name,
            args.project_name,
            args.change_id,
            args.commit_id,
            args.file_path,
            args.function_location,
            args.feedback_data_base64,
        ]
    ):
        raise ValueError("All arguments are required.")

    try:
        # Decode Base64-encoded JSON
        feedback_json = base64.b64decode(args.feedback_data_base64).decode("utf-8")
        feedback_data = json.loads(feedback_json)
    except (binascii.Error, UnicodeDecodeError) as e:
        raise ValueError(f"Invalid Base64 encoding: {e}")
    except json.JSONDecodeError as e:
        raise ValueError(f"Invalid JSON format for feedback data: {e}")

    if USERNAME and PASSWORD:
        updater = UpdateConfluenceFeedback(
            args.feature_name,
            args.project_name,
            args.change_id,
            args.commit_id,
            args.file_path,
            args.function_location,
            feedback_data,
        )
    else:
        raise ValueError("Confluence credentials are not set.")
