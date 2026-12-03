#!/usr/bin/env python3
"""Build Rutiben order-process Word + PDF presentation."""

from __future__ import annotations

import sys
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "docs/presentations/order-process-flow/rutiben-screenshots"
OUT_DIR = ROOT / "docs/presentations/order-process-flow"
DOCX_PATH = OUT_DIR / "Trinity-Rutiben-Order-Process.docx"

STEPS = [
    {
        "file": "01-access.png",
        "title": "Step 1 — Access page",
        "body": (
            "Open Trinity Retail Intelligence at the Access gateway. Three portals are offered: "
            "Trinity Staff, Dealer Portal, and Depot & Operations. "
            "Result: choose Dealer Portal to continue as an authorised dealer."
        ),
    },
    {
        "file": "02-dealer-login.png",
        "title": "Step 2 — Dealer login",
        "body": (
            "Sign in on the Dealer Portal with the Rutiben Agencies Limited dealer credentials. "
            "Authentication is portal-scoped. "
            "Result: a successful sign-in opens the Rutiben dealer session."
        ),
    },
    {
        "file": "03-dealer-home.png",
        "title": "Step 3 — Rutiben homepage after login",
        "body": (
            "The first screen after login is the Rutiben dealer homepage: outstanding PFIs, "
            "recent orders, and Place an Order. "
            "Result: the dealer starts a new fuel order for Kabati Kitui from here."
        ),
    },
    {
        "file": "04-place-order.png",
        "title": "Step 4 — Place order (PMS, AGO & driver)",
        "body": (
            "On Create Fuel Order the Rutiben dealer selects Kabati Kitui, enters PMS and AGO "
            "quantities, and attaches a driver/truck record. "
            "Result: the draft is ready for Review Order."
        ),
    },
    {
        "file": "05-review-order.png",
        "title": "Step 5 — Review order before submit",
        "body": (
            "Review Order shows station, delivery date, volumes, driver, and estimated amount "
            "(incl. VAT) for Rutiben before anything is sent to Trinity. "
            "Result: Submit Order creates the live dealer order and Odoo quotation."
        ),
    },
    {
        "file": "06-awaiting-payment.png",
        "title": "Step 6 — Order submitted · Awaiting payment",
        "body": (
            "After submit, order DO-2026-000023 for Rutiben / Kabati Kitui shows Awaiting Payment "
            "with quotation ready and PFI available to view. "
            "Result: the dealer can open the PFI and prepare payment."
        ),
    },
    {
        "file": "07-pfi-document.png",
        "title": "Step 7 — View PFI document",
        "body": (
            "View PFI opens the Pro Forma Invoice issued for this Rutiben order (linked to Odoo "
            "quotation S01477), including products, volumes, pricing and Trinity bank details. "
            "Result: the dealer pays against this PFI using the stated bank accounts."
        ),
    },
    {
        "file": "08-pay-pfi-popup.png",
        "title": "Step 8 — Pay for this PFI",
        "body": (
            "Pay for this PFI opens the confirmation panel. The dealer enters the bank reference, "
            "selects the Trinity bank account paid into, confirms the amount, and submits. "
            "Result: staff are notified that payment confirmation is waiting for review."
        ),
    },
    {
        "file": "09-awaiting-payment-confirmation.png",
        "title": "Step 9 — Awaiting payment confirmation",
        "body": (
            "After payment is submitted, the Rutiben order tracker moves to payment verification / "
            "awaiting confirmation. Booking and depot documents wait until staff receipt the payment. "
            "Result: Trinity staff open the payment review to check Odoo receipt mapping."
        ),
    },
    {
        "file": "10-staff-home.png",
        "title": "Step 10 — Staff home · items needing attention",
        "body": (
            "Staff land on the retail home dashboard highlighting payments and orders that need "
            "attention, including Rutiben submissions. "
            "Result: staff open the waiting payment for DO-2026-000023."
        ),
    },
    {
        "file": "11-staff-payment-receipt.png",
        "title": "Step 11 — Confirm payment & receipt into Odoo",
        "body": (
            "Payment Review shows Rutiben Agencies Limited as the linked Odoo customer, the bank "
            "reference, amount, journal mapping, and what will be receipted. Staff check every field "
            "before confirming. One confirm posts the receipt, books the order, and releases documents. "
            "Result: the order is booked and operational documents become available."
        ),
    },
    {
        "file": "12-dealer-booked.png",
        "title": "Step 12 — Dealer order after booking",
        "body": (
            "Back on the Rutiben order page after booking, tracking shows documents at depot and "
            "sale-order / PFI links are available on the order. "
            "Result: the commercial order is booked; fiscal and depot documents follow immediately."
        ),
    },
    {
        "file": "13-kra-invoice.png",
        "title": "Step 13 — KRA / eTIMS invoice (sample from Odoo)",
        "body": (
            "Because a live payment was not posted through to KRA for this walkthrough, this page "
            "shows a real Rutiben eTIMS tax invoice pulled from Odoo records "
            "(RUTIBEN AGENCIES LIMITED · INV for Kabati Kitui · SCU/QR present). "
            "Result: dealers see the KRA invoice document immediately after booking in production "
            "once KRA returns the eTIMS number."
        ),
    },
    {
        "file": "14-depot-booked-docs.png",
        "title": "Step 14 — Depot view of booked order documents",
        "body": (
            "On Depot & Operations the manager opens DO-2026-000023 for Rutiben and sees Gate Pass, "
            "Loading Order and Sales Order attached and ready. "
            "Result: the depot has the documents required to load against the booked sale."
        ),
    },
    {
        "file": "15-loading-order.png",
        "title": "Step 15 — Loading order document",
        "body": (
            "Opening the Loading Order shows the operational loading document issued for the booked "
            "order (driver, truck and product volumes for depot loading). "
            "Result: depot staff load the truck against this loading order."
        ),
    },
    {
        "file": "16-gate-pass.png",
        "title": "Step 16 — Gate pass document",
        "body": (
            "Opening the Gate Pass shows the exit authority document for the loaded truck leaving "
            "the depot. "
            "Result: security / gate control can release the truck from the terminal."
        ),
    },
    {
        "file": "17-sales-order.png",
        "title": "Step 17 — Sales order document",
        "body": (
            "Opening the Sales Order shows the commercial sales document generated for this Rutiben "
            "order after booking (customer, products and amounts). "
            "Result: dealer and depot both hold the sales order alongside loading documents."
        ),
    },
    {
        "file": "18-depot-release.png",
        "title": "Step 18 — Depot order · release truck",
        "body": (
            "On the depot order detail the manager reviews volumes and transport, then uses Release "
            "Truck once loading is complete. Releasing updates the order to On the Way. "
            "Result: Rutiben can track the load as inbound to Kabati Kitui."
        ),
    },
    {
        "file": "19-stock-receipt.png",
        "title": "Step 19 — Stock receipt · order completed",
        "body": (
            "On Stock Receipt the Rutiben dealer enters litres received into station tanks for the "
            "dispatched order. Submitting stock receipt marks the order Completed. "
            "Result: the full Rutiben lifecycle is closed—from Access through payment, booking, "
            "depot documents, release and station receipt."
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
    r = s.add_run("Rutiben Agencies Limited — end-to-end order process")
    set_run_font(r, size=16, color=RGBColor(0x33, 0x33, 0x33), name="Century Gothic")

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(
        "Editable walkthrough with full-screen desktop screenshots from localhost for a live "
        "Rutiben order (DO-2026-000023 / Odoo S01477). Post-booking KRA invoice is a real Rutiben "
        "eTIMS sample from Odoo records. Each following page is one step."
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
