import io
import logging
from email.message import MIMEPart
from email.policy import default as default_email_policy

from django.conf import settings
from django.core.mail import EmailMultiAlternatives, send_mail
from django.utils.html import escape
from PIL import Image, ImageDraw, ImageFont
import qrcode
from qrcode.constants import ERROR_CORRECT_M

logger = logging.getLogger(__name__)


def _load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """Load a TrueType font with graceful fallback to Pillow's built-in font."""
    candidates = (
        ["segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"]
        if bold
        else ["segoeui.ttf", "arial.ttf", "DejaVuSans.ttf", "LiberationSans-Regular.ttf"]
    )
    for font_name in candidates:
        try:
            return ImageFont.truetype(font_name, size=size)
        except OSError:
            continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def _generate_qr_png_bytes(qr_data: str) -> bytes | None:
    """Generate a PNG byte stream for the member QR code."""
    try:
        qr = qrcode.QRCode(
            version=1,
            error_correction=ERROR_CORRECT_M,
            box_size=6,
            border=2,
        )
        qr.add_data(qr_data)
        qr.make(fit=True)
        qr_img = qr.make_image(fill_color="#1e293b", back_color="#ffffff")
        pil_img = qr_img.get_image() if hasattr(qr_img, "get_image") else qr_img
        buf = io.BytesIO()
        pil_img.save(buf, format="PNG")
        return buf.getvalue()
    except Exception as qr_err:
        logger.warning("Could not generate QR code PNG: %s", qr_err)
        return None


