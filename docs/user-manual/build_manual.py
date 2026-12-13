"""Rebuild the printable manual from its editable Markdown source.

Run with the Codex bundled Python. This does not import or mutate the app.
"""
from __future__ import annotations

import html
import json
import re
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from PIL import Image as PILImage
from reportlab.platypus import (
    BaseDocTemplate, Frame, PageTemplate, Paragraph, Spacer, PageBreak,
    Table, TableStyle, Image, Flowable, KeepTogether,
)
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path(__file__).with_name("TIMEFLOW_User_Manual.md")
OUTPUT = ROOT / "output" / "pdf" / "TIMEFLOW_User_Manual_Illustrated.pdf"
QA = ROOT / "tmp" / "manual-screenshots-qa"
REGIONS = json.loads(Path(__file__).with_name("screenshot_regions.json").read_text(encoding="utf-8"))
WIDTH, HEIGHT = letter
MARGIN_X = 48
MARGIN_TOP = 49
MARGIN_BOTTOM = 49
BODY_WIDTH = WIDTH - 2 * MARGIN_X

for name, filename in [
    ("Arial", "arial.ttf"), ("Arial-Bold", "arialbd.ttf"),
    ("Arial-Italic", "ariali.ttf"), ("Arial-BoldItalic", "arialbi.ttf"),
]:
    path = Path("C:/Windows/Fonts") / filename
    if not path.exists():
        raise FileNotFoundError(f"Manual font missing: {path}")
    pdfmetrics.registerFont(TTFont(name, str(path)))
pdfmetrics.registerFontFamily("Arial", normal="Arial", bold="Arial-Bold",
                            italic="Arial-Italic", boldItalic="Arial-BoldItalic")

styles = {
    "title": ParagraphStyle("ManualTitle", fontName="Arial-Bold", fontSize=32,
                            leading=37, textColor=colors.black, spaceAfter=18),
    "h1": ParagraphStyle("Chapter", fontName="Arial-Bold", fontSize=21,
                         leading=25, textColor=colors.black, spaceAfter=15,
                         keepWithNext=True),
    "h2": ParagraphStyle("Subsection", fontName="Arial-Bold", fontSize=12,
                         leading=15, textColor=colors.black, spaceBefore=8,
                         spaceAfter=6, keepWithNext=True),
    "body": ParagraphStyle("Body", fontName="Arial", fontSize=10.8,
                           leading=14.5, textColor=colors.HexColor("#171717"),
                           spaceAfter=8.2, allowWidows=0, allowOrphans=0),
    "list": ParagraphStyle("List", fontName="Arial", fontSize=10.8,
                           leading=14.3, textColor=colors.HexColor("#171717"),
                           leftIndent=15, firstLineIndent=-15, spaceAfter=5.8,
                           allowWidows=0, allowOrphans=0),
    "table": ParagraphStyle("Table", fontName="Arial", fontSize=10.1,
                            leading=13.3, textColor=colors.HexColor("#171717")),
    "thead": ParagraphStyle("TableHeader", fontName="Arial-Bold", fontSize=10.1,
                            leading=13.3, textColor=colors.white),
    "toc": ParagraphStyle("ContentsEntry", fontName="Arial", fontSize=10.8,
                          leading=14.4, spaceAfter=5.9, textColor=colors.black),
    "edition": ParagraphStyle("Edition", fontName="Arial", fontSize=11,
                              leading=15, spaceAfter=15, textColor=colors.black),
    "caption": ParagraphStyle("ScreenshotCaption", fontName="Arial", fontSize=10.4,
                              leading=13.8, textColor=colors.black, spaceBefore=8,
                              spaceAfter=14),
}


