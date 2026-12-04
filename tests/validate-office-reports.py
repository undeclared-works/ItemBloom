from pathlib import Path
from docx import Document
from openpyxl import load_workbook
p = Path("report-test-output")
doc = Document(p / "report.docx")
text = "\n".join([x.text for x in doc.paragraphs] + [c.text for t in doc.tables for r in t.rows for c in r.cells])
assert "Teacher-verified guided practice" in text
assert "Not Available" not in text and "KR-20" not in text
wb = load_workbook(p / "report.xlsx")
assert "Intervention plan" in wb.sheetnames and "Reliability" not in wb.sheetnames
values = "\n".join(str(c.value or "") for sheet in wb for row in sheet for c in row)
assert "Teacher-verified guided practice" in values
assert "Not Available" not in values
assert 'C Recommender' in text and 'Head Teacher III' in text
assert len(doc.inline_shapes) >= 1
assert 'C Recommender' in values and 'Head Teacher III' in values
assert all(len(sheet._images) == 1 for sheet in wb)
from pypdf import PdfReader
pdf = '\n'.join(page.extract_text() or '' for page in PdfReader(p / 'report.pdf').pages)
assert 'C Recommender' in pdf and 'Department of Education' in pdf
assert 'Notes and interpretation' not in pdf and 'about:blank' not in pdf
from docx.oxml.ns import qn
sig_tables = [t for t in doc.tables if any('C Recommender' in c.text for row in t.rows for c in row.cells)]
assert sig_tables and all(len(t.rows) == 1 and t.rows[0]._tr.trPr.find(qn('w:cantSplit')) is not None for t in sig_tables)
assert all(sheet.page_setup.fitToWidth == 1 for sheet in wb)
for sheet in wb:
    signature_rows = [row for row in sheet if any('C Recommender' in str(c.value or '') for c in row)]
    if sheet.title == 'Class Summary':
        assert not signature_rows
        continue
    assert signature_rows and all(any('Recommending approval:' in str(c.value or '') and 'C Recommender' in str(c.value or '') and 'Head Teacher III' in str(c.value or '') for c in row) for row in signature_rows)
for name in ['A Teacher','B Checker','C Recommender','D Approver']:
    for filename in ['report.pdf','pagination.pdf']:
        pages = [p.extract_text() or '' for p in PdfReader(p / filename).pages]
        matched = [page for page in pages if name in page]
        assert matched and all('C Recommender' in page and 'Head Teacher III' in page and 'Recommending approval:' in page and 'A Teacher' in page and 'D Approver' in page for page in matched), (filename,name)
print("Native DOCX, XLSX, PDF and signatory pagination verified with independent libraries.")

# Printed page counters use actual final PDF page counts; verify off/on repeated table headers.
import re
for filename in ['report.pdf','pagination.pdf','reliability.pdf','headings-off.pdf','headings-on.pdf']:
    pages = PdfReader(p / filename).pages
    for i, page in enumerate(pages, 1):
        extracted = ' '.join((page.extract_text() or '').split())
        assert f'Page {i} of {len(pages)}' in extracted, (filename, i, extracted[-200:])
for filename, repeat in [('headings-off.pdf', False), ('headings-on.pdf', True)]:
    pages = [page.extract_text() or '' for page in PdfReader(p / filename).pages]
    populated = [page for page in pages if 'ROW-' in page]
    assert len(populated) > 1
    assert all(('Unique heading marker' in page) == (repeat or i == 0) for i, page in enumerate(populated)), filename
for filename, repeat in [('reliability.docx', False), ('repeat-on.docx', True)]:
    rd = Document(p / filename)
    assert ('∑pᵢqᵢ' in '\n'.join(c.text for table in rd.tables for row in table.rows for c in row.cells))
    assert any(c.text == '0.6316' for table in rd.tables for row in table.rows for c in row.cells)
    assert bool(rd.element.xpath('.//w:tblHeader')) == repeat
    footer = rd.sections[0].footer
    assert [x.get(qn('w:instr')) for x in footer._element.xpath('.//w:fldSimple')] == ['PAGE','NUMPAGES']
    assert footer.paragraphs[0].alignment == 2
rw = load_workbook(p / 'reliability.xlsx')['Reliability']
assert rw.oddFooter.right.text == 'Page &P of &N'
assert rw.print_title_rows is None
for label, val, fmt in [('∑pᵢqᵢ', .6875, '0.000000'), ('Binary-score population variance (σ²)', 1.1875, '0.000000'), ('KR-20', 12/19, '0.0000')]:
    cells = [row[1] for row in rw.iter_rows() if row[0].value == label]
    assert len(cells) == 1 and cells[0].data_type == 'n' and abs(cells[0].value-val)<1e-12 and cells[0].number_format == fmt, label
assert all(sheet.oddFooter.right.text == 'Page &P of &N' for sheet in wb)
assert any(c.data_type == 'n' and c.number_format == '0.00%' for row in wb['Class performance'] for c in row)
print('Page numbering, heading repetition, editable numeric cells and KR-20 breakdown verified.')
