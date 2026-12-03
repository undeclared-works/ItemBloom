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
print("Native DOCX and XLSX opened and verified with independent libraries.")