class Screenshot(Flowable):
    """Display an authentic full capture with an optional PDF-only viewport.

    Cropping here clips the original image on the document canvas. It neither
    changes its pixels nor reconstructs application UI.
    """
    def __init__(self, reference):
        super().__init__()
        self.reference = reference
        self.path = SOURCE.parent / reference.split("#", 1)[0]
        if not self.path.is_file():
            raise FileNotFoundError(f"Manual screenshot missing: {self.path}")
        with PILImage.open(self.path) as source_image:
            self.source_width, self.source_height = source_image.size
        x,y,w,h = REGIONS.get(reference, [0,0,self.source_width,self.source_height])
        if min(x,y) < 0 or w <= 0 or h <= 0 or x+w > self.source_width or y+h > self.source_height:
            raise ValueError(f"Screenshot viewport outside original image: {reference}")
        self.crop = (x,y,w,h)
        self.scale = min(BODY_WIDTH/w, 510/h)
        self.width, self.height = w*self.scale, h*self.scale
        self.hAlign = "CENTER"

    def draw(self):
        canvas = self.canv
        x,y,w,h = self.crop
        canvas.saveState()
        viewport = canvas.beginPath()
        viewport.rect(0,0,self.width,self.height)
        canvas.clipPath(viewport, stroke=0, fill=0)
        canvas.drawImage(ImageReader(str(self.path)), -x*self.scale,
                         -(self.source_height-y-h)*self.scale,
                         width=self.source_width*self.scale,
                         height=self.source_height*self.scale)
        canvas.restoreState()


def markup(text: str) -> str:
    text = html.escape(text)
    text = re.sub(r"`([^`]+)`", r'<font name="Courier" size="9.4">\1</font>', text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", text)
    return text


def para(text: str, style: str = "body") -> Paragraph:
    return Paragraph(markup(text), styles[style])


def table(rows: list[list[str]], chapter: int) -> Table:
    # Intentional unequal widths for action-to-purpose mappings.
    first_ratio = 0.34
    if chapter in (3, 24):
        first_ratio = 0.26
    elif chapter in (7, 13):
        first_ratio = 0.29
    elif chapter == 27:
        first_ratio = 0.42
    count = len(rows[0])
    widths = [BODY_WIDTH * first_ratio]
    widths += [(BODY_WIDTH - widths[0]) / (count - 1)] * (count - 1)
    cells = [[para(value, "thead" if row_index == 0 else "table")
              for value in row] for row_index, row in enumerate(rows)]
    result = Table(cells, colWidths=widths, repeatRows=1, hAlign="LEFT",
                   spaceBefore=2, spaceAfter=10)
    commands = [
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D9D9D9")),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#183654")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 9),
        ("RIGHTPADDING", (0, 0), (-1, -1), 9),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]
    for index in range(1, len(rows)):
        commands.append(("BACKGROUND", (0, index), (-1, index),
                         colors.HexColor("#F1F5F8") if index % 2 == 0 else colors.white))
    result.setStyle(TableStyle(commands))
    return result


