"""Render the shared user guide. Optional dev tool: pip install reportlab.
Run from repo root: python scripts/render-guide-pdf.py [font-directory].
The font directory must contain DejaVuSans.ttf and DejaVuSans-Bold.ttf
(or Inter_400Regular.ttf and Inter_700Bold.ttf).
"""
from pathlib import Path
import json
import sys
from xml.sax.saxutils import escape
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ROOT = Path(__file__).resolve().parents[1]
data=json.loads((ROOT/"src/lib/guide-content.json").read_text())
fontdir=Path(sys.argv[1]) if len(sys.argv)>1 else Path("/usr/share/fonts/truetype/dejavu")
if (fontdir/"Inter_400Regular.ttf").exists():
    regular,bold=fontdir/"Inter_400Regular.ttf",fontdir/"Inter_700Bold.ttf"
else:
    regular,bold=fontdir/"DejaVuSans.ttf",fontdir/"DejaVuSans-Bold.ttf"
pdfmetrics.registerFont(TTFont("GuideSans",str(regular)))
pdfmetrics.registerFont(TTFont("GuideBold",str(bold)))
pdfmetrics.registerFontFamily("GuideSans",normal="GuideSans",bold="GuideBold",italic="GuideSans",boldItalic="GuideBold")
W,H=A4
appendix_start=next((i for i,ch in enumerate(data["chapters"]) if ch["id"]==data.get("appendixStart")),len(data["chapters"]))
has_appendix=appendix_start<len(data["chapters"])
page_count=len(data["chapters"])+1+int(has_appendix)
M=40; RW=W-2*M
NAVY="#153549"; TEAL="#087C88"; INK="#203747"; MUTED="#4A606D"; LINE="#D8E3E8"; SOFT="#F0F6F7"; WHITE="#FFFFFF"; AMBER="#B66C09"
out=ROOT/"public/panduan-pantau-ac.pdf"
c=canvas.Canvas(str(out),pagesize=A4,pageCompression=1,invariant=1)
c.setTitle("Pedoman Penggunaan Pantau AC | PT Mektek Tanjung Lestari")
c.setAuthor("PT Mektek Tanjung Lestari")
c.setSubject("Panduan menu, grafik, indikator, input, filter, alur kerja dan rumus perhitungan")
c.setCreator("Pantau AC guide renderer")

def txt(t,x,y,size=10,color=INK,font="GuideSans"):
    c.setFillColor(HexColor(color)); c.setFont(font,size);c.drawString(x,y,t)
def right(t,x,y,size=10,color=MUTED,font="GuideSans"):
    c.setFillColor(HexColor(color));c.setFont(font,size);c.drawRightString(x,y,t)
def box(x,y,w,h,fill=SOFT,stroke=None,r=0):
    c.setFillColor(HexColor(fill))
    if stroke:c.setStrokeColor(HexColor(stroke))
    c.roundRect(x,y,w,h,r,stroke=bool(stroke),fill=1) if r else c.rect(x,y,w,h,stroke=bool(stroke),fill=1)
def para(text,width,size=10.5,leading=14,color=INK,bold=False):
    style=ParagraphStyle("base",fontName="GuideBold" if bold else "GuideSans",fontSize=size,leading=leading,textColor=HexColor(color),spaceBefore=0,spaceAfter=0,allowWidows=0,allowOrphans=0,splitLongWords=True)
    p=Paragraph(escape(text),style);p.wrap(width,9999);return p
def drawp(p,x,top):
    p.drawOn(c,x,top-p.height);return top-p.height
def rule(x1,x2,y):
    c.setStrokeColor(HexColor(LINE));c.setLineWidth(.7);c.line(x1,y,x2,y)
def footer(page):
    rule(M,W-M,38)
    txt("PANTAU AC  /  PEDOMAN PENGGUNAAN",M,23,8,MUTED,"GuideBold")
    right(f"{page:02d} / {page_count:02d}",W-M,23,8,MUTED,"GuideBold")
