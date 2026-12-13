"""Build 51: a TEST CDSL Consolidated Account Statement, laid out like the real
one (same text positions, same tables), with made-up holdings and a made-up
investor, locked with the password ABCDE1234F. Every figure is TEST data.
Run: python3 tests/fixtures/cas/make_test_cas.py  (needs reportlab, pypdf)."""
import io, os
from reportlab.pdfgen import canvas
from pypdf import PdfReader, PdfWriter

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 595, 720
buf = io.BytesIO()
c = canvas.Canvas(buf, pagesize=(W, H))
def t(x, y, s, size=7):
    c.setFont('Helvetica', size); c.drawString(x, y, s)
def head():
    t(25, 705, 'Central Depository Services (India) Limited')
    t(25, 690, 'CONSOLIDATED ACCOUNT STATEMENT (CAS) FOR SECURITIES HELD IN DEMAT')
    t(25, 674, 'TEST INVESTOR')

# Page 1: summary
head()
t(25, 650, 'FORM AND INVESTMENTS IN MUTUAL FUNDS FOR THE PERIOD FROM 01-11-2026 TO 30-11-2026')
t(25, 600, 'Total Portfolio Value 2,25,755.30')
c.showPage()

# Page 2: a CDSL account, one-line layout
head()
t(25, 640, 'DP Name : DP Name: TEST BROKING LIMITED TEST BROKING LIMITED BO ID : BO ID: 1200000000000001')
t(197, 625, 'STATEMENT OF TRANSACTIONS FOR THE PERIOD FROM 01-11-2026 TO 30-11-2026')
t(197, 615, 'No Transaction during the period')
t(201, 605, 'HOLDING STATEMENT AS ON 30-11-2026')
t(51, 590, 'ISIN'); t(152, 590, 'Security'); t(533, 590, 'Value (`)')
t(102, 569, 'APOLLO MICRO SYSTEMS'); t(102, 560, 'LIMITED#NEW EQUITY SHARES')
for x, s in [(22, 'INE713T01028'), (265, '10.000'), (327, '--'), (367, '--'), (417, '--'), (445, '10.000'), (485, '440.2500'), (543, '4,402.50')]: t(x, 555, s)
t(102, 551, 'WITH FACE VALUE RE.1/- AFTER'); t(102, 542, 'SUB-DIVISION')
t(23, 526, 'Portfolio Value ` 4,402.50 as on 30-11-2026')
c.showPage()

# Page 3: an NSDL account, two-line layout, with transactions that are not holdings
head()
t(25, 640, 'DP Name : DP Name: TEST BANK LIMITED TEST BANK LIMITED DPID : DPID: IN30000000000001')
t(197, 625, 'STATEMENT OF TRANSACTIONS FOR THE PERIOD FROM 01-11-2026 TO 30-11-2026')
for x, s in [(22, 'INE0BJO01010'), (102, 'JIO PLATFORMS'), (300, '26-11-2026'), (360, '50'), (420, '--'), (460, '50'), (500, '0')]: t(x, 600, s)
t(201, 580, 'HOLDING STATEMENT AS ON 30-11-2026')
t(51, 560, 'ISIN'); t(127, 560, 'Security'); t(433, 560, 'Free bal'); t(532, 560, 'Value(`)')
def nsdl(y, isin, names, cur, price, value):
    t(102, y + 13, names[0])
    t(102, y + 4, names[1]); t(204, y + 4, cur)
    for x in (276, 326, 373, 423): t(x, y + 4, '--')
    t(22, y, isin); t(438, y, cur if cur != '--' else '--'); t(497, y, price); t(526, y, value)
    t(102, y - 5, names[2])
nsdl(500, 'INE351F01018', ['JAIPRAKASH', 'POWER VENTURES', 'LIMITED-EQUITY'], '1000', '13.09', '13,090.00')
nsdl(460, 'INE0BJO01010', ['JIO PLATFORMS', 'LIMITED # EQUITY', 'SHARES'], '--', '1407', '0.00')
nsdl(420, 'INE160A01022', ['PUNJAB NATIONAL', 'BANK # NEW EQ SH', 'WITH FV RS.2/-'], '500', '149.5', '74,750.00')
t(23, 395, 'Portfolio Value ` 87,840.00 as on 30-11-2026')
c.showPage()

# Page 4: fund transactions
head()
t(188, 640, 'MUTUAL FUND UNITS HELD WITH MF/RTA')
t(188, 630, 'STATEMENT OF TRANSACTIONS FOR THE PERIOD FROM 01-11-2026 TO 30-11-2026')
def mftx(y, amc, scheme, isin, amount, nav, units, stamp):
    t(25, y + 70, amc); t(27, y + 56, scheme); t(26, y + 42, 'ISIN :'); t(49, y + 42, isin); t(316, y + 42, 'UCC : TEST')
    t(39, y + 30, 'Date'); t(82, y + 30, 'Transaction Description'); t(200, y + 30, 'Amount (`)')
    t(77, y + 20, 'Opening Balance'); t(400, y + 20, '0.000')
    t(77, y + 14, 'SIP Purchase-BSE -'); t(77, y + 5, 'Instalment No - 5/480 Online')
    for x, s in [(27, '03-11-2026'), (215, amount), (280, nav), (340, nav), (410, units), (466, stamp), (523, '0'), (568, '0')]: t(x, y, s)
    t(77, y - 4, 'TEST0001'); t(77, y - 16, 'Closing Balance'); t(400, y - 16, units)
mftx(520, 'PPFAS Mutual Fund', '001RG - Parag Parikh Flexi Cap Fund - Regular Plan Growth', 'INF879O01019', '4999.75', '82.5606', '60.558', '0.25')
mftx(400, 'HDFC Mutual Fund', '02 - HDFC Flexi Cap Fund - Regular Plan - Growth', 'INF179K01608', '4999.75', '2029.745', '2.463', '0.25')
c.showPage()

# Page 5: fund holdings
head()
t(188, 613, 'MUTUAL FUND UNITS HELD AS ON 30-11-2026')
t(32, 576, 'Scheme Name'); t(131, 576, 'ISIN'); t(186, 576, 'Folio No.'); t(299, 576, 'NAV (`)')
def mf(y, names, isin, folio, units, nav, inv, val, pl, plp):
    t(22, y + 9, names[0])
    for x, s in [(22, names[1]), (112, isin), (183, folio), (250, units), (305, nav), (361, inv), (431, val), (503, pl), (561, plp)]: t(x, y, s)
    t(22, y - 9, names[2])
mf(538, ['001RG - Parag Parikh', 'Flexi Cap Fund -', 'Regular Plan Growth'], 'INF879O01019', '10000001', '1000.000', '88.9662', '80,000.00', '88,966.20', '8,966.20', '11.21')
mf(506, ['02 - HDFC Flexi Cap', 'Fund - Regular Plan -', 'Growth'], 'INF179K01608', '20000002/01', '20.000', '2227.33', '40,000.00', '44,546.60', '4,546.60', '11.37')
t(22, 480, 'Grand Total'); t(361, 480, '1,20,000.00'); t(431, 480, '1,33,512.80')
t(22, 460, 'Load Structures')
c.showPage()
c.save()

w = PdfWriter()
for pg in PdfReader(io.BytesIO(buf.getvalue())).pages: w.add_page(pg)
w.encrypt(user_password='ABCDE1234F', owner_password='TEST-OWNER', algorithm='AES-128')
with open(os.path.join(HERE, 'test-cas-locked.pdf'), 'wb') as f: w.write(f)
print('wrote test-cas-locked.pdf')
