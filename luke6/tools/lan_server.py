"""File server for trying the games from another device on the home network.
Like `python -m http.server`, plus: the lines the performance test sends (…/bench-report?i=..&t=..) are written,
decoded, to a text file, and so is every page a device other than this PC opens.
Usage: python lan_server.py <folder to serve> <port> <log file>"""
import functools
import http.server
import sys
import time
import urllib.parse

ROOT, PORT, LOG = sys.argv[1], int(sys.argv[2]), sys.argv[3]


def note(text):
    with open(LOG, 'a', encoding='utf-8') as f:
        f.write(text + '\n')


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        who = self.client_address[0]
        if url.path.endswith('/bench-report'):
            q = urllib.parse.parse_qs(url.query, keep_blank_values=True)
            note('R\t%s\t%s\t%s' % (who, q.get('i', [''])[0], q.get('t', [''])[0]))
            self.send_response(204)
            self.end_headers()
            return
        if who != '127.0.0.1' and url.path.endswith('/'):
            note('PAGE\t%s\t%s\t%s' % (who, time.strftime('%H:%M:%S'), self.path))
        super().do_GET()


http.server.ThreadingHTTPServer(('0.0.0.0', PORT), functools.partial(Handler, directory=ROOT)).serve_forever()
