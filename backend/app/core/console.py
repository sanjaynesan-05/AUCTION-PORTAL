"""Console output that can't crash on ₹ or emoji.

On Windows, output redirected to a file or pipe uses the legacy code page
(cp1252), where printing "₹" or "🚀" raises UnicodeEncodeError and stops the
program. Call utf8_output() once at start-up to write UTF-8 instead.
"""
import sys


def utf8_output() -> None:
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8", errors="replace")
