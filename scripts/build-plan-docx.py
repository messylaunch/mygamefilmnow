#!/usr/bin/env python3
"""
Build the editable Word version of MASTER-PLAN.md.

    pip install python-docx
    python3 scripts/build-plan-docx.py

Output: deliverables/GameFilmNow-Master-Plan.docx

Fonts are deliberately universal (Arial / Arial Black) so the file opens the
same on any machine and stays easy to edit. Brand colour lives in the accent
rules, heading colour, and table header fills.
"""
import re
import os
import sys

from docx import Document
from docx.shared import Pt, Inches, RGBColor, Emu
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "MASTER-PLAN.md")
OUT_DIR = os.path.join(ROOT, "deliverables")
OUT = os.path.join(OUT_DIR, "GameFilmNow-Master-Plan.docx")

YELLOW = "FFD200"
BLACK = "0A0A0C"
INK = RGBColor(0x14, 0x16, 0x1A)
BODY = RGBColor(0x2C, 0x31, 0x38)
MUTED = RGBColor(0x6B, 0x72, 0x80)
PANEL = "F4F5F7"
LINE = "DFE3E8"

DISPLAY = "Arial Black"
SANS = "Arial"
MONO = "Consolas"


# ---------------------------------------------------------------- xml helpers
# OOXML property children are order-sensitive. python-docx inserts its own
# elements correctly but deletes its ordering tables after class creation, so
# the two we touch are repeated here.
PPR_SEQ = (
    "w:pStyle", "w:keepNext", "w:keepLines", "w:pageBreakBefore", "w:framePr",
    "w:widowControl", "w:numPr", "w:suppressLineNumbers", "w:pBdr", "w:shd",
    "w:tabs", "w:suppressAutoHyphens", "w:kinsoku", "w:wordWrap",
    "w:overflowPunct", "w:topLinePunct", "w:autoSpaceDE", "w:autoSpaceDN",
    "w:bidi", "w:adjustRightInd", "w:snapToGrid", "w:spacing", "w:ind",
    "w:contextualSpacing", "w:mirrorIndents", "w:suppressOverlap", "w:jc",
    "w:textDirection", "w:textAlignment", "w:textboxTightWrap", "w:outlineLvl",
    "w:divId", "w:cnfStyle", "w:rPr", "w:sectPr", "w:pPrChange",
)
TCPR_SEQ = (
    "w:cnfStyle", "w:tcW", "w:gridSpan", "w:hMerge", "w:vMerge", "w:tcBorders",
    "w:shd", "w:noWrap", "w:tcMar", "w:textDirection", "w:tcFitText",
    "w:vAlign", "w:hideMark", "w:headers", "w:cellIns", "w:cellDel",
    "w:cellMerge", "w:tcPrChange",
)


def insert_ordered(pr, el, seq):
    tag = "w:" + el.tag.split("}")[1]
    if tag in seq:
        pr.insert_element_before(el, *seq[seq.index(tag) + 1:])
    else:
        pr.append(el)


def shade(el, fill):
    """Background fill for a Paragraph object or a raw <w:tc> element."""
    if hasattr(el, "_p"):                       # docx Paragraph
        pr, seq = el._p.get_or_add_pPr(), PPR_SEQ
    elif el.tag.endswith("}tc"):                # table cell element
        pr, seq = el.get_or_add_tcPr(), TCPR_SEQ
    else:
        pr, seq = el.get_or_add_pPr(), PPR_SEQ
    s = OxmlElement("w:shd")
    s.set(qn("w:val"), "clear")
    s.set(qn("w:color"), "auto")
    s.set(qn("w:fill"), fill)
    insert_ordered(pr, s, seq)


def border(par, edge="bottom", size=12, color=YELLOW, space=6):
    pr = par._p.get_or_add_pPr()
    bdr = pr.find(qn("w:pBdr"))
    if bdr is None:
        bdr = OxmlElement("w:pBdr")
        insert_ordered(pr, bdr, PPR_SEQ)
    e = OxmlElement(f"w:{edge}")
    e.set(qn("w:val"), "single")
    e.set(qn("w:sz"), str(size))
    e.set(qn("w:space"), str(space))
    e.set(qn("w:color"), color)
    bdr.append(e)


