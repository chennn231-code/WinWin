from __future__ import annotations

import re
import shutil
import subprocess
import tempfile
import os
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import KeepInFrame, Paragraph, Spacer, Table, TableStyle
from pypdf import PdfReader, PdfWriter

from build_final_competition_document import parse_pages


ROOT = Path(__file__).resolve().parents[1]
DELIVERABLES = ROOT / "competition" / "deliverables"
SOURCE = DELIVERABLES / "WINWIN_COMPETITION_NARRATIVE_REVISION_DRAFT.md"
BASENAME = "B_馬偕醫護管理專科學校_先吃飯再解決問題"
PDF = DELIVERABLES / f"{BASENAME}.pdf"
DOCX = DELIVERABLES / f"{BASENAME}.docx"
OFFICIAL_COVER = ROOT / "competition" / "source" / "official-cover.pdf"


def resolve_cjk_font() -> Path:
    configured = os.environ.get("WINWIN_CJK_FONT")
    candidates = [
        Path(configured) if configured else None,
        Path("/System/Library/Fonts/STHeiti Medium.ttc"),
        Path("/System/Library/Fonts/PingFang.ttc"),
        Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"),
    ]
    for candidate in candidates:
        if candidate and candidate.is_file():
            return candidate
    raise RuntimeError("No CJK font found; set WINWIN_CJK_FONT to a locally licensed font file")


FONT_PATH = resolve_cjk_font()

NAVY = colors.HexColor("#315F6B")
TEAL = colors.HexColor("#5F8F87")
PALE = colors.HexColor("#EAF3F1")
CREAM = colors.HexColor("#F8F4EA")
GRAY = colors.HexColor("#59636A")
LIGHT = colors.HexColor("#D9E1E3")

pdfmetrics.registerFont(TTFont("CJK", str(FONT_PATH), subfontIndex=0))


def esc(text: str) -> str:
    return (text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            .replace("**", "").replace("`", ""))


def style(name, size, leading, *, color=colors.black, bold=False, align=TA_LEFT,
          before=0, after=0, left=0):
    return ParagraphStyle(
        name, fontName="CJK", fontSize=size, leading=leading, textColor=color,
        alignment=align, spaceBefore=before, spaceAfter=after, leftIndent=left,
        wordWrap="CJK",
    )


BODY = style("body", 10.6, 16.2, after=4)
HEADING = style("heading", 12.4, 18, color=NAVY, before=5, after=3)
QUOTE = style("quote", 9.8, 15.2, color=NAVY, before=2, after=4, left=8)
BULLET = style("bullet", 10.3, 15.7, after=2, left=14)
TABLE_TEXT = style("table", 8.25, 11.3)
TABLE_HEAD = style("table-head", 8.25, 11.3, color=colors.white, align=TA_CENTER)
FLOW = style("flow", 8.3, 11.4, color=NAVY, align=TA_CENTER)


