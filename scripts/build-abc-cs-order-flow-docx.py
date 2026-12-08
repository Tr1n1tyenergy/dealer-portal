#!/usr/bin/env python3
"""Build ABC Customer Service (full) order-process Word presentation."""

from __future__ import annotations

import sys
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
DEALER = ROOT / "docs/presentations/order-process-flow/abc-dealer-screenshots"
CS = ROOT / "docs/presentations/order-process-flow/abc-cs-screenshots"
OUT_DIR = ROOT / "docs/presentations/order-process-flow"
DOCX_PATH = OUT_DIR / "Trinity-ABC-Customer-Service-Order-Process.docx"

# file resolves from CS first, then dealer folder
STEPS = [
    ("01-invite-set-password.png", "Step 1 — Invite email · set password",
     "Dealers receive an invitation email from Trinity and open the activation link to set their Dealer Portal password. Result: those credentials are used for every later dealer sign-in."),
    ("02-access.png", "Step 2 — Access page",
     "Access gateway offers Trinity Staff, Dealer Portal, and Depot & Operations. Customer service teams use all three portals across the lifecycle. Result: choose the portal that matches the work at hand."),
    ("03-dealer-login.png", "Step 3 — Dealer login",
     "ABC Supplies Limited signs in on the Dealer Portal with the activated email and password. Result: the ABC dealer session opens."),
    ("04-dealer-home.png", "Step 4 — ABC dealer homepage",
     "Dealer homepage shows outstanding PFIs, recent orders, and Place an Order for ABC Station. Result: the dealer starts a new fuel order."),
    ("05-place-order.png", "Step 5 — Place order",
     "Create Fuel Order for ABC Station with PMS/AGO litres and a driver/truck record. Result: the draft is ready to review."),
    ("06-review-order.png", "Step 6 — Review order",
     "Review shows station, volumes, driver and estimated amount (incl. VAT) before submit. Result: Submit Order creates the live order and Odoo quotation."),
    ("07-awaiting-payment.png", "Step 7 — Awaiting payment",
     "After submit the ABC order shows Awaiting Payment with PFI ready. Result: the dealer opens the PFI to pay."),
    ("08-pfi-document.png", "Step 8 — View PFI",
     "Pro Forma Invoice for ABC Supplies Limited with Equity Bank details only. Result: the dealer pays against this PFI."),
    ("09-pay-pfi-popup.png", "Step 9 — Pay for this PFI",
     "Dealer enters bank reference, selects Equity, and submits payment confirmation. Result: appointed staff are notified for review."),
    ("10-awaiting-payment-confirmation.png", "Step 10 — Awaiting confirmation",
     "Dealer tracker moves to payment verification while Trinity finance reviews the submission. Result: booking waits on staff Confirm & Receipt."),
    ("11-staff-login.png", "Step 11 — Staff login",
     "Customer service / finance signs in on Trinity Staff (Retail Intelligence). Result: internal tools for payments and orders are available."),
    ("12-staff-home.png", "Step 12 — Staff home",
     "Staff retail home highlights items needing attention, including dealer payment confirmations. Result: staff open the waiting ABC payment."),
    ("13-staff-payment-confirm.png", "Step 13 — Confirm Payment & Receipt",
     "Payment Review shows ABC Supplies Limited, bank reference, amount and Odoo receipt mapping. Staff confirm and receipt into accounts. Result: the order books and operational documents are released."),
    ("11-dealer-booked.png", "Step 14 — Dealer order after booking",
     "Back on the dealer order page, tracking shows documents at depot / loading in progress with payment confirmed. Result: ABC can open fiscal and commercial documents."),
    ("12-etims-invoice.png", "Step 15 — KRA / eTIMS invoice",
     "eTIMS tax invoice for ABC SUPPLIES LIMITED opened from the booked order documents (SCU/QR present). Result: fiscal invoice is available to the dealer."),
    ("13-sales-order.png", "Step 16 — Sales order document",
     "Sales order PDF generated after booking for the ABC load. Result: commercial sales document sits with the PFI and eTIMS invoice."),
    ("18-depot-login.png", "Step 17 — Depot login",
     "Depot managers sign in on Depot & Operations (separate from staff and dealer portals). Result: Lake Oil Nairobi operations open."),
    ("19-depot-order-docs.png", "Step 18 — Depot order · documents ready",
     "Depot order detail for ABC shows Gate Pass, Loading Order and Sales Order attached and ready to load. Result: the depot can load against the booked sale."),
    ("14-loading-order.png", "Step 19 — Loading order document",
     "Loading Order for ABC with driver, truck and PMS/AGO volumes. Result: depot staff load the truck against this document."),
    ("15-gate-pass.png", "Step 20 — Gate pass document",
     "Gate Pass authorizing the loaded truck to leave the depot. Result: gate control can release the truck."),
    ("20-depot-release.png", "Step 21 — Depot · Release truck",
     "Depot manager confirms loading is complete and releases the truck. Result: the order advances to On the Way for the dealer."),
    ("16-on-the-way.png", "Step 22 — Dealer · On the way",
     "ABC dealer tracker shows the delivery on the way to ABC Station. Result: the station prepares Stock Receipt."),
    ("17-stock-receipt.png", "Step 23 — Stock receipt · completed",
     "Dealer enters litres into each tank and clicks Receipt stock. Result: opening stock updates and the order is Completed."),
]


