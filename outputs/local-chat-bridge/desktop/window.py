"""Optional fixed-size native Linux window using the system WebKitGTK runtime."""
import sys
import gi
gi.require_version('Gtk', '3.0')
try:
    gi.require_version('WebKit2', '4.1')
except ValueError:
    gi.require_version('WebKit2', '4.0')
from gi.repository import Gtk, WebKit2, Gdk, GLib

if '--check' in sys.argv:
    sys.exit(0)

GLib.set_prgname('zyro-local')
window = Gtk.Window(title='Zyro Local')
window.set_wmclass('zyro-local', 'Zyro Local')
window.set_default_size(780, 540)
window.set_resizable(False)
window.set_position(Gtk.WindowPosition.CENTER)
window.set_icon_from_file(sys.argv[2])
view = WebKit2.WebView()
window.add(view)
window.connect('destroy', Gtk.main_quit)

def restrict_window(widget):
    native = widget.get_window()
    if native is not None:
        native.set_functions(Gdk.WMFunction.MOVE | Gdk.WMFunction.MINIMIZE | Gdk.WMFunction.CLOSE)

window.connect('realize', restrict_window)
view.load_uri(sys.argv[1])
window.show_all()
Gtk.main()