def add_hyperlink(par, text, url):
    part = par.part
    r_id = part.relate_to(
        url,
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink",
        is_external=True,
    )
    link = OxmlElement("w:hyperlink")
    link.set(qn("r:id"), r_id)
    r = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")
    # schema order inside <w:rPr>: rFonts, color, sz, u
    rf = OxmlElement("w:rFonts")
    rf.set(qn("w:ascii"), SANS)
    rf.set(qn("w:hAnsi"), SANS)
    col = OxmlElement("w:color")
    col.set(qn("w:val"), "8A6D00")
    sz = OxmlElement("w:sz")
    sz.set(qn("w:val"), "20")
    u = OxmlElement("w:u")
    u.set(qn("w:val"), "single")
    for e in (rf, col, sz, u):
        rPr.append(e)
    r.append(rPr)
    t = OxmlElement("w:t")
    t.text = text
    t.set(qn("xml:space"), "preserve")
    r.append(t)
    link.append(r)
    par._p.append(link)


def add_toc_field(doc):
    """A real Word table of contents — Word fills it in on first open/update."""
    p = doc.add_paragraph()
    r = p.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = r'TOC \o "1-2" \h \z \u'
    sep = OxmlElement("w:fldChar")
    sep.set(qn("w:fldCharType"), "separate")
    placeholder = OxmlElement("w:t")
    placeholder.text = "Right-click here and choose “Update Field” to build the contents."
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    for el in (begin, instr, sep, placeholder, end):
        r._r.append(el)
    return p


def style_headings(doc):
    """Brand the built-in heading styles so the navigation pane and TOC work."""
    specs = {
        "Heading 1": (DISPLAY, 19, INK, 0, 12),
        "Heading 2": (DISPLAY, 11.5, INK, 16, 5),
        "Heading 3": (SANS, 10.5, INK, 10, 3),
    }
    for name, (font, size, color, before, after) in specs.items():
        st = doc.styles[name]
        st.font.name = font
        st.font.size = Pt(size)
        st.font.color.rgb = color
        st.font.bold = name == "Heading 3"
        st.paragraph_format.space_before = Pt(before)
        st.paragraph_format.space_after = Pt(after)
        st.paragraph_format.keep_with_next = True
        rpr = st.element.get_or_add_rPr()
        rf = rpr.find(qn("w:rFonts"))
        if rf is None:
            rf = OxmlElement("w:rFonts")
            rpr.append(rf)
        for attr in ("w:ascii", "w:hAnsi", "w:cs"):
            rf.set(qn(attr), font)


def page_number_footer(section):
    p = section.footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("GameFilmNow · The Master Plan · ")
    run.font.size = Pt(7.5)
    run.font.color.rgb = MUTED
    run.font.name = SANS
    r = p.add_run()
    r.font.size = Pt(7.5)
    r.font.color.rgb = MUTED
    r.font.name = SANS
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = " PAGE "
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    r._r.append(fld_begin)
    r._r.append(instr)
    r._r.append(fld_end)


# ---------------------------------------------------------------- inline text
INLINE = re.compile(
    r"(\*\*.+?\*\*|__.+?__|(?<!\*)\*[^*\n]+?\*(?!\*)|`[^`]+?`|\[[^\]]+?\]\([^)]+?\))"
)


def write_inline(par, text, size=10, color=BODY, bold=False, italic=False, font=SANS):
    """Render a markdown inline string into an existing paragraph."""
    text = text.replace("<br>", "\n")
    for chunk in INLINE.split(text):
        if not chunk:
            continue
        m = re.fullmatch(r"\[([^\]]+?)\]\(([^)]+?)\)", chunk)
        if m:
            add_hyperlink(par, m.group(1), m.group(2))
            continue
        b, i, code = bold, italic, False
        if chunk.startswith("**") and chunk.endswith("**"):
            chunk, b = chunk[2:-2], True
        elif chunk.startswith("__") and chunk.endswith("__"):
            chunk, b = chunk[2:-2], True
        elif chunk.startswith("*") and chunk.endswith("*"):
            chunk, i = chunk[1:-1], True
        elif chunk.startswith("`") and chunk.endswith("`"):
            chunk, code = chunk[1:-1], True
        # nested bold inside italics etc. — one more shallow pass
        chunk = re.sub(r"\*\*(.+?)\*\*", r"\1", chunk)
        run = par.add_run(chunk)
        run.font.size = Pt(size)
        run.font.name = MONO if code else font
        run.font.bold = b
        run.font.italic = i
        run.font.color.rgb = INK if b else color