def set_run_font(run, *, size=11, bold=False, color=None, name="Century Gothic"):
    run.font.name = name
    run.font.size = Pt(size)
    run.bold = bold
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.get_or_add_rFonts()
    rFonts.set(qn("w:ascii"), name)
    rFonts.set(qn("w:hAnsi"), name)
    rFonts.set(qn("w:eastAsia"), name)
    rFonts.set(qn("w:cs"), name)
    if color is not None:
        run.font.color.rgb = color


def add_picture_fit(doc, image_path: Path, max_width_in=9.2, max_height_in=5.2):
    from PIL import Image

    with Image.open(image_path) as im:
        w, h = im.size
    aspect = w / h
    width = max_width_in
    height = width / aspect
    if height > max_height_in:
        height = max_height_in
        width = height * aspect
    doc.add_picture(str(image_path), width=Inches(width))
    doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER


def resolve_shot(name: str) -> Path | None:
    for folder in (CS, DEALER):
        p = folder / name
        if p.exists() and p.stat().st_size > 1000:
            return p
    return None


def build_docx() -> Path:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    doc = Document()
    section = doc.sections[0]
    section.page_width = Inches(11)
    section.page_height = Inches(8.5)
    section.left_margin = Cm(1.4)
    section.right_margin = Cm(1.4)
    section.top_margin = Cm(1.2)
    section.bottom_margin = Cm(1.2)

    t = doc.add_paragraph()
    t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = t.add_run("Trinity Retail Intelligence")
    set_run_font(r, size=28, bold=True, color=RGBColor(0x1A, 0x2F, 0x6B))

    s = doc.add_paragraph()
    s.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = s.add_run("ABC Supplies Limited — customer service order process")
    set_run_font(r, size=16, color=RGBColor(0x33, 0x33, 0x33))

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(
        "Full walkthrough for customer service training: dealer portal, internal staff payment "
        "confirm & receipt, and depot operations. Production HD screenshots (13.3\" MacBook Pro) "
        "for ABC Supplies Limited / ABC Station. One screenshot per page."
    )
    set_run_font(r, size=11, color=RGBColor(0x44, 0x44, 0x44))

    for file, title, body in STEPS:
        doc.add_page_break()
        title_p = doc.add_paragraph()
        r = title_p.add_run(title)
        set_run_font(r, size=18, bold=True, color=RGBColor(0x1A, 0x2F, 0x6B))
        shot = resolve_shot(file)
        if shot:
            add_picture_fit(doc, shot)
        else:
            miss = doc.add_paragraph()
            r = miss.add_run(f"[Screenshot missing: {file}]")
            set_run_font(r, size=11, color=RGBColor(0xAA, 0x00, 0x00))
        expl = doc.add_paragraph()
        r = expl.add_run(body)
        set_run_font(r, size=11, color=RGBColor(0x22, 0x22, 0x22))

    doc.save(DOCX_PATH)
    print(f"Wrote {DOCX_PATH}")
    return DOCX_PATH


if __name__ == "__main__":
    missing = [f for f, _, _ in STEPS if resolve_shot(f) is None]
    if missing:
        print("Warning missing:", ", ".join(missing), file=sys.stderr)
    build_docx()
