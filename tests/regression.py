"""CoC regression checks with synthetic data only. No account or network needed."""
import argparse
import json
import os
import tempfile
from pathlib import Path

from docx import Document
from openpyxl import Workbook, load_workbook
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
KEY = "code-and-context:local-workspace-v1"
FMT = "code-and-context-workspace"


def workspace(page):
    return json.loads(page.evaluate("(key) => localStorage.getItem(key)", KEY))


def fixture_files(tmp):
    w = Workbook()
    s = w.active
    s.title = "振り返り"
    s.append(["回答者ID", "学年", "振り返りコメント", "クラス"])
    s.append(["001", "2年", "今日はペアで話す活動が楽しかった。", "A"])
    s.append(["002", "1年", "英語での説明が難しかった。", "B"])
    s = w.create_sheet("別のシート")
    s.append(["ID", "学年", "コメント", "クラス"])
    s.append(["003", "3年", "聞き合った。", "C"])
    w.save(tmp / "test.xlsx")
    (tmp / "text.txt").write_text("Synthetic text sample", encoding="utf8")
    (tmp / "sample.rtf").write_text(r"{\rtf1\ansi Synthetic RTF sample}", encoding="ascii")
    d = Document()
    d.add_paragraph("Synthetic Word sample")
    d.save(tmp / "sample.docx")
    fixture = {
        "format": FMT, "v": 1, "name": "テスト分析",
        "data": {
            "v": 1, "docs": [{"id": "doc1", "title": "Sample", "text": "ペアで話した。楽しかった。"}],
            "codes": [{"id": "code1", "name": "対話", "cat": "経験", "color": "#f8ce87", "memo": "定義"}],
            "clips": [{"id": "clip1", "doc": "doc1", "code": "code1", "start": 0, "end": 3,
                       "interp": "", "memo": "メモ"}],
            "categories": ["経験"],
        },
    }
    (tmp / "sample.coc").write_text(json.dumps(fixture, ensure_ascii=False), encoding="utf8")
    (tmp / "legacy.json").write_text(json.dumps(fixture["data"], ensure_ascii=False), encoding="utf8")
    return fixture


def excel_import(page, tmp):
    page.locator("#txt").set_input_files(str(tmp / "test.xlsx"))
    dialog = page.locator("dialog.excel-import-dialog")
    expect(dialog).to_be_visible()
    dialog.locator("input[value=file]").check()
    expect(dialog.locator("#excelCodeHeading")).to_be_visible()
    expect(dialog.locator("#excelReferenceHeading")).to_be_visible()
    code = lambda c: dialog.locator(f'input[data-code-column][value="{c}"]')
    ref = lambda c: dialog.locator(f'input[data-reference-column][value="{c}"]')
    submit = dialog.locator("button[type=submit]")
    expect(submit).to_be_disabled()
    ref(0).check()
    expect(submit).to_be_disabled()
    code(2).check()
    expect(ref(2)).to_be_disabled()
    expect(submit).to_be_enabled()
    ref(1).check()
    expect(dialog.locator(".excel-import-preview")).to_contain_text("今日はペアで話す活動が楽しかった。")
    expect(dialog.locator(".excel-import-preview")).to_contain_text("001")
    code(0).check()
    expect(ref(0)).not_to_be_checked()
    expect(ref(0)).to_be_disabled()
    code(0).uncheck()
    expect(ref(0)).to_be_enabled()
    ref(0).check()
    dialog.locator("label.inline input[type=checkbox]").uncheck()
    expect(code(2)).to_be_checked()
    expect(ref(1)).to_be_checked()
    dialog.locator("label.inline input[type=checkbox]").check()
    submit.click()
    expect(dialog).not_to_be_visible()
    expect(page.locator(".sheet-source-table")).to_be_visible()
    expect(page.locator(".sheet-source-table td.ref-only")).to_have_count(4)
    assert workspace(page)["data"]["docs"][0]["table"]["sheets"][0]["coding"] == [False, False, True]

    page.locator("#txt").set_input_files(str(tmp / "test.xlsx"))
    expect(dialog).to_be_visible()
    dialog.locator("input[value=file]").check()
    dialog.locator("select").first.select_option("all")
    expect(code(2)).to_be_enabled()
    code(2).check()
    expect(submit).to_be_enabled()
    submit.click()
    expect(dialog).not_to_be_visible()
    expect(page.locator(".sheet-source-table")).to_have_count(2)
    expect(page.locator(".sheet-source-table td.ref-only")).to_have_count(0)

    page.locator("#langEn").click()
    page.locator("#txt").set_input_files(str(tmp / "test.xlsx"))
    expect(dialog).to_be_visible()
    dialog.locator("input[value=file]").check()
    expect(dialog.locator("#excelCodeHeading")).to_contain_text("Choose columns to code")
    expect(dialog.locator("#excelReferenceHeading")).to_contain_text("optional")
    code(2).check()
    ref(0).check()
    page.set_viewport_size({"width": 390, "height": 844})
    dialog.locator("input[value=rows]").check()
    expect(dialog.locator("#excelCodeHeading")).not_to_be_visible()
    dialog.locator("select").nth(1).select_option("2")
    expect(submit).to_be_enabled()
    submit.click()
    expect(dialog).not_to_be_visible()
    expect(page.locator("#docs [data-data-id]")).to_have_count(4)
    assert len(workspace(page)["data"]["docs"]) == 4