def blocks(lines: list[str], chapter: int = 0):
    result = []
    index = 0
    while index < len(lines):
        line = lines[index].strip()
        if not line or line == "---":
            index += 1
            continue
        if line.startswith("## "):
            if line == "## Screen reference":
                result.append(PageBreak())
            result.append(para(line[3:], "h2"))
        elif line.startswith("!["):
            matched = re.fullmatch(r"!\[([^\]]+)\]\(([^)]+)\)", line)
            if not matched:
                raise ValueError(f"Malformed screenshot reference: {line}")
            caption, reference = matched.groups()
            result.append(KeepTogether([Screenshot(reference), para(caption, "caption")]))
        elif line.startswith("| "):
            rows = []
            while index < len(lines) and lines[index].strip().startswith("|"):
                cells = [s.strip() for s in lines[index].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-+:?", s) for s in cells):
                    rows.append(cells)
                index += 1
            if len({len(row) for row in rows}) != 1:
                raise ValueError(f"Malformed table in chapter {chapter}")
            result.append(table(rows, chapter))
            continue
        elif line.startswith("- "):
            result.append(para("• " + line[2:], "list"))
        elif re.match(r"^\d+\. ", line):
            result.append(para(line, "list"))
        else:
            result.append(para(line))
        index += 1
    return result


class ManualDoc(BaseDocTemplate):
    def __init__(self, path: Path):
        super().__init__(str(path), pagesize=letter, leftMargin=MARGIN_X,
                         rightMargin=MARGIN_X, topMargin=MARGIN_TOP,
                         bottomMargin=MARGIN_BOTTOM, title="TimeFlow User Manual",
                         author="TimeFlow", subject="How to prepare and operate TimeFlow 1.5.0")
        frame = Frame(MARGIN_X, MARGIN_BOTTOM, BODY_WIDTH,
                      HEIGHT - MARGIN_TOP - MARGIN_BOTTOM,
                      leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
        self.addPageTemplates(PageTemplate(id="manual", frames=frame, onPage=self.footer))
        self.chapter_pages = {}

    def footer(self, canvas, doc):
        canvas.saveState()
        canvas.setFont("Arial", 8.4)
        canvas.setFillColor(colors.HexColor("#555555"))
        canvas.drawString(MARGIN_X, 27, "TimeFlow 1.5.0  |  User manual  |  17 October 2026")
        canvas.drawRightString(WIDTH - MARGIN_X, 27, str(doc.page))
        if doc.page > 2:
            canvas.setFillColor(colors.black)
            canvas.setFont("Arial", 8.2)
            canvas.drawString(MARGIN_X, HEIGHT - 26, "TimeFlow User Manual")
        canvas.restoreState()

    def afterFlowable(self, flowable):
        if hasattr(flowable, "chapter_number"):
            number = flowable.chapter_number
            self.chapter_pages[number] = self.page
            key = f"chapter_{number}"
            self.canv.bookmarkPage(key)
            self.canv.addOutlineEntry(flowable.getPlainText(), key, level=0, closed=False)


class ContentsEntry(Flowable):
    def __init__(self, number, title, page):
        super().__init__()
        self.number, self.title, self.target_page = number, title, page
        self.width, self.height = BODY_WIDTH, 20.3

    def draw(self):
        canvas = self.canv
        canvas.setFont("Arial", 10.8)
        canvas.setFillColor(colors.black)
        canvas.drawString(0, 6, self.title)
        text_width = pdfmetrics.stringWidth(self.title, "Arial", 10.8)
        if text_width > self.width - 38:
            raise ValueError(f"Contents title too wide: {self.title}")
        if self.target_page:
            canvas.drawRightString(self.width, 6, str(self.target_page))
            dot_width = pdfmetrics.stringWidth(". ", "Arial", 9)
            dots = max(0, int((self.width - 30 - text_width) / dot_width))
            canvas.setFont("Arial", 9)
            canvas.setFillColor(colors.HexColor("#888888"))
            canvas.drawString(text_width + 7, 6, ". " * dots)
        canvas.linkRect("", f"chapter_{self.number}", (0, 0, self.width, self.height),
                        relative=1, thickness=0)


def build(chapters, intro, known_pages=None):
    doc = ManualDoc(OUTPUT)
    story = []
    logo = ROOT / "src" / "assets" / "timeflow-icon-dark.png"
    if not logo.exists():
        raise FileNotFoundError(f"Branding asset missing: {logo}")
    story.append(Image(str(logo), width=58, height=58, hAlign="LEFT"))
    story.append(Spacer(1, 20))
    story.append(para("TimeFlow User Manual", "title"))
    story.append(para("Version 1.5.0  |  Illustrated edition 17 October 2026", "edition"))
    story += blocks(intro)
    story.append(PageBreak())
    story.append(para("Contents", "h1"))
    story.append(para("Select a chapter to jump to it. PDF bookmarks also provide chapter navigation."))
    story.append(Spacer(1, 8))
    for number, title, _ in chapters:
        page = (known_pages or {}).get(number, "")
        story.append(ContentsEntry(number, title, page))
    for number, title, content in chapters:
        story.append(PageBreak())
        heading = para(title, "h1")
        heading.chapter_number = number
        story.append(heading)
        story += blocks(content, number)
    doc.build(story)
    return doc.chapter_pages


def main():
    source = SOURCE.read_text(encoding="utf-8")
    if any(c in source for c in ["\u2011", "\u2013", "\u2014"]):
        raise ValueError("Non-ASCII dash found in manual source")
    parts = re.split(r"(?m)^# (\d+ [^\n]+)\n", source)
    if len(parts) != 57:
        raise ValueError(f"Expected 28 chapters, found {(len(parts)-1)//2}")
    intro = parts[0].splitlines()[4:]
    chapters = []
    for index in range(1, len(parts), 2):
        title = parts[index].strip()
        number = int(title.split()[0])
        chapters.append((number, title, parts[index+1].splitlines()))
    if [n for n, _, _ in chapters] != list(range(1, 29)):
        raise ValueError("Chapter sequence is not continuous")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    QA.mkdir(parents=True, exist_ok=True)
    first = build(chapters, intro)
    second = build(chapters, intro, first)
    if first != second:
        raise RuntimeError(f"Pagination changed between builds: {first} vs {second}")
    reader = PdfReader(OUTPUT)
    texts = [page.extract_text() or "" for page in reader.pages]
    if len(texts) < 30:
        raise AssertionError(f"Unexpectedly short manual: {len(texts)} pages")
    for index, text in enumerate(texts, 1):
        if len(text.split()) < 80 and not list(reader.pages[index-1].images):
            raise AssertionError(f"Suspiciously empty page {index}")
        if "<b>" in text or "**" in text:
            raise AssertionError(f"Unrendered markup on page {index}")
    for number, title, _ in chapters:
        page = second[number]
        if title not in texts[page-1].replace("\n", " "):
            # Headings can wrap with spaces that text extraction preserves differently.
            compact = re.sub(r"\s+", "", texts[page-1])
            if re.sub(r"\s+", "", title) not in compact:
                raise AssertionError(f"Chapter {number} missing at page {page}")
    links = sum(len(page.get("/Annots", [])) for page in reader.pages)
    if links < 28:
        raise AssertionError(f"Missing contents links: {links}")
    outline = reader.outline
    if len(outline) != 28:
        raise AssertionError(f"Expected 28 chapter bookmarks, found {len(outline)}")
    for target, (number, _, _) in zip(outline, chapters):
        if reader.get_destination_page_number(target) + 1 != second[number]:
            raise AssertionError(f"Bookmark {number} points to the wrong page")
    image_refs = re.findall(r"!\[[^\]]+\]\(([^)]+)\)", source)
    if len(image_refs) < 15:
        raise AssertionError(f"Expected at least 15 screenshot references, found {len(image_refs)}")
    screenshot_pages = [i+1 for i,p in enumerate(reader.pages) if i > 0 and list(p.images)]
    if len(screenshot_pages) < 12:
        raise AssertionError(f"Screenshots not embedded across the expected chapters: {screenshot_pages}")
    report = {
        "pages": len(texts), "words": len(source.split()), "contents_links": links,
        "screenshot_references": len(image_refs), "unique_screenshots": len(set(r.split('#')[0] for r in image_refs)),
        "screenshot_pages": screenshot_pages,
        "chapters": [{"chapter": n, "title": t, "page": second[n]} for n,t,_ in chapters],
        "page_word_counts": [len(t.split()) for t in texts],
    }
    (QA / "structural-qa.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    (QA / "extracted-text.txt").write_text("\n\n".join(texts), encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"PDF written and structurally verified: {OUTPUT}")


if __name__ == "__main__":
    main()
