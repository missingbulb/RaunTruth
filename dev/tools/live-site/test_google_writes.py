"""req/checks/live-site: the live check refuses what would write to Google, and lets through what only reads, a batch of
reads included."""
import json
import os
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
BATCH = 'https://www.googleapis.com/batch/drive/v3?supportsAllDrives=true'


def writes(method, url, body=''):
    js = ('import { writesToGoogle } from %s;'
          'process.stdout.write(JSON.stringify(writesToGoogle(...JSON.parse(process.argv[1]))));') % json.dumps(os.path.join(HERE, 'google_writes.mjs'))
    out = subprocess.run(['node', '--input-type=module', '-e', js, json.dumps([method, url, body])], check=True, capture_output=True, text=True)
    return json.loads(out.stdout)


def part(line, k=0):
    return f'--cut\r\nContent-Type: application/http\r\nContent-ID: <item{k}>\r\n\r\n{line}\r\n\r\n'


def test_a_get_reads():
    assert writes('GET', 'https://www.googleapis.com/drive/v3/files?q=x') is False


def test_a_batch_of_gets_reads():
    body = part('GET /drive/v3/files/a?fields=id HTTP/1.1') + part('GET /drive/v3/files?q=b HTTP/1.1', 1) + '--cut--'
    assert writes('POST', BATCH, body) is False


def test_a_batch_holding_a_write_writes():
    body = part('GET /drive/v3/files/a HTTP/1.1') + part('PATCH /drive/v3/files/a HTTP/1.1', 1) + '--cut--'
    assert writes('POST', BATCH, body) is True


def test_an_empty_batch_writes():
    assert writes('POST', BATCH, '--cut--') is True


def test_a_post_elsewhere_writes():
    assert writes('POST', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', part('GET /x HTTP/1.1')) is True
    assert writes('DELETE', 'https://www.googleapis.com/drive/v3/files/a') is True