def _generate_library_card_png(
    member, qr_png_bytes: bytes | None, max_concurrent_loans: int = 2, loan_period_days: int = 14
) -> bytes | None:
    """Render a complete, high-resolution Digital Library Card PNG for download."""
    try:
        width, height = 880, 520
        card = Image.new("RGB", (width, height), "#f1f5f9")
        draw = ImageDraw.Draw(card)

        # Card outer container
        margin = 20
        x0, y0, x1, y1 = margin, margin, width - margin, height - margin
        draw.rounded_rectangle(
            [x0, y0, x1, y1],
            radius=20,
            fill="#ffffff",
            outline="#2563eb",
            width=3,
        )

        # Top header banner
        header_bottom = y0 + 105
        draw.rounded_rectangle(
            [x0, y0, x1, header_bottom],
            radius=20,
            fill="#1e3a8a",
        )
        draw.rectangle([x0, header_bottom - 20, x1, header_bottom], fill="#1e3a8a")

        font_college = _load_font(15, bold=True)
        font_title = _load_font(26, bold=True)
        font_subtitle = _load_font(14, bold=False)
        font_badge = _load_font(13, bold=True)
        font_name = _load_font(26, bold=True)
        font_id = _load_font(17, bold=True)
        font_label = _load_font(15, bold=False)
        font_value = _load_font(15, bold=True)
        font_small = _load_font(13, bold=True)
        font_footer = _load_font(13, bold=False)

        draw.text((x0 + 30, y0 + 18), "PATHANI SAMANTA COLLEGE", fill="#93c5fd", font=font_college)
        draw.text((x0 + 30, y0 + 40), "CENTRAL LIBRARY", fill="#ffffff", font=font_title)
        draw.text(
            (x0 + 30, y0 + 74),
            "OFFICIAL DIGITAL LIBRARY MEMBERSHIP PASS",
            fill="#bfdbfe",
            font=font_subtitle,
        )

        # Status badge in header
        status_text = str(getattr(member, "status", "Active") or "Active").upper()
        badge_w, badge_h = 100, 32
        bx1 = x1 - 30
        bx0 = bx1 - badge_w
        by0 = y0 + 36
        by1 = by0 + badge_h
        draw.rounded_rectangle([bx0, by0, bx1, by1], radius=16, fill="#22c55e")
        draw.text((bx0 + 22, by0 + 7), status_text, fill="#ffffff", font=font_badge)

        # Student details section (left column)
        content_top = header_bottom + 24
        left_x = x0 + 32
        draw.text((left_x, content_top), str(member.name), fill="#0f172a", font=font_name)
        draw.text(
            (left_x, content_top + 36),
            f"Member ID: {member.member_id}",
            fill="#2563eb",
            font=font_id,
        )

        rows = [
            ("Roll Number:", str(member.roll_number)),
            ("Department:", str(member.department)),
            ("Academic Year:", str(member.academic_year or "General")),
            ("Phone:", str(member.phone)),
            ("Email:", str(member.email or "N/A")),
            ("Issued Date:", str(member.join_date)),
        ]
        row_y = content_top + 76
        for label, val in rows:
            draw.text((left_x, row_y), label, fill="#64748b", font=font_label)
            draw.text((left_x + 140, row_y), val, fill="#1e293b", font=font_value)
            row_y += 32

        # QR Code box (right column)
        qr_box_w, qr_box_h = 220, 260
        qx1 = x1 - 32
        qx0 = qx1 - qr_box_w
        qy0 = content_top + 6
        qy1 = qy0 + qr_box_h
        draw.rounded_rectangle(
            [qx0, qy0, qx1, qy1],
            radius=14,
            fill="#f8fafc",
            outline="#cbd5e1",
            width=2,
        )

        if qr_png_bytes:
            qr_pil = Image.open(io.BytesIO(qr_png_bytes)).convert("RGB")
            qr_size = 176
            qr_pil = qr_pil.resize((qr_size, qr_size), Image.Resampling.NEAREST)
            card.paste(qr_pil, (qx0 + (qr_box_w - qr_size) // 2, qy0 + 16))

        draw.text((qx0 + 56, qy0 + 202), "SCAN DESK QR", fill="#64748b", font=font_small)
        draw.text((qx0 + 48, qy0 + 224), str(member.member_id), fill="#0f172a", font=font_value)

        # Bottom privileges footer bar
        footer_top = y1 - 46
        draw.line([(x0 + 2, footer_top), (x1 - 2, footer_top)], fill="#dbeafe", width=2)
        draw.text(
            (x0 + 32, footer_top + 14),
            f"Privileges: Borrow up to {max_concurrent_loans} books  •  {loan_period_days} days standard loan period  •  Present card at library desk",
            fill="#475569",
            font=font_footer,
        )

        out = io.BytesIO()
        card.save(out, format="PNG")
        return out.getvalue()
    except Exception as card_err:
        logger.warning("Could not generate downloadable library card PNG for %s: %s", member, card_err)
        return None


def send_member_email(member, subject: str, body: str) -> bool:
    """Send an email to a member using django.core.mail.send_mail.

    Skips if member.email is empty. Catches and logs exceptions so one SMTP
    failure never breaks the background sweep.
    """
    recipient_email = (getattr(member, "email", None) or "").strip()
    if not recipient_email:
        return False

    try:
        from_email = getattr(settings, "DEFAULT_FROM_EMAIL", None)
        send_mail(
            subject=subject,
            message=body,
            from_email=from_email,
            recipient_list=[recipient_email],
            fail_silently=False,
        )
        return True
    except Exception as exc:
        logger.exception("Failed to send email to member %s (%s): %s", member, recipient_email, exc)
        return False


def send_member_registration_card_email(member, temporary_password: str | None = None) -> bool:
    """Send a digital library membership card email to a registered member.

    Renders a card-style layout containing student details, library privileges,
    and a scannable QR code, and attaches a downloadable PNG image of the full
    Digital Library Card. Skips if member.email is empty. Catches and logs
    exceptions so registration never crashes if email fails.
    """
    recipient_email = (getattr(member, "email", None) or "").strip()
    if not recipient_email:
        return False

    try:
        from apps.librarysettings.models import LibrarySettings

        lib_settings = LibrarySettings.load()
        max_concurrent_loans = getattr(lib_settings, "max_concurrent_loans", 2) or 2
        loan_period_days = getattr(lib_settings, "loan_period_days", 14) or 14
    except Exception:
        max_concurrent_loans = 2
        loan_period_days = 14

    try:
        from_email = getattr(settings, "DEFAULT_FROM_EMAIL", None)
        qr_data = f"PSC-LIB:{member.member_id}:{member.roll_number}"

        qr_png_bytes = _generate_qr_png_bytes(qr_data)
        card_png_bytes = _generate_library_card_png(
            member, qr_png_bytes, max_concurrent_loans=max_concurrent_loans, loan_period_days=loan_period_days
        )

        safe_name = escape(member.name)
        safe_roll = escape(member.roll_number)
        safe_id = escape(member.member_id)
        safe_dept = escape(member.department)
        safe_year = escape(member.academic_year or "General")
        safe_phone = escape(member.phone)
        safe_status = escape(str(member.status))
        safe_date = str(member.join_date)
        card_filename = f"Library_Card_{member.member_id}.png"

        plain_text = (
            f"Dear {member.name},\n\n"
            f"Welcome to Pathani Samanta College Library! Your library membership is now active.\n\n"
            f"==================================================\n"
            f"            DIGITAL LIBRARY MEMBERSHIP CARD\n"
            f"==================================================\n"
            f"Student Name   : {member.name}\n"
            f"Member ID      : {member.member_id}\n"
            f"Roll Number    : {member.roll_number}\n"
            f"Department     : {member.department}\n"
            f"Academic Year  : {member.academic_year or 'N/A'}\n"
            f"Phone          : {member.phone}\n"
            f"Email          : {recipient_email}\n"
            f"Status         : {member.status}\n"
            f"Issue Date     : {member.join_date}\n"
            f"Privileges     : Up to {max_concurrent_loans} books concurrently ({loan_period_days} days loan period)\n"
            f"==================================================\n\n"
        )
        if temporary_password:
            plain_text += (
                f"STUDENT PORTAL LOGIN CREDENTIALS:\n"
                f"Username / Roll Number : {member.roll_number}\n"
                f"Temporary Password     : {temporary_password}\n"
                f"* Please change your password upon your first login.\n\n"
            )
        plain_text += (
            f"Your downloadable Digital Library Card ({card_filename}) is attached to this email.\n"
            f"Please download and save it on your phone or print it for use at the library circulation desk.\n\n"
            f"Pathani Samanta College Central Library"
        )

        qr_img_src = (
            "cid:member_qr"
            if qr_png_bytes
            else f"https://api.qrserver.com/v1/create-qr-code/?size=150x150&data={qr_data}"
        )

        creds_html = ""
        if temporary_password:
            safe_pwd = escape(temporary_password)
            creds_html = f"""
            <div style="margin-top: 24px; background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 16px 20px;">
                <div style="font-size: 13px; font-weight: bold; color: #166534; margin-bottom: 8px;">Student Portal Login Credentials</div>
                <table style="width: 100%; font-size: 13px; color: #1e293b;">
                    <tr>
                        <td style="padding: 3px 0; width: 150px; color: #4b5563;">Username / Roll No:</td>
                        <td style="padding: 3px 0; font-weight: 600; font-family: monospace;">{safe_roll}</td>
                    </tr>
                    <tr>
                        <td style="padding: 3px 0; color: #4b5563;">Temporary Password:</td>
                        <td style="padding: 3px 0; font-weight: 600; font-family: monospace; color: #15803d;">{safe_pwd}</td>
                    </tr>
                </table>
                <div style="font-size: 11px; color: #166534; margin-top: 6px;">* Please log in and change your password upon first login.</div>
            </div>
            """

        download_notice_html = f"""
        <div style="margin-top: 18px; background-color: #eff6ff; border: 1px dashed #3b82f6; border-radius: 10px; padding: 12px 16px; text-align: center;">
            <div style="font-size: 13px; font-weight: 700; color: #1e40af;">
                &#128229; Downloadable Library Card Attached ({escape(card_filename)})
            </div>
            <div style="font-size: 12px; color: #475569; margin-top: 4px;">
                Click the <strong>Download</strong> button on the attached <strong>{escape(card_filename)}</strong> at the bottom of this email to save your full Digital Library Card image to your phone or computer.
            </div>
        </div>
        """

        html_body = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Library Membership Card</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
    <div style="max-width: 580px; margin: 30px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.08); border: 1px solid #e2e8f0;">
        
        <!-- Header Banner -->
        <div style="background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); background-color: #1e3a8a; padding: 24px 28px; text-align: center; color: #ffffff;">
            <div style="font-size: 12px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; color: #93c5fd; margin-bottom: 4px;">Pathani Samanta College</div>
            <div style="font-size: 22px; font-weight: 800; letter-spacing: 0.5px;">CENTRAL LIBRARY</div>
            <div style="font-size: 13px; color: #bfdbfe; margin-top: 4px;">Official Student Library Membership Card</div>
        </div>

        <div style="padding: 28px;">
            <p style="font-size: 15px; margin: 0 0 20px 0; color: #334155; line-height: 1.5;">
                Dear <strong>{safe_name}</strong>,<br>
                Welcome to Pathani Samanta College Library! Your membership has been registered successfully. Here is your official Digital Library Card:
            </p>

            <!-- Library Card Container -->
            <div style="border: 2px solid #3b82f6; border-radius: 14px; background: #ffffff; box-shadow: 0 4px 16px rgba(59, 130, 246, 0.12); overflow: hidden;">
                <!-- Card Header -->
                <div style="background-color: #eff6ff; border-bottom: 1px solid #dbeafe; padding: 12px 20px;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tr>
                            <td style="font-size: 12px; font-weight: 700; color: #1e40af; text-transform: uppercase; letter-spacing: 1px;">
                                DIGITAL LIBRARY PASS
                            </td>
                            <td style="text-align: right;">
                                <span style="background-color: #22c55e; color: #ffffff; font-size: 11px; font-weight: bold; padding: 3px 10px; border-radius: 12px; text-transform: uppercase;">
                                    {safe_status}
                                </span>
                            </td>
                        </tr>
                    </table>
                </div>

                <!-- Card Details & QR Code Grid -->
                <div style="padding: 20px;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tr>
                            <!-- Details Column -->
                            <td style="vertical-align: top; padding-right: 15px;">
                                <div style="font-size: 19px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">{safe_name}</div>
                                <div style="font-size: 13px; font-weight: 600; color: #2563eb; margin-bottom: 14px;">ID: {safe_id}</div>

                                <table style="width: 100%; font-size: 13px; color: #334155; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 3px 0; color: #64748b; width: 95px;">Roll No:</td>
                                        <td style="padding: 3px 0; font-weight: 600;">{safe_roll}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 3px 0; color: #64748b;">Department:</td>
                                        <td style="padding: 3px 0; font-weight: 600;">{safe_dept}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 3px 0; color: #64748b;">Academic Year:</td>
                                        <td style="padding: 3px 0; font-weight: 600;">{safe_year}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 3px 0; color: #64748b;">Phone:</td>
                                        <td style="padding: 3px 0;">{safe_phone}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 3px 0; color: #64748b;">Issued Date:</td>
                                        <td style="padding: 3px 0;">{safe_date}</td>
                                    </tr>
                                </table>
                            </td>

                            <!-- QR Code Column -->
                            <td style="vertical-align: middle; text-align: center; width: 140px;">
                                <div style="background-color: #ffffff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 8px; display: inline-block;">
                                    <img src="{qr_img_src}" width="124" height="124" alt="Member QR Code" style="display: block; margin: 0 auto; border-radius: 6px;">
                                    <div style="font-size: 10px; color: #64748b; margin-top: 6px; font-weight: 600;">SCAN DESK QR</div>
                                    <div style="font-size: 11px; font-family: monospace; font-weight: bold; color: #1e293b;">{safe_id}</div>
                                </div>
                            </td>
                        </tr>
                    </table>
                </div>

                <!-- Card Privileges Bar -->
                <div style="background-color: #f8fafc; border-top: 1px solid #f1f5f9; padding: 10px 20px; font-size: 11px; color: #64748b; text-align: center;">
                    Borrow up to {max_concurrent_loans} books &bull; {loan_period_days} days standard loan period
                </div>
            </div>

            <!-- Download Notice -->
            {download_notice_html}

            <!-- Credentials Box (if applicable) -->
            {creds_html}

            <p style="font-size: 13px; color: #64748b; margin-top: 24px; line-height: 1.5;">
                Keep this email or download the attached <strong>{escape(card_filename)}</strong> card on your mobile device. Present it at the library counter whenever issuing, returning, or renewing books.
            </p>
        </div>

        <!-- Email Footer -->
        <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px 28px; text-align: center; font-size: 12px; color: #94a3b8;">
            Pathani Samanta College Central Library &bull; Auto-Generated Notification<br>
            Please do not reply directly to this automated system email.
        </div>
    </div>
</body>
</html>"""

        msg = EmailMultiAlternatives(
            subject=f"Your Digital Library Card - Pathani Samanta College ({member.member_id})",
            body=plain_text,
            from_email=from_email,
            to=[recipient_email],
        )
        msg.attach_alternative(html_body, "text/html")

        if qr_png_bytes:
            qr_attachment = MIMEPart(policy=default_email_policy)
            qr_attachment.set_content(
                qr_png_bytes,
                maintype="image",
                subtype="png",
                disposition="inline",
                filename=f"qr_{member.member_id}.png",
                cid="<member_qr>",
            )
            msg.attach(qr_attachment)

        if card_png_bytes:
            card_attachment = MIMEPart(policy=default_email_policy)
            card_attachment.set_content(
                card_png_bytes,
                maintype="image",
                subtype="png",
                disposition="attachment",
                filename=card_filename,
            )
            msg.attach(card_attachment)

        msg.send(fail_silently=False)
        return True
    except Exception as exc:
        logger.exception("Failed to send registration card email to member %s (%s): %s", member, recipient_email, exc)
        return False


