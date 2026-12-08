#!/usr/bin/env python3
"""Build ABC Supplies Limited dealer-only order-process Word presentation."""

from __future__ import annotations

import sys
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "docs/presentations/order-process-flow/abc-dealer-screenshots"
OUT_DIR = ROOT / "docs/presentations/order-process-flow"
DOCX_PATH = OUT_DIR / "Trinity-ABC-Dealer-Order-Process.docx"

STEPS = [
    {
        "file": "01-invite-set-password.png",
        "title": "Step 1 — Invite email · set password",
        "body": (
            "Dealers receive an invitation email from Trinity. Opening the link lands on this "
            "activation page, where they set the password for their Dealer Portal login. "
            "Result: those credentials are used every time they sign in to the dealer side from then on."
        ),
    },
    {
        "file": "02-access.png",
        "title": "Step 2 — Access page",
        "body": (
            "Open Trinity Retail Intelligence at the Access gateway. Three portals are offered: "
            "Trinity Staff, Dealer Portal, and Depot & Operations. "
            "Result: choose Dealer Portal to continue as an authorised dealer."
        ),
    },
    {
        "file": "03-dealer-login.png",
        "title": "Step 3 — Dealer login",
        "body": (
            "Sign in on the Dealer Portal with the ABC Supplies Limited dealer email and the password "
            "set during activation. Authentication is portal-scoped. "
            "Result: a successful sign-in opens the ABC dealer session."
        ),
    },
    {
        "file": "04-dealer-home.png",
        "title": "Step 4 — ABC Supplies Limited homepage",
        "body": (
            "The first screen after login is the ABC Supplies Limited dealer homepage: outstanding PFIs, "
            "recent orders, and Place an Order. "
            "Result: the dealer starts a new fuel order for ABC Station from here."
        ),
    },
    {
        "file": "05-place-order.png",
        "title": "Step 5 — Place order (PMS, AGO & driver)",
        "body": (
            "On Create Fuel Order the ABC dealer selects ABC Station, enters PMS and AGO quantities, "
            "and attaches a driver/truck record. "
            "Result: the draft is ready for Review Order."
        ),
    },
    {
        "file": "06-review-order.png",
        "title": "Step 6 — Review order before submit",
        "body": (
            "Review Order shows station, delivery date, volumes, driver, and estimated amount "
            "(incl. VAT) for ABC Supplies Limited before anything is sent to Trinity. "
            "Result: Submit Order creates the live dealer order and Odoo quotation."
        ),
    },
    {
        "file": "07-awaiting-payment.png",
        "title": "Step 7 — Order submitted · Awaiting payment",
        "body": (
            "After submit, the ABC / ABC Station order shows Awaiting Payment with the quotation ready "
            "and the Pro Forma Invoice available to view. "
            "Result: the dealer can open the PFI and prepare payment."
        ),
    },
    {
        "file": "08-pfi-document.png",
        "title": "Step 8 — View PFI document",
        "body": (
            "View PFI opens the Pro Forma Invoice for this ABC order, including products, volumes, "
            "pricing and Trinity Equity Bank payment details. "
            "Result: the dealer pays against this PFI using the stated Equity account."
        ),
    },
    {
        "file": "09-pay-pfi-popup.png",
        "title": "Step 9 — Pay for this PFI",
        "body": (
            "Pay for this PFI opens the confirmation panel. The dealer enters the bank reference, "
            "selects the Trinity Equity Bank account paid into, confirms the amount, and submits. "
            "Result: appointed Trinity staff are notified that payment confirmation is waiting for review."
        ),
    },
    {
        "file": "10-awaiting-payment-confirmation.png",
        "title": "Step 10 — Awaiting payment confirmation",
        "body": (
            "After payment is submitted, the ABC order tracker moves to payment verification / "
            "awaiting confirmation. Booking and operational documents wait until staff receipt the payment. "
            "Result: the dealer waits on this screen until booking completes."
        ),
    },
    {
        "file": "11-dealer-booked.png",
        "title": "Step 11 — Dealer order after booking",
        "body": (
            "Once payment is receipted, the ABC order page advances: tracking shows documents progressing "
            "and sale-order / PFI / eTIMS links become available. "
            "Result: the commercial order is booked and fiscal documents follow."
        ),
    },
    {
        "file": "12-etims-invoice.png",
        "title": "Step 12 — KRA / eTIMS invoice",
        "body": (
            "From Documents on the dealer order, open the eTIMS tax invoice returned from KRA "
            "(SCU/QR present when KRA has responded). "
            "Result: ABC holds the fiscal invoice for the booked load."
        ),
    },
    {
        "file": "13-sales-order.png",
        "title": "Step 13 — Sales order document",
        "body": (
            "Opening the Sales Order shows the commercial sales document generated for this ABC order "
            "after booking (customer, products and amounts). "
            "Result: the dealer can download and keep the sales order with the PFI and eTIMS invoice."
        ),
    },
    {
        "file": "14-loading-order.png",
        "title": "Step 14 — Loading order document",
        "body": (
            "The Loading Order is the operational loading document issued for the booked order "
            "(driver, truck and product volumes). It is generated with the depot document pack after booking. "
            "Result: loading proceeds against this document at the depot."
        ),
    },
    {
        "file": "15-gate-pass.png",
        "title": "Step 15 — Gate pass document",
        "body": (
            "The Gate Pass is the exit authority document for the loaded truck leaving the depot. "
            "It is issued with the loading pack after booking. "
            "Result: gate control can release the truck from the terminal."
        ),
    },
    {
        "file": "16-on-the-way.png",
        "title": "Step 16 — Order on the way",
        "body": (
            "After the depot releases the truck, the ABC dealer order tracker shows On the Way "
            "for the load inbound to ABC Station. "
            "Result: the dealer prepares to receipt stock when the truck arrives."
        ),
    },
    {
        "file": "17-stock-receipt.png",
        "title": "Step 17 — Stock receipt · order completed",
        "body": (
            "On Stock Receipt the ABC dealer enters litres received into each PMS and AGO tank for the "
            "in-transit order. Receipt stock updates opening stock and marks the order Completed. "
            "Result: the full dealer lifecycle closes—from invite and Access through payment, booking, "
            "documents, transit and station receipt."
        ),
    },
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


def resolve_shot(step: dict) -> Path | None:
    p = SHOTS / step["file"]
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
    set_run_font(r, size=28, bold=True, color=RGBColor(0x1A, 0x2F, 0x6B), name="Century Gothic")

    s = doc.add_paragraph()
    s.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = s.add_run("ABC Supplies Limited — dealer portal order process")
    set_run_font(r, size=16, color=RGBColor(0x33, 0x33, 0x33), name="Century Gothic")

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(
        "Dealer-facing walkthrough only (no staff or depot screens). Full-screen production "
        "screenshots at 13.3\" MacBook Pro HD for ABC Supplies Limited / ABC Station. "
        "Each following page is one step with one screenshot."
    )
    set_run_font(r, size=11, color=RGBColor(0x44, 0x44, 0x44), name="Century Gothic")

    for step in STEPS:
        doc.add_page_break()
        title = doc.add_paragraph()
        r = title.add_run(step["title"])
        set_run_font(r, size=18, bold=True, color=RGBColor(0x1A, 0x2F, 0x6B), name="Century Gothic")
        shot = resolve_shot(step)
        if shot:
            add_picture_fit(doc, shot)
        else:
            miss = doc.add_paragraph()
            r = miss.add_run(f"[Screenshot missing: {step['file']}]")
            set_run_font(r, size=11, color=RGBColor(0xAA, 0x00, 0x00), name="Century Gothic")
        expl = doc.add_paragraph()
        r = expl.add_run(step["body"])
        set_run_font(r, size=11, color=RGBColor(0x22, 0x22, 0x22), name="Century Gothic")

    doc.save(DOCX_PATH)
    print(f"Wrote {DOCX_PATH}")
    return DOCX_PATH


if __name__ == "__main__":
    missing = [s["file"] for s in STEPS if resolve_shot(s) is None]
    if missing:
        print("Warning missing:", ", ".join(missing), file=sys.stderr)
    build_docx()
