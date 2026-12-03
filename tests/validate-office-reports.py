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
    assert signature_rows and all(any('Recommending approval:' in str(c.value or '') and 'C Recommender' in str(c.value or '') and 'Head Teacher III' in str(c.value or '') for c in row) for row in signature_rows)
for name in ['A Teacher','B Checker','C Recommender','D Approver']:
    for filename in ['report.pdf','pagination.pdf']:
        pages = [p.extract_text() or '' for p in PdfReader(p / filename).pages]
        matched = [page for page in pages if name in page]
        assert matched and all('C Recommender' in page and 'Head Teacher III' in page and 'Recommending approval:' in page and 'A Teacher' in page and 'D Approver' in page for page in matched), (filename,name)
print("Native DOCX, XLSX, PDF and signatory pagination verified with independent libraries.")
