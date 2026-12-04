"""Populate the disposable local Frappe site with a test identity and two private files."""
import json
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import frappe
import frappe.share
from frappe.core.doctype.user.user import generate_keys
from frappe.utils.file_manager import save_file

site = "office.test"
frappe.init(site=site, sites_path=str(Path("sites").resolve()))
try:
    frappe.connect()
    frappe.set_user("Administrator")
    email = "office-test@example.invalid"
    user = frappe.get_doc({"doctype": "User", "email": email, "first_name": "Office Test",
                           "user_type": "System User", "send_welcome_email": 0})
    user.insert()
    user.add_roles("System Manager", "Projects User")
    day = frappe.utils.today()
    frappe.set_user(email)
    frappe.get_doc({"doctype": "Event", "subject": "Office fixture appointment", "event_type": "Private",
                    "event_category": "Event", "starts_on": day + " 10:00:00", "ends_on": day + " 11:00:00"}).insert()
    frappe.get_doc({"doctype": "Task", "subject": "Office fixture task", "exp_start_date": day,
                    "exp_end_date": day}).insert()
    frappe.set_user("Administrator")
    mail = frappe.get_doc({"doctype": "Communication", "communication_type": "Communication",
                           "communication_medium": "Email", "sent_or_received": "Received",
                           "subject": "Office attachment", "sender": email, "content": "Fixture"}).insert()
    data = Path("/tmp/office-source.docx").read_bytes()
    source = save_file("Office-source.docx", data, "Communication", mail.name, is_private=1)
    # Distinct SHA for the standalone file so Frappe's content deduplication
    # cannot return the Communication attachment instead.
    distinct = BytesIO(data)
    with ZipFile(distinct, "a") as package:
        package.comment = b"read-only attachment"
    readonly = save_file("Office-readonly.docx", distinct.getvalue(), None, None, is_private=1)
    assert readonly.name != source.name
    frappe.share.add("File", readonly.name, email, read=1, write=0)
    frappe.share.add("Communication", mail.name, email, read=1, write=1)
    keys = generate_keys(email)
    key = frappe.db.get_value("User", email, "api_key")
    assert key and keys["api_secret"]
    frappe.db.commit()
    with Path("/tmp/office-client.json").open("x") as f:
        json.dump({"id": source.name, "readonly": readonly.name, "auth": f"token {key}:{keys['api_secret']}"}, f)
finally:
    frappe.destroy()