def analysis_and_backup(page, tmp, fixture):
    page.locator("#json").set_input_files(str(tmp / "sample.coc"))
    expect(page.locator("#currentProjectName")).to_have_text(fixture["name"])
    assert workspace(page) == fixture
    # Reopen the same stored analysis without migration.
    page.reload()
    expect(page.locator("#currentProjectName")).to_have_text(fixture["name"])
    assert workspace(page) == fixture
    expect(page.locator("#surface")).to_contain_text("ペアで話した")
    page.locator("#byCode").click()
    expect(page.locator("#clips")).to_contain_text("メモ")
    page.locator("#byData").click()
    expect(page.locator("#clips")).to_contain_text("ペアで")
    page.locator("#byMatrix").click()
    expect(page.locator(".matrix-table")).to_contain_text("対話")
    expect(page.locator(".matrix-table")).to_contain_text("ペアで")

    with page.expect_download() as event:
        page.locator("#backup").click()
    dl = event.value
    path = tmp / "export.coc"
    dl.save_as(str(path))
    assert dl.suggested_filename.endswith(".coc")
    assert json.loads(path.read_text(encoding="utf8")) == fixture

    with page.expect_download() as event:
        page.locator("#xlsx").click()
    xlsx = tmp / "export.xlsx"
    event.value.save_as(str(xlsx))
    wb = load_workbook(xlsx, read_only=True)
    assert wb.sheetnames == ["コード別分析", "データ別分析", "マトリックス", "コード一覧", "テキスト一覧"]
    assert list(wb["コード別分析"].values)[1][:5] == ("Sample", "経験", "対話", "ペアで", "メモ")
    wb.close()

    page.locator("#tabRead").click()
    # Create a new code using the actual edit dialog and apply it to a text
    # selection through the app's selection menu.
    page.locator("#addCode").click()
    page.locator("#dlg").get_by_label("コード名",exact=True).fill("気持ち")
    page.locator("#saveDialog").click()
    expect(page.locator("#dlg")).not_to_be_visible()
    expect(page.locator("#codes")).to_contain_text("気持ち")
    page.locator("#surface").evaluate("""(el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const at = node.textContent.indexOf('楽しかった');
        if (at >= 0) { const r = document.createRange(); r.setStart(node, at);
          r.setEnd(node, at+'楽しかった'.length); const s = getSelection();
          s.removeAllRanges(); s.addRange(r); break; }
      }
    }""")
    page.locator("#surface").press("Shift+F10")
    expect(page.locator("#contextCode")).to_be_visible()
    page.locator("#contextCode").get_by_role("menuitem", name="気持ち").click()
    assert len(workspace(page)["data"]["clips"]) == 2
    page.locator("#undoAnalysis").click()
    assert len(workspace(page)["data"]["clips"]) == 1
    page.locator("#redoAnalysis").click()
    assert len(workspace(page)["data"]["clips"]) == 2
    page.locator("#json").set_input_files(str(tmp / "legacy.json"))
    expect(page.locator("#replaceAnalysisDialog")).to_be_visible()
    page.locator("#replaceConfirm").click()
    expect(page.locator("#replaceAnalysisDialog")).not_to_be_visible()
    assert workspace(page)["data"] == fixture["data"]
    # Restore current-format backup again, confirming exact preserved data.
    page.locator("#json").set_input_files(str(path))
    expect(page.locator("#replaceAnalysisDialog")).to_be_visible()
    page.locator("#replaceConfirm").click()
    expect(page.locator("#replaceAnalysisDialog")).not_to_be_visible()
    assert workspace(page) == fixture

    page.locator("#txt").set_input_files([
        str(tmp / "text.txt"), str(tmp / "sample.docx"), str(tmp / "sample.rtf")
    ])
    expect(page.locator("#docs")).to_contain_text("sample")
    expect(page.locator("#docs [data-data-id]")).to_have_count(4)
    imported = {d["text"] for d in workspace(page)["data"]["docs"][1:]}
    assert imported == {"Synthetic text sample", "Synthetic Word sample", "Synthetic RTF sample"}
    before = workspace(page)
    page.reload()
    assert workspace(page) == before
    page.locator("#langEn").click()
    expect(page.locator("#byMatrix")).to_have_text("Matrix")
    page.reload()
    expect(page.locator("#byMatrix")).to_have_text("Matrix")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--html", type=Path, default=ROOT / "index.html")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as directory, sync_playwright() as p:
        tmp = Path(directory)
        fixture = fixture_files(tmp)
        browser = p.chromium.launch(
            executable_path=os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE") or None,
            args=["--no-sandbox"],
        )
        for test in (excel_import, analysis_and_backup):
            # Fresh context: never read or update the user's real analysis.
            context = browser.new_context(accept_downloads=True, viewport={"width": 1440, "height": 1050})
            page = context.new_page()
            errors, external = [], []
            page.on("pageerror", lambda err: errors.append(str(err)))
            page.on("request", lambda req: external.append(req.url) if req.url.startswith(("http:", "https:")) else None)
            page.goto(args.html.resolve().as_uri())
            if test is excel_import:
                test(page, tmp)
            else:
                test(page, tmp, fixture)
            assert not errors, errors
            assert not external, external
            context.close()
            print("PASS:", test.__name__)
        browser.close()


if __name__ == "__main__":
    main()
