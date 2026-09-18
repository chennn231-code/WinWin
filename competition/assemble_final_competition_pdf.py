import argparse
from pathlib import Path

from pypdf import PdfReader, PdfWriter


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_TARGET = ROOT / "competition" / "deliverables" / "B_馬偕醫護管理專科學校_先吃飯再解決問題.pdf"
OFFICIAL_COVER = ROOT / "competition" / "source" / "official-cover.pdf"


def main():
    parser = argparse.ArgumentParser(description="Combine the preserved official cover with a 15-page body PDF")
    parser.add_argument("body_pdf", type=Path)
    parser.add_argument("--output", type=Path, default=DEFAULT_TARGET)
    args = parser.parse_args()
    cover = PdfReader(str(OFFICIAL_COVER))
    body = PdfReader(str(args.body_pdf))
    if len(cover.pages) != 1:
        raise RuntimeError(f"Expected one official cover page, got {len(cover.pages)}")
    if len(body.pages) != 15:
        raise RuntimeError(f"Expected 15 body pages, got {len(body.pages)}")

    writer = PdfWriter()
    writer.add_page(cover.pages[0])
    for page in body.pages:
        writer.add_page(page)
    writer.add_metadata({
        "/Title": "2026 NTIN-SCIC B組分組計畫書｜馬偕醫護管理專科學校｜先吃飯再解決問題",
        "/Subject": "封面不計頁數；正文15頁",
        "/Author": "先吃飯再解決問題",
    })
    temp = args.output.with_suffix(".assembling.pdf")
    with temp.open("wb") as handle:
        writer.write(handle)
    temp.replace(args.output)
    print(args.output)


if __name__ == "__main__":
    main()
