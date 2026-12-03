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
print("Native DOCX and XLSX opened and verified with independent libraries.")