def cover():
    box(0,H-190,W,190,NAVY)
    txt("PT MEKTEK TANJUNG LESTARI",M,H-40,10,"#B6DEE1","GuideBold")
    txt("PANTAU AC",M,H-89,39,WHITE,"GuideBold")
    txt("Pedoman penggunaan",M,H-127,22,WHITE,"GuideBold")
    txt("Menu • grafik • indikator • input • alur kerja",M,H-153,11,"#D2E8EA")
    txt(f"Revisi {data['version']}  |  Acuan aplikasi {data['sourceCommit']}",M,H-174,9,"#B6DEE1")
    y=H-218
    txt("Daftar isi",M,y,16,NAVY,"GuideBold"); y-=22
    # One clear list, two columns; PDF bookmarks and links are available.
    main=data["chapters"][:appendix_start];n=len(main);cut=(n+1)//2; cw=(RW-18)/2; gap=5
    for col,subset in enumerate((main[:cut],main[cut:])):
        ty=y; x=M+col*(cw+18)
        for offset,ch in enumerate(subset):
            idx=offset+(cut if col else 0)+1
            title=para(ch["title"],cw-50,9.5,12,INK,True)
            height=max(25,title.height+9)
            rule(x,x+cw,ty-height)
            txt(f"{idx:02d}",x,ty-13,9,TEAL,"GuideBold")
            drawp(title,x+25,ty-3)
            right(f"{idx+1:02d}",x+cw,ty-13,9,MUTED,"GuideBold")
            c.linkRect("",ch["id"],(x,ty-height,x+cw,ty),relative=0,thickness=0)
            ty-=height+gap
    bottom=155
    box(M,bottom,RW,75,SOFT,LINE,8)
    txt("CARA MEMAKAI PEDOMAN",M+12,bottom+54,10,TEAL,"GuideBold")
    drawp(para("Pilih topik sesuai menu, baca arti angka, lalu ikuti lokasi input. Klik judul di daftar isi untuk menuju halaman. Angka contoh adalah ilustrasi, bukan data produksi.",RW-24,10.5,14),M+12,bottom+43)
    if has_appendix:
        box(M,116,RW,29,"#E9F4F3",LINE,6)
        txt("LAMPIRAN  |  SUMBER DATA, RUMUS & CONTOH GRAFIK",M+12,126,9.4,TEAL,"GuideBold")
        right(f"Hal. {appendix_start+2:02d}",W-M-12,126,9.4,TEAL,"GuideBold")
        c.linkRect("","lampiran-rumus",(M,116,W-M,145),relative=0,thickness=0)
    txt("Website: mektek.site  •  Panduan juga tersedia di menu Panduan.",M,94,10,NAVY,"GuideBold")
    txt("Disusun berdasarkan kode aplikasi development yang sudah diuji.",M,77,9,MUTED)
    footer(1);c.showPage()
def appendix_index():
    number=appendix_start+2
    c.bookmarkPage("lampiran-rumus")
    c.addOutlineEntry("Lampiran | Sumber data, rumus dan grafik","lampiran-rumus",level=0,closed=False)
    box(0,H-135,W,135,NAVY)
    txt("PANTAU AC  /  LAMPIRAN TEKNIS",M,H-35,10,"#B6DEE1","GuideBold")
    txt("Dari input ke angka",M,H-72,24,WHITE,"GuideBold")
    txt("Sumber data, rumus dan interpretasi per grafik",M,H-100,12,"#D2E8EA")
    y=H-160
    intro=para("Lampiran menjelaskan data yang digunakan, cara sistem menghitung indikator, serta alasan angka pada dua grafik bisa berbeda. Contoh menggunakan angka ilustrasi; tidak menggantikan data aktual site.",RW,10.8,15,MUTED)
    y=drawp(intro,M,y)-18
    for offset,ch in enumerate(data["chapters"][appendix_start:]):
        idx=appendix_start+offset+1
        title=para(ch["title"],RW-82,11,15,INK,True)
        height=max(35,title.height+16)
        box(M,y-height,RW,height,SOFT if offset%2==0 else WHITE,LINE,5)
        txt(f"{offset+1:02d}",M+10,y-22,10,TEAL,"GuideBold")
        drawp(title,M+40,y-8)
        right(f"{idx+2:02d}",W-M-12,y-22,10,MUTED,"GuideBold")
        c.linkRect("",ch["id"],(M,y-height,W-M,y),relative=0,thickness=0)
        y-=height+5
    y-=13
    box(M,y-64,RW,64,"#E9F4F3",None,6)
    txt("TIGA HAL SEBELUM MEMAKAI ANGKA",M+12,y-17,9,TEAL,"GuideBold")
    drawp(para("Pastikan cakupan site/Section dan periode tepat. Baca satuannya. Buka rincian grafik untuk mencocokkan dengan catatan sumber.",RW-24,10.5,14),M+12,y-25)
    footer(number);c.showPage()