# ---------------------------------------------------------------- doc builder
def build():
    doc = Document()

    sec = doc.sections[0]
    sec.top_margin = Inches(0.85)
    sec.bottom_margin = Inches(0.8)
    sec.left_margin = Inches(0.85)
    sec.right_margin = Inches(0.85)
    page_number_footer(sec)

    normal = doc.styles["Normal"]
    normal.font.name = SANS
    normal.font.size = Pt(10)
    normal.font.color.rgb = BODY
    normal.paragraph_format.space_after = Pt(7)
    normal.paragraph_format.line_spacing = 1.18
    style_headings(doc)

    md = open(SRC, encoding="utf-8").read()

    # ---------- cover ----------
    p = doc.add_paragraph()
    r = p.add_run("▶ GAMEFILMNOW")
    r.font.name = DISPLAY
    r.font.size = Pt(13)
    r.font.color.rgb = INK
    p.paragraph_format.space_after = Pt(2)
    border(p, "bottom", size=24, color=YELLOW, space=8)

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(150)
    r = p.add_run("THE MASTER PLAN")
    r.font.name = DISPLAY
    r.font.size = Pt(40)
    r.font.color.rgb = INK
    p.paragraph_format.space_after = Pt(10)

    p = doc.add_paragraph()
    r = p.add_run("What we do, what we're actually selling, and how we scale it.")
    r.font.size = Pt(14)
    r.font.color.rgb = MUTED
    p.paragraph_format.space_after = Pt(180)

    for label, value in (
        ("Prepared for", "The Owner, GameFilmNow"),
        ("Prepared by", "Michael Quinn"),
        ("Version", "1.0 · July 2026"),
    ):
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(label + "  ")
        r.font.size = Pt(8.5)
        r.font.color.rgb = MUTED
        r = p.add_run(value)
        r.font.size = Pt(10.5)
        r.font.bold = True
        r.font.color.rgb = INK

    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

    # ---------- contents ----------
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(12)
    r = p.add_run("CONTENTS")
    r.font.name = DISPLAY
    r.font.size = Pt(19)
    r.font.color.rgb = INK
    border(p, "bottom", size=28, color=YELLOW, space=8)

    note = re.search(r"^> \*\*How to read this\.\*\*([\s\S]*?)\n\n", md, re.M)
    if note:
        p = doc.add_paragraph()
        shade(p, PANEL)
        border(p, "left", size=18, color=YELLOW, space=8)
        p.paragraph_format.left_indent = Inches(0.18)
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(12)
        run = p.add_run("How to read this. ")
        run.font.bold = True
        run.font.size = Pt(10)
        run.font.color.rgb = INK
        write_inline(p, re.sub(r"\n> ?", " ", note.group(1)).strip(), size=10, color=INK)

    add_toc_field(doc)
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

    # ---------- body ----------
    lines = md.split("\n")
    i = 0
    first_h2 = True
    # skip the front matter (already rendered as the cover); resume at first ---
    while i < len(lines) and lines[i].strip() != "---":
        i += 1
    i += 1

    while i < len(lines):
        line = lines[i]
        s = line.strip()

        # fenced code
        if s.startswith("```"):
            i += 1
            buf = []
            while i < len(lines) and not lines[i].strip().startswith("```"):
                buf.append(lines[i])
                i += 1
            i += 1
            p = doc.add_paragraph()
            shade(p, PANEL)
            border(p, "left", size=18, color=YELLOW, space=8)
            p.paragraph_format.left_indent = Inches(0.15)
            p.paragraph_format.space_before = Pt(6)
            p.paragraph_format.space_after = Pt(10)
            p.paragraph_format.line_spacing = 1.12
            r = p.add_run("\n".join(buf))
            r.font.name = MONO
            r.font.size = Pt(7.6)
            r.font.color.rgb = INK
            continue

        # tables
        if s.startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:|-]+\|$", lines[i + 1].strip()):
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            header, data = rows[0], rows[2:]
            cols = len(header)
            t = doc.add_table(rows=1, cols=cols)
            t.style = "Table Grid"
            t.alignment = WD_TABLE_ALIGNMENT.CENTER
            t.autofit = True
            size = 8.5 if cols <= 6 else (7.5 if cols <= 8 else 6.4)
            for c, txt in zip(t.rows[0].cells, header):
                shade(c._tc, BLACK)
                c.paragraphs[0].paragraph_format.space_after = Pt(1)
                r = c.paragraphs[0].add_run(re.sub(r"\*\*|`", "", txt))
                r.font.bold = True
                r.font.size = Pt(size - 0.4)
                r.font.name = SANS
                r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
            for n, row in enumerate(data):
                cells = t.add_row().cells
                for c, txt in zip(cells, row + [""] * (cols - len(row))):
                    if n % 2 == 1:
                        shade(c._tc, "FAFBFC")
                    par = c.paragraphs[0]
                    par.paragraph_format.space_after = Pt(1)
                    par.paragraph_format.line_spacing = 1.08
                    write_inline(par, txt, size=size)
            doc.add_paragraph().paragraph_format.space_after = Pt(2)
            continue

        # headings
        if s.startswith("## "):
            p = doc.add_paragraph(style="Heading 1")
            p.paragraph_format.page_break_before = not first_h2
            p.paragraph_format.space_after = Pt(14)
            first_h2 = False
            p.add_run(s[3:].strip().upper())
            border(p, "bottom", size=28, color=YELLOW, space=8)
            i += 1
            continue

        if s.startswith("### "):
            p = doc.add_paragraph(style="Heading 2")
            p.add_run(s[4:].strip().upper())
            i += 1
            continue

        if s.startswith("#### "):
            p = doc.add_paragraph(style="Heading 3")
            write_inline(p, s[5:].strip(), size=10.5, bold=True, color=INK, font=SANS)
            i += 1
            continue

        # blockquote
        if s.startswith(">"):
            buf = []
            while i < len(lines) and (lines[i].strip().startswith(">") or (buf and lines[i].strip() == "")):
                if lines[i].strip() == "":
                    if i + 1 < len(lines) and lines[i + 1].strip().startswith(">"):
                        buf.append("")
                        i += 1
                        continue
                    break
                buf.append(re.sub(r"^>\s?", "", lines[i].strip()))
                i += 1
            for n, b in enumerate(buf):
                p = doc.add_paragraph()
                shade(p, PANEL)
                border(p, "left", size=18, color=YELLOW, space=8)
                p.paragraph_format.left_indent = Inches(0.18)
                p.paragraph_format.right_indent = Inches(0.1)
                p.paragraph_format.space_before = Pt(6 if n == 0 else 0)
                p.paragraph_format.space_after = Pt(8 if n == len(buf) - 1 else 0)
                write_inline(p, b, size=10, color=INK)
            continue

        # horizontal rule
        if s in ("---", "***", "___"):
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(4)
            p.paragraph_format.space_after = Pt(4)
            border(p, "bottom", size=6, color=LINE, space=2)
            i += 1
            continue

        # list items (incl. task boxes)
        m = re.match(r"^(\s*)([-*]|\d+\.)\s+(.*)$", line)
        if m:
            indent, marker, txt = m.group(1), m.group(2), m.group(3)
            ordered = marker[0].isdigit()
            box = ""
            tm = re.match(r"^\[([ xX])\]\s*(.*)$", txt)
            if tm:
                box = "☐ " if tm.group(1) == " " else "☑ "
                txt = tm.group(2)
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Inches(0.28 + 0.22 * (len(indent) // 2))
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.15
            bullet = marker + " " if ordered else "•  "
            r = p.add_run(box or bullet)
            r.font.size = Pt(10)
            r.font.color.rgb = RGBColor(0xC9, 0xA3, 0x00) if not box else INK
            r.font.bold = True
            r.font.name = SANS
            write_inline(p, txt)
            i += 1
            continue

        # blank
        if not s:
            i += 1
            continue

        # paragraph (join wrapped lines)
        buf = [s]
        i += 1
        while i < len(lines):
            nxt = lines[i].strip()
            if (not nxt or nxt.startswith(("#", ">", "|", "```", "---"))
                    or re.match(r"^(\s*)([-*]|\d+\.)\s+", lines[i])):
                break
            buf.append(nxt)
            i += 1
        p = doc.add_paragraph()
        write_inline(p, " ".join(buf))

    os.makedirs(OUT_DIR, exist_ok=True)
    doc.save(OUT)
    print("DOCX written to deliverables/GameFilmNow-Master-Plan.docx")


if __name__ == "__main__":
    build()
