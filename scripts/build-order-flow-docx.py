#!/usr/bin/env python3
"""Build editable Word presentation + PDF for the Trinity order process."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "docs/presentations/order-process-flow/screenshots"
OUT_DIR = ROOT / "docs/presentations/order-process-flow"
DOCX_PATH = OUT_DIR / "Trinity-Order-Process.docx"
PDF_PATH = OUT_DIR / "Trinity-Order-Process.pdf"

STEPS = [
    {
        "file": "01-access.png",
        "title": "Step 1 — Access page",
        "body": (
            "Open Trinity Retail Intelligence at the Access gateway. "
            "This is the first screen every user sees before signing in. "
            "It presents three secure portals: Trinity Staff (internal retail operations), "
            "Dealer Portal (authorised dealers placing and paying for fuel orders), and "
            "Depot & Operations (loading, dispatch, and depot documents). "
            "Result: you choose the portal that matches your role and continue to that login."
        ),
    },
    {
        "file": "02-dealer-login.png",
        "title": "Step 2 — Dealer login",
        "body": (
            "From Access, choose Dealer Portal. You are taken to the dealer sign-in page. "
            "Enter your dealer email and password. Authentication is portal-scoped: a dealer "
            "account cannot sign in through Staff or Depot login. "
            "Result: a successful sign-in creates a dealer session and routes you into the Dealer Portal."
        ),
    },
    {
        "file": "03-dealer-home.png",
        "title": "Step 3 — Dealer homepage after login",
        "body": (
            "Immediately after login you land on the dealer homepage (dashboard). "
            "This is the first operational view: outstanding PFIs, recent orders, quick actions "
            "such as Place an Order, and a summary of items that need your attention. "
            "Result: you have a clear starting point to place a new order or continue an existing one."
        ),
    },
    {
        "file": "04-place-order.png",
        "title": "Step 4 — Place order (quantities & driver)",
        "body": (
            "Click Place an Order. On Create Fuel Order you choose the receiving station and "
            "requested delivery date, enter PMS and AGO quantities in litres, and select the "
            "driver / truck record that will haul the load. "
            "Result: the order draft is complete enough to move to Review Order before anything is submitted to Trinity."
        ),
    },
    {
        "file": "05-review-order.png",
        "title": "Step 5 — Review order before submit",
        "body": (
            "On Review Order you see the final commercial summary: station, delivery date, "
            "PMS and AGO volumes, and the selected driver records. This is the last chance to "
            "correct quantities or transport before Submit Order. "
            "Result: clicking Submit Order creates the dealer order and starts quotation / PFI processing."
        ),
    },
    {
        "file": "06-awaiting-payment.png",
        "title": "Step 6 — Order submitted · Awaiting payment",
        "body": (
            "Right after submit you open the order detail page. The tracker shows the commercial "
            "stage at Awaiting Payment once the Pro Forma Invoice (PFI) is ready. The page lists "
            "the documents currently available for this order (including the PFI) and the amounts due. "
            "Result: the dealer can view the PFI and proceed to confirm payment against it."
        ),
    },
    {
        "file": "07-pfi-document.png",
        "title": "Step 7 — View PFI document",
        "body": (
            "Click View PFI to open the Pro Forma Invoice PDF for this order. "
            "The PFI is the bankable document that shows products, volumes, pricing, and the "
            "Trinity bank details the dealer must pay into. "
            "Result: the dealer uses this PFI to make the bank transfer (or other agreed payment) "
            "and then returns to the portal to submit payment confirmation."
        ),
    },
    {
        "file": "08-pay-pfi-popup.png",
        "title": "Step 8 — Pay for this PFI",
        "body": (
            "Click Pay for this PFI. The payment confirmation panel opens. "
            "Enter the bank reference from your remittance, choose the Trinity bank account you paid into, "
            "confirm the amount, and submit the payment confirmation. "
            "Result: Trinity Sales / Finance is notified that a payment is waiting for verification; "
            "the order moves to awaiting payment confirmation."
        ),
    },
    {
        "file": "09-awaiting-payment-confirmation.png",
        "title": "Step 9 — Awaiting payment confirmation",
        "body": (
            "After the dealer submits payment confirmation, the order tracker shows the stage as "
            "awaiting payment confirmation (payment verification). The dealer can still see order "
            "details and history, but booking and depot documents wait until staff receipt the payment. "
            "Result: the ball is with Trinity staff to verify and receipt the payment in Odoo."
        ),
    },
    {
        "file": "10-staff-home.png",
        "title": "Step 10 — Staff home · items needing attention",
        "body": (
            "Staff sign in through Trinity Staff and land on the retail home / dashboard. "
            "This first view highlights items that need attention—payments waiting for confirmation, "
            "orders in progress, and other operational queues—so the team can prioritise work. "
            "Result: staff open the payment that needs receipting from the attention list or Orders."
        ),
    },
    {
        "file": "11-staff-payment-receipt.png",
        "title": "Step 11 — Confirm payment & receipt into Odoo",
        "body": (
            "Opening the payment confirmation shows a full preview of what will be receipted into Odoo: "
            "dealer, amounts, bank reference, journal / bank account mapping, and any validation notices. "
            "Staff check every detail before confirming. One confirmed receipt posts the payment in Odoo, "
            "books the order, and immediately releases the operational documents to dealer and depot. "
            "Result: the order is booked; KRA / eTIMS invoice, sale order, loading order, and gate pass are issued."
        ),
    },
    {
        "file": "12-dealer-kra-invoice.png",
        "title": "Step 12 — Dealer order after booking (KRA invoice)",
        "body": (
            "Back on the dealer order page after booking, the dealer sees the documents issued for "
            "the booked order—including the KRA / eTIMS tax invoice—alongside updated tracking. "
            "Result: the dealer has the fiscal invoice and can track the order as it moves to the depot for loading."
        ),
    },
    {
        "file": "13c-depot-booked-docs.png",
        "title": "Step 13 — Depot view of booked order documents",
        "body": (
            "On the Depot & Operations side, the depot manager opens the booked order and sees the "
            "loading order, gate pass, and sale order that arrived when staff receipted payment and booked the order. "
            "These documents authorise loading and exit from the depot. "
            "Result: the depot has everything required to load the truck against the booked sale."
        ),
        "alt_file": "13-depot-home.png",
    },
    {
        "file": "14-depot-order-release.png",
        "title": "Step 14 — Depot order detail · release truck",
        "body": (
            "On the individual depot order page the manager reviews volumes, transport, and documents, "
            "then uses Release Truck once loading is complete. Releasing the truck updates the order "
            "to On the Way for dealer and staff portals. "
            "Result: the load is officially dispatched; the dealer can prepare to receive stock."
        ),
    },
    {
        "file": "15-stock-receipt.png",
        "title": "Step 15 — Dealer stock receipt · order completed",
        "body": (
            "On the dealer Stock Receipt screen (RTT / stock reporting), the dealer enters the "
            "quantities actually received into station tanks for the order that was dispatched. "
            "Submitting the stock receipt marks the order Completed. "
            "Result: the full order lifecycle is closed—from Access and place order through payment, "
            "booking, depot release, and final station receipt."
        ),
        "alt_file": "15b-dealer-on-the-way.png",
    },
]


def set_run_font(run, *, size=11, bold=False, color=None, name="Calibri"):
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.bold = bold
    if color is not None:
        run.font.color.rgb = color


def add_picture_fit(doc, image_path: Path, max_width_in=9.2, max_height_in=5.35):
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
    last = doc.paragraphs[-1]
    last.alignment = WD_ALIGN_PARAGRAPH.CENTER


def resolve_shot(step: dict) -> Path | None:
    primary = SHOTS / step["file"]
    if primary.exists() and primary.stat().st_size > 1000:
        return primary
    alt = step.get("alt_file")
    if alt:
        alt_path = SHOTS / alt
        if alt_path.exists() and alt_path.stat().st_size > 1000:
            return alt_path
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

    # Cover
    t = doc.add_paragraph()
    t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = t.add_run("Trinity Retail Intelligence")
    set_run_font(r, size=28, bold=True, color=RGBColor(0x1A, 0x2F, 0x6B))

    s = doc.add_paragraph()
    s.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = s.add_run("End-to-end dealer order process")
    set_run_font(r, size=16, color=RGBColor(0x33, 0x33, 0x33))

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(
        "Editable step-by-step walkthrough with full-screen desktop screenshots from localhost. "
        "Each following page is one process step: screenshot, what happens, and the result."
    )
    set_run_font(r, size=11, color=RGBColor(0x44, 0x44, 0x44))

    for step in STEPS:
        doc.add_page_break()

        title = doc.add_paragraph()
        r = title.add_run(step["title"])
        set_run_font(r, size=18, bold=True, color=RGBColor(0x1A, 0x2F, 0x6B))

        shot = resolve_shot(step)
        if shot:
            add_picture_fit(doc, shot)
        else:
            miss = doc.add_paragraph()
            r = miss.add_run(f"[Screenshot missing: {step['file']}]")
            set_run_font(r, size=12, color=RGBColor(0xAA, 0x00, 0x00))

        expl = doc.add_paragraph()
        r = expl.add_run(step["body"])
        set_run_font(r, size=11, color=RGBColor(0x22, 0x22, 0x22))

    doc.save(DOCX_PATH)
    print(f"Wrote {DOCX_PATH}")
    return DOCX_PATH


def export_pdf(docx_path: Path) -> Path | None:
    """Use Microsoft Word on macOS to export PDF."""
    word_app = Path("/Applications/Microsoft Word.app")
    if not word_app.exists():
        print("Microsoft Word not found; skipping PDF export", file=sys.stderr)
        return None

    abs_docx = str(docx_path.resolve())
    abs_pdf = str(PDF_PATH.resolve())
    script = f'''
tell application "Microsoft Word"
  activate
  set theDoc to open file name POSIX file "{abs_docx}"
  delay 2
  save as theDoc file name POSIX file "{abs_pdf}" file format format PDF
  close theDoc saving no
end tell
'''
    try:
        subprocess.run(["osascript", "-e", script], check=True, capture_output=True, text=True, timeout=180)
        print(f"Wrote {PDF_PATH}")
        return PDF_PATH
    except Exception as exc:
        print(f"Word PDF export failed: {exc}", file=sys.stderr)
        # Fallback: pdfkit-style via textutil won't embed images well.
        return None


def main():
    missing = [s["file"] for s in STEPS if resolve_shot(s) is None]
    if missing:
        print("Warning: missing screenshots:", ", ".join(missing), file=sys.stderr)
    docx_path = build_docx()
    export_pdf(docx_path)


if __name__ == "__main__":
    main()