def sample_chart(ch,y):
    # Graphic illustrations use explicit sample values, never production data.
    kind=ch["id"]
    if kind not in ("grafik-hari-ini","tren","kebutuhan","unit","daftar"):return y
    height=91
    if y-height<58:return y
    box(M,y-height,RW,height,"#FFFFFF",LINE,6)
    txt("ILUSTRASI BACA DATA",M+10,y-15,8,TEAL,"GuideBold")
    if kind=="grafik-hari-ini":
        vals=[("PS 500",30),("Breakdown Unschedule",25),("GOH",12)]
        for i,(label,val) in enumerate(vals):
            yy=y-34-i*17;txt(label,M+12,yy+1,8,MUTED);box(M+139,yy-1,250*val/30,9,TEAL if i==0 else "#397291" if i==1 else "#88A8B5",r=2);txt(f"{val} catatan",M+145+250*val/30,yy,8,INK,"GuideBold")
    elif kind=="kebutuhan":
        vals=[("Periode",10,"#397291"),("Lewat",3,"#B66C09")]
        for i,(label,val,fill) in enumerate(vals):
            yy=y-36-i*20;txt(label,M+12,yy+1,9,MUTED);box(M+106,yy-2,280*val/10,11,fill,r=2);txt(f"{val} part",M+113+280*val/10,yy,9,INK,"GuideBold")
        txt("TOTAL 13 PART",M+12,y-77,9,TEAL,"GuideBold")
    elif kind=="tren":
        x0=M+24; base=y-63; scale=1.25
        vals=[10,20,30]; labels=["Jan","Feb","Mar"]
        for i,v in enumerate(vals):
            x=x0+i*65;box(x,base,26,v*scale,"#397291",r=2);txt(str(v),x+6,base+v*scale+3,8,INK,"GuideBold");txt(labels[i],x+5,base-12,8,MUTED)
        c.setStrokeColor(HexColor(AMBER));c.setLineWidth(1.5);c.line(x0+130-12,base+20*scale,x0+130+48,base+20*scale)
        txt("Batang = catatan ganti",M+245,y-42,9,MUTED);txt("Garis Mar = 20 catatan/bulan",M+245,y-58,9,AMBER,"GuideBold")
    elif kind=="unit":
        x0=M+25;base=y-64
        vals=[10000,10140,10280];labels=["1 Des","8 Des","15 Des"]
        points=[(x0+i*76,base+(v-10000)*.13) for i,v in enumerate(vals)]
        c.setStrokeColor(HexColor(TEAL));c.setLineWidth(2)
        for a,b in zip(points,points[1:]):c.line(*a,*b)
        for (x,yy),v,label in zip(points,vals,labels):
            c.setFillColor(HexColor(TEAL));c.circle(x,yy,3,fill=1,stroke=0);txt(f"{v:,}".replace(",","."),x-12,yy+6,8,INK);txt(label,x-10,base-13,8,MUTED)
        txt("HM aktual dari catatan",M+258,y-40,9,MUTED);txt("140 HM / 7 hari = 20 HM/hari",M+258,y-56,9,TEAL,"GuideBold")
    else:
        txt("Umur aktual 506 HM dari target 1.000 HM",M+12,y-36,10,INK,"GuideBold")
        box(M+12,y-56,RW-24,11,"#E1EBEF",r=3)
        box(M+12,y-56,(RW-24)*.506,11,TEAL,r=3)
        txt("50,6% umur terpakai",M+12,y-72,9,TEAL,"GuideBold")
        right("494 HM tersisa",W-M-12,y-72,9,MUTED)
    return y-height-7

def layout(ch,idx,size):
    leading=size*1.33
    intro=para(ch["intro"],RW,size+0.4,leading+0.6,MUTED)
    title=para(ch["title"],RW-1,21,25,NAVY,True)
    y=H-61-title.height-10-intro.height-12
    groups=[]
    for g in ch["groups"]:
        rows=[]
        y-=17
        for r in g["rows"]:
            label=para(r["label"],149,size-0.2,leading,INK,True)
            text=para(r["text"],RW-175,size,leading,INK)
            height=max(label.height,text.height)+11
            rows.append((label,text,height)); y-=height
        groups.append((g,rows)); y-=10
    example=para(ch["example"],RW-24,size,leading,INK)
    y-=example.height+29
    return title,intro,groups,example,y

def page(ch,idx):
    size=10.5
    title,intro,groups,example,y=layout(ch,idx,size)
    while y<60 and size>8.75:
        size-=.25
        title,intro,groups,example,y=layout(ch,idx,size)
    if y<54:raise ValueError(f"Content overflow: {ch['id']} {y}")
    c.bookmarkPage(ch["id"]);c.addOutlineEntry(f"{idx:02d} {ch['title']}",ch["id"],level=0,closed=False)
    box(0,H-8,W,8,TEAL)
    txt(f"PANTAU AC  /  TOPIK {idx:02d}",M,H-34,9,TEAL,"GuideBold")
    right(data["version"],W-M,H-34,9,MUTED)
    y=drawp(title,M,H-57)-10
    y=drawp(intro,M,y)-12
    for g,rows in groups:
        txt(g["title"].upper(),M,y-10,8.8,TEAL,"GuideBold");y-=17
        for i,(label,body,height) in enumerate(rows):
            if i%2==0:box(M,y-height,RW,height,SOFT)
            drawp(label,M+8,y-5)
            drawp(body,M+165,y-5)
            rule(M,W-M,y-height);y-=height
        y-=10
    height=example.height+29
    box(M,y-height,RW,height,"#E9F4F3",None,6)
    txt("CONTOH ILUSTRASI",M+12,y-13,8,TEAL,"GuideBold")
    drawp(example,M+12,y-18);y-=height+10
    y=sample_chart(ch,y)
    if y<45:raise ValueError(f"Graphic overflow: {ch['id']} {y}")
    page_number=idx+1+int(has_appendix and idx>appendix_start)
    footer(page_number);c.showPage()
    print(f"{page_number:02d} {ch['id']}: font {size:.2f}, bottom {y:.1f}")
cover()
for idx,ch in enumerate(data["chapters"],1):
    if has_appendix and idx==appendix_start+1:appendix_index()
    page(ch,idx)
c.save()
print(out, out.stat().st_size)
