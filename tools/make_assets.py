"""Tạo file Excel mẫu và biểu tượng. Chạy: python tools/make_assets.py"""
import zipfile, os
from xml.sax.saxutils import escape
from PIL import Image, ImageDraw
R = os.path.join(os.path.dirname(__file__), '..')
rows = [["Loại", "Tên", "Ngày", "Đến ngày", "Giờ bắt đầu", "Giờ kết thúc", "Âm lịch", "Lặp lại", "Nhắc trước", "Địa điểm", "Ghi chú"],
  ["Lịch", "Họp giao ban", "04/01/2027", "", "08:30", "09:30", "", "Hằng tuần", "15 phút", "Phòng họp 2", ""],
  ["Lịch", "Công tác Đà Nẵng", "12/01/2027", "14/01/2027", "", "", "", "", "1 ngày", "Đà Nẵng", ""],
  ["Việc", "Nộp báo cáo tháng", "28/01/2027", "", "16:00", "", "", "Hằng tháng", "2 giờ", "", ""],
  ["Sinh nhật", "Sinh nhật Minh", "15/08/1990", "", "", "", "", "", "1 ngày, 3 ngày", "", "Thích sách"],
  ["Sinh nhật", "Sinh nhật bà ngoại", "12/03/1950", "", "", "", "x", "", "3 ngày", "", "Ngày âm"],
  ["Giỗ", "Giỗ ông nội", "10/03", "", "", "", "x", "", "3 ngày", "", "Ngày âm"]]
guide = [["Cột", "Cách điền"], ["Loại", "Lịch, Việc, Sinh nhật, Giỗ hoặc Ghi chú. Bỏ trống là Lịch."], ["Tên, Ngày", "Bắt buộc. Ngày ghi 25/12/2026, hoặc 25/12 nếu không nhớ năm."],
  ["Âm lịch", "Ghi x nếu ngày ở cột Ngày là ngày âm."], ["Lặp lại", "Hằng ngày, Hằng tuần, Hằng tháng, Hằng năm. Sinh nhật và giỗ tự lặp hằng năm."], ["Nhắc trước", "30 phút, 2 giờ, 1 ngày. Nhiều mốc cách nhau bằng dấu phẩy."], ["Lưu ý", "Xóa các dòng ví dụ trước khi nhập. App chỉ đọc trang tính đầu tiên."]]
def sheet(rs, widths):
    cols = ''.join(f'<col min="{i+1}" max="{i+1}" width="{w}" customWidth="1" style="1"/>' for i, w in enumerate(widths))
    body = ''.join(f'<row r="{r+1}">' + ''.join(f'<c r="{chr(65+c)}{r+1}" t="inlineStr" s="{2 if r == 0 else 1}"><is><t>{escape(v)}</t></is></c>' for c, v in enumerate(row)) + '</row>' for r, row in enumerate(rs))
    return f'<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>{cols}</cols><sheetData>{body}</sheetData></worksheet>'
X = '<?xml version="1.0" encoding="UTF-8"?>'; O = 'http://schemas.openxmlformats.org/'
with zipfile.ZipFile(os.path.join(R, 'mau-nhap-lich.xlsx'), 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml', f'{X}<Types xmlns="{O}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>')
    z.writestr('_rels/.rels', f'{X}<Relationships xmlns="{O}package/2006/relationships"><Relationship Id="rId1" Type="{O}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
    z.writestr('xl/workbook.xml', f'{X}<workbook xmlns="{O}spreadsheetml/2006/main" xmlns:r="{O}officeDocument/2006/relationships"><sheets><sheet name="Nhập lịch" sheetId="1" r:id="rId1"/><sheet name="Hướng dẫn" sheetId="2" r:id="rId2"/></sheets></workbook>')
    z.writestr('xl/_rels/workbook.xml.rels', f'{X}<Relationships xmlns="{O}package/2006/relationships"><Relationship Id="rId1" Type="{O}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="{O}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="{O}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')
    # numFmtId 49 = Văn bản: Excel không tự đảo ngày/tháng khi người dùng gõ 05/03
    z.writestr('xl/styles.xml', f'{X}<styleSheet xmlns="{O}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0E5A50"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf numFmtId="49" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="2" applyNumberFormat="1" applyFont="1" applyFill="1"/></cellXfs></styleSheet>')
    z.writestr('xl/worksheets/sheet1.xml', sheet(rows, [11, 28, 13, 13, 13, 13, 9, 13, 16, 18, 24]))
    z.writestr('xl/worksheets/sheet2.xml', sheet(guide, [16, 80]))
def icon(n, full):
    s = n * 4; im = Image.new('RGBA', (s, s), (0, 0, 0, 0)); d = ImageDraw.Draw(im); u = s / 100
    d.rectangle([0, 0, s, s], fill='#0E5A50') if full else d.rounded_rectangle([0, 0, s, s], 22*u, fill='#0E5A50')
    d.rounded_rectangle([24*u, 22*u, 76*u, 80*u], 7*u, fill='#F7FAF8')
    d.rounded_rectangle([24*u, 22*u, 76*u, 38*u], 7*u, fill='#D43A2F'); d.rectangle([24*u, 31*u, 76*u, 38*u], fill='#D43A2F')
    for x in (37, 63): d.rounded_rectangle([(x-2)*u, 16*u, (x+2)*u, 29*u], 2*u, fill='#F2C14E')
    d.ellipse([36*u, 44*u, 64*u, 72*u], fill='#0E5A50'); d.ellipse([44*u, 41*u, 68*u, 65*u], fill='#F7FAF8')
    return im.resize((n, n), Image.LANCZOS)
for n, name, full in [(192, 'icon-192', False), (512, 'icon-512', False), (512, 'icon-maskable', True), (180, 'apple-touch-icon', True), (32, 'favicon', False)]: icon(n, full).save(os.path.join(R, 'icons', name + '.png'))