def parse_content(content: str, page_no: int):
    flowables = []
    lines = content.splitlines()
    i = 0
    while i < len(lines):
        s = lines[i].strip()
        if s.startswith("```"):
            i += 1
            labels = []
            while i < len(lines) and not lines[i].strip().startswith("```"):
                labels.extend(x.strip() for x in lines[i].split("→") if x.strip())
                i += 1
            for start in range(0, len(labels), 4):
                chunk = labels[start:start + 4]
                row = [Paragraph(esc(x), FLOW) for x in chunk]
                t = Table([row], colWidths=[16.8 * cm / len(chunk)] * len(chunk))
                t.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, -1), PALE),
                    ("BOX", (0, 0), (-1, -1), .35, colors.white),
                    ("INNERGRID", (0, 0), (-1, -1), .35, colors.white),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ]))
                flowables.extend([t, Spacer(1, 3)])
        elif s.startswith("|"):
            raw_rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                cells = [esc(x.strip()) for x in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-{3,}:?", x) for x in cells):
                    raw_rows.append(cells)
                i += 1
            cols = max(len(r) for r in raw_rows)
            rows = []
            for ridx, row in enumerate(raw_rows):
                row += [""] * (cols - len(row))
                rows.append([Paragraph(x, TABLE_HEAD if ridx == 0 else TABLE_TEXT) for x in row])
            usable = 16.8 * cm
            if cols == 2:
                widths = [usable * .28, usable * .72]
            elif cols == 3:
                widths = [usable * .20, usable * .42, usable * .38]
            elif cols == 5:
                widths = [usable * .16, usable * .21, usable * .24, usable * .20, usable * .19]
            else:
                widths = [usable / cols] * cols
            t = Table(rows, colWidths=widths, repeatRows=1)
            commands = [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("GRID", (0, 0), (-1, -1), .4, LIGHT),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
            for ridx in range(1, len(rows)):
                commands.append(("BACKGROUND", (0, ridx), (-1, ridx), colors.white if ridx % 2 else colors.HexColor("#F5F8F8")))
            t.setStyle(TableStyle(commands))
            flowables.extend([t, Spacer(1, 4)])
            continue
        elif s.startswith("#### "):
            flowables.append(Paragraph(esc(s[5:]), HEADING))
        elif re.match(r"^\d+\. ", s):
            flowables.append(Paragraph(esc(s), BULLET))
        elif s.startswith("- "):
            flowables.append(Paragraph("• " + esc(s[2:]), BULLET))
        elif s.startswith("> "):
            flowables.append(Paragraph(esc(s[2:]), QUOTE))
        elif s:
            flowables.append(Paragraph(esc(s), BODY))
        i += 1
    return flowables


def draw_body_page(canvas: Canvas, number: int, title: str, content: str):
    left, right = 2.1 * cm, 18.9 * cm
    top = 28.0 * cm
    canvas.setFillColor(NAVY)
    canvas.rect(left, top - 1.35 * cm, 1.55 * cm, 1.35 * cm, fill=1, stroke=0)
    canvas.setFillColor(CREAM)
    canvas.rect(left + 1.55 * cm, top - 1.35 * cm, right - left - 1.55 * cm, 1.35 * cm, fill=1, stroke=0)
    canvas.setFillColor(colors.white)
    canvas.setFont("CJK", 14)
    canvas.drawCentredString(left + .775 * cm, top - .88 * cm, f"{number:02d}")
    canvas.setFillColor(colors.black)
    title_size = 15.2
    title_width = right - (left + 1.85 * cm) - .2 * cm
    while title_size > 9.5 and pdfmetrics.stringWidth(title, "CJK", title_size) > title_width:
        title_size -= .4
    canvas.setFont("CJK", title_size)
    canvas.drawString(left + 1.85 * cm, top - .90 * cm, title)

    flowables = parse_content(content, number)
    max_w = right - left
    max_h = 23.6 * cm
    kif = KeepInFrame(max_w, max_h, flowables, mode="shrink", mergeSpace=True)
    w, h = kif.wrapOn(canvas, max_w, max_h)
    kif.drawOn(canvas, left, 3.05 * cm + max_h - h)

    canvas.setFillColor(GRAY)
    canvas.setFont("CJK", 8.3)
    canvas.drawCentredString(A4[0] / 2, 1.1 * cm, f"WinWin 高齡支持照顧系統　｜　{number}")


def build_pdf():
    pages = parse_pages(SOURCE.read_text(encoding="utf-8"))
    if len(pages) != 15:
        raise RuntimeError(f"Expected 15 body pages, got {len(pages)}")
    if not OFFICIAL_COVER.exists():
        raise RuntimeError(f"Official cover source missing: {OFFICIAL_COVER}")
    with tempfile.TemporaryDirectory(prefix="winwin-competition-") as tmp:
        body_pdf = Path(tmp) / "body.pdf"
        canvas = Canvas(str(body_pdf), pagesize=A4, pageCompression=1)
        canvas.setTitle("WinWin 高齡支持照顧系統 正文15頁")
        canvas.setAuthor("先吃飯再解決問題")
        for idx, (number, title, content) in enumerate(pages):
            draw_body_page(canvas, number, title, content)
            if idx < len(pages) - 1:
                canvas.showPage()
        canvas.save()

        cover_reader = PdfReader(str(OFFICIAL_COVER))
        body_reader = PdfReader(str(body_pdf))
        if len(cover_reader.pages) != 1 or len(body_reader.pages) != 15:
            raise RuntimeError("Cover/body page-count invariant failed")
        writer = PdfWriter()
        writer.add_page(cover_reader.pages[0])
        for page in body_reader.pages:
            writer.add_page(page)
        writer.add_metadata({
            "/Title": "2026 NTIN-SCIC B組分組計畫書 WinWin 高齡支持照顧系統",
            "/Author": "先吃飯再解決問題",
            "/Subject": "既有正式封面1頁，正文15頁",
        })
        writer.write(str(PDF))


def build_docx_from_pdf_pages():
    with tempfile.TemporaryDirectory(prefix="winwin-final-pages-") as tmp:
        render_dir = Path(tmp)
        subprocess.run(["pdftoppm", "-png", "-r", "180", str(PDF), str(render_dir / "page")], check=True)
        page_images = sorted(render_dir.glob("page-*.png"), key=lambda p: int(p.stem.split("-")[-1]))
        if len(page_images) != 16:
            raise RuntimeError(f"Expected 16 rendered pages, got {len(page_images)}")
        doc = Document()
        sec = doc.sections[0]
        sec.page_width = Cm(21)
        sec.page_height = Cm(29.7)
        sec.top_margin = sec.bottom_margin = Cm(0)
        sec.left_margin = sec.right_margin = Cm(0)
        for image_path in page_images:
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = p.paragraph_format.space_after = 0
            p.add_run().add_picture(str(image_path), width=Cm(21), height=Cm(29.68))
        doc.core_properties.title = "2026 NTIN-SCIC B組分組計畫書 WinWin 高齡支持照顧系統"
        doc.core_properties.author = "先吃飯再解決問題"
        doc.core_properties.last_modified_by = "先吃飯再解決問題"
        doc.core_properties.subject = "封面1頁 正文15頁"
        doc.core_properties.comments = ""
        doc.save(DOCX)


if __name__ == "__main__":
    build_pdf()
    build_docx_from_pdf_pages()
    print(PDF)
    print(DOCX)
