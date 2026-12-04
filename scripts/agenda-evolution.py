"""Independent storage and iTIP reader for test-agenda-evolution.mjs."""
from pathlib import Path
import sys

import gi

gi.require_version("EDataServer", "1.2")
gi.require_version("ECal", "2.0")
gi.require_version("ICalGLib", "3.0")
from gi.repository import EDataServer, ECal, ICalGLib, GLib

profile = Path(sys.argv[1]).resolve()
assert Path(GLib.get_user_data_dir()).resolve() == profile / "data"
registry = EDataServer.SourceRegistry.new_sync(None)
source = registry.ref_builtin_calendar()
assert source.get_extension(EDataServer.SOURCE_EXTENSION_CALENDAR).get_backend_name() == "local"


def client():
    return ECal.Client.connect_sync(source, ECal.ClientSourceType.EVENTS, 5, None)


def event(name, method):
    calendar = ICalGLib.Component.new_from_string((profile / (name + ".ics")).read_text())
    assert calendar.get_method() == method
    return calendar.get_first_component(ICalGLib.ComponentKind.VEVENT_COMPONENT)


request = event("request", ICalGLib.PropertyMethod.REQUEST)
moved = event("reschedule", ICalGLib.PropertyMethod.REQUEST)
reply = event("reply", ICalGLib.PropertyMethod.REPLY)
cancel = event("cancel", ICalGLib.PropertyMethod.CANCEL)
uid = request.get_uid()
assert all(item.get_uid() == uid for item in (moved, reply, cancel))
assert [item.get_sequence() for item in (request, moved, reply, cancel)] == [1, 2, 2, 3]
assert "PARTSTAT=ACCEPTED" in reply.as_ical_string()
assert "STATUS:CANCELLED" in cancel.as_ical_string()

store = client()
ok, saved = store.create_object_sync(request, ECal.OperationFlags.NONE, None)
assert ok and saved == uid
assert store.modify_object_sync(moved, ECal.ObjModType.ALL, ECal.OperationFlags.NONE, None)
del store
store = client()
ok, reopened = store.get_object_sync(uid, None, None)
assert ok and reopened.get_sequence() == 2 and reopened.get_summary() == "Project review"
calendar = ICalGLib.Component.new_vcalendar()
calendar.add_component(reopened.clone())
(profile / "reopened.ics").write_text(calendar.as_ical_string())
assert store.remove_object_sync(uid, None, ECal.ObjModType.ALL, ECal.OperationFlags.NONE, None)
try:
    store.get_object_sync(uid, None, None)
except GLib.Error as error:
    assert error.matches(GLib.quark_from_string("e-cal-client-error-quark"), ECal.ClientError.OBJECT_NOT_FOUND), error
else:
    raise AssertionError("Cancelled item is still present")
