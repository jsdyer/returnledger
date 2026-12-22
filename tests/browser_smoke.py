"""Local-only test at the deployed subpath. Use --live for public verification with fake records."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
KEY = 'coolcode:returnledger:records-v1'


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(browser, url, width):
    page = browser.new_page(viewport={'width': width, 'height': 895}, timezone_id='America/Halifax')
    page.set_default_timeout(4500)
    errors, dialogs, requests = [], [], []
    page.on('pageerror', lambda x: errors.append(str(x)))
    page.on('dialog', lambda d: (dialogs.append(d.message), d.accept()))
    page.on('request', lambda r: requests.append(r.url))
    page.goto(url)
    page.locator('#example').wait_for()
    def saved():
        return page.evaluate('key=>localStorage.getItem(key)', KEY)
    def no_spill():
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    def download(selector):
        with page.expect_download() as result:
            page.locator(selector).click()
        return result.value.path().read_bytes()
    def fill(key, value):
        page.locator(f'[name="{key}"]').fill(value)
    def screenshot(tag):
        page.screenshot(path=str(ROOT / 'browser-checks' / f'{tag}-{width}.png'),full_page=True)

    assert page.locator('#pending').inner_text() == '$74.50'
    no_spill()
    screenshot('example')
    example_ics=download('#ics')
    assert example_ics.count(b'BEGIN:VEVENT') == 3
    page.locator('#items summary').first.click()
    page.locator('#items .edit').first.click()
    page.select_option('#status','received')
    page.click('#apply')
    assert page.locator('#pending').inner_text() == '$0.00'
    assert saved() is None
    page.click('#add')
    name='<img src=x onerror="alert(1)">'
    fill('name', name)
    fill('store','Example Shop')
    fill('purchased','2026-03-01')
    fill('returns','2026-03-28')
    fill('warranty','2027-03-01')
    fill('price','59.99')
    fill('review','2026-03-11')
    fill('currentPrice','49.99')
    fill('sku','FIELD-27')
    assert 'Confirm' in page.locator('#offerPreview').inner_text()
    page.select_option('[name=match]','same')
    assert '$10.00' in page.locator('#offerPreview').inner_text()
    fill('notes','SecretSmokeNote\nEnd.')
    fill('url','javascript:alert(1)')
    no_spill()
    page.click('#apply')
    assert 'HTTPS' in page.locator('#formError').inner_text()
    fill('url','https://example.org/returns')
    png=page.locator('#title').screenshot()
    page.locator('#photo').set_input_files({'name':'receipt.png','mimeType':'image/png','buffer':png})
    page.click('#apply')
    page.locator('#modal').wait_for(state='hidden')
    assert page.locator('#items summary').count()==1 and saved() is None
    assert page.locator('.identity strong').inner_text()==name and not page.locator('#items img').count()
    no_spill()
    page.click('#items summary')
    assert page.locator('.policy').get_attribute('href')=='https://example.org/returns'
    assert '$10.00' in page.locator('.offer-result').inner_text()
    assert page.locator('#pending').inner_text() == '$0.00'
    page.fill('#query','FIELD-27')
    assert page.locator('#items summary').count()==1
    page.click("#items summary")
    assert download('.receipt').startswith(bytes.fromhex('ffd8ff'))
    page.fill('#query','unmatched')
    assert page.locator('#empty').is_visible()
    page.click('#reset')
    page.click('#storeToggle')
    assert json.loads(saved())['items'][0]['name']==name
    page.reload()
    page.locator('#items summary').wait_for()
    assert page.locator('.identity strong').inner_text()==name
    screenshot('purchase')
    data=download('#backup')
    assert len(json.loads(data)['items'])==1
    output=download('#ics')
    assert b'DTSTART;VALUE=DATE:20260311' in output and b'FIELD-27' not in output
    assert output.count(b'BEGIN:VEVENT')==3 and b'SecretSmokeNote' not in output
    assert b'DTSTART;VALUE=DATE:20260328' in output
    page.locator('#file').set_input_files({'name':'invalid.json','mimeType':'application/json','buffer':b'[]'})
    page.wait_for_timeout(100)
    assert page.locator('#items summary').count()==1
    assert any('No changes made' in x for x in dialogs)
    page.click('#erase')
    assert saved() is None
    page.locator('#file').set_input_files({'name':'backup.json','mimeType':'application/json','buffer':data})
    page.locator('#items summary').wait_for()
    assert saved() is None
    assert page.locator('.identity strong').inner_text()==name
    page.click('#items summary')
    page.click('.edit')
    page.click('#remove')
    assert page.locator('#items summary').count()==0
    assert not any('SecretSmokeNote' in r or 'example.org' in r for r in requests)
    assert not errors, errors
    assert '1' not in dialogs
    page.close()


def main():
    (ROOT / 'browser-checks').mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        shutil.copytree(ROOT / 'dist', Path(tmp) / 'returnledger')
        server=ThreadingHTTPServer(('127.0.0.1',0), partial(Handler,directory=tmp))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            url = 'https://coolcode.ca/returnledger/' if '--live' in sys.argv else f'http://127.0.0.1:{server.server_port}/returnledger/'
            browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
            for width in (1280, 360):
                check(browser,url,width)
                print('Passed',width,url)
            browser.close()
        finally:
            server.shutdown()
            server.server_close()


if __name__ == '__main__':
    main()
