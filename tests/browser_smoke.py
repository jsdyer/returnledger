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
    page.set_default_timeout(120000)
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


def compare_receipt(browser, url, width):
    page = browser.new_page(viewport={'width': width, 'height': 930}, timezone_id='America/Halifax')
    page.set_default_timeout(120000)
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: requests.append(r.url))
    page.on('dialog', lambda d: d.accept())
    page.goto(url+'price-drop/',wait_until='domcontentloaded')
    page.locator('#answer').wait_for()
    def width_ok():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    def field(key):
        return page.locator('[data-field="'+key+'"]')
    def download(key):
        with page.expect_download() as result:
            page.click(key)
        return result.value.path().read_bytes()

    assert page.locator('link[rel=canonical]').get_attribute('href')=='https://coolcode.ca/returnledger/price-drop/'
    assert page.locator('#answer').inner_text()=='$50.00'
    width_ok()
    page.screenshot(path=str(ROOT/'browser-checks'/f'price-{width}.png'),full_page=True)
    if width==1280:
        page.pdf(path=str(ROOT/'browser-checks'/'mixer.pdf'),format='Letter')
    page.click('#tryMismatch')
    assert 'Check the offer' in page.locator('#answer').inner_text()
    assert 'differs' in page.locator('#reason').inner_text()
    assert '$50.00' not in page.locator('#answer').inner_text()
    page.click('#tryMismatch')
    assert '$50.00' in page.locator('#answer').inner_text()
    field('offerStore').fill('Other shop')
    assert 'Seller differs' in page.locator('#reason').inner_text()
    page.click('#ownPrices')
    for key,val in dict(name='Test radio',store='TestShop',sku='UNIT-108',price='249.95',currentPrice='209.99',
                        evidence='MysteryTestProof',terms='PrivateTermsText',purchased='2026-12-01',
                        seen='2026-12-03',review='2031-05-20',cutoff='2031-05-22').items():
        field(key).fill(val)
    field('channel').select_option('online')
    page.click('#copyReceipt')
    field('basis').check()
    field('policyRead').check()
    assert '$39.96' in page.locator('#answer').inner_text()
    width_ok()
    event=download('#reviewIcs')
    assert event.count(b'BEGIN:VEVENT') == 1
    assert b'DTSTART;VALUE=DATE:20310520' in event and b'Test radio' in event
    assert all(word not in event for word in [b'MysteryTestProof',b'TestShop',b'UNIT-108',b'PrivateTermsText',b'209.99'])
    page.emulate_media(media='print')
    assert page.locator('#paperCopy').is_visible()
    assert page.locator('#desk').is_hidden()
    assert 'MysteryTestProof' in page.locator('#paperCopy').inner_text()
    page.emulate_media(media='screen')
    page.click('#keepSheet')
    page.locator('#desk').wait_for()
    assert page.locator('#pending').inner_text() == '$0.00'
    assert page.evaluate('key=>localStorage.getItem(key)',KEY) is None
    page.click('#items summary')
    assert '$39.96' in page.locator('.offer-result').inner_text()
    page.click('.edit')
    page.locator('[name=notes]').fill('PrivateLedgerNotes')
    page.click('#apply')
    data=json.loads(download('#backup'))['items'][0]
    assert data['evidence']=='MysteryTestProof' and data['terms']=='PrivateTermsText' and data['notes']=='PrivateLedgerNotes'
    page.click('#items summary')
    page.click('.compare')
    assert field('evidence').input_value()=='MysteryTestProof'
    assert 'PrivateLedgerNotes' not in page.locator('#paperCopy').text_content()
    field('offerChannel').select_option('store')
    assert 'Channel differs' in page.locator('#reason').inner_text()
    page.click('#keepSheet')
    assert page.locator('#items summary').count()==1
    page.click('#items summary')
    assert '$39.96' not in page.locator('.offer-result').inner_text()
    page.click('#startCheck')
    assert page.locator('#answer').inner_text()=='$50.00'
    page.click('#toDesk')
    assert 'Test radio' in page.locator('#items').inner_text()
    assert not any(any(private in r for private in ['MysteryTestProof','PrivateLedgerNotes','UNIT-108']) for r in requests)
    assert not errors, errors
    page.close()


def main():
    (ROOT / 'browser-checks').mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        shutil.copytree(ROOT / 'dist', Path(tmp) / 'returnledger')
        server=ThreadingHTTPServer(('127.0.0.1',0), partial(Handler,directory=tmp))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            url = 'https://coolcode.ca/returnledger/' if '--live' in sys.argv else f'http://127.0.0.1:{server.server_port}/returnledger/'
            browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),timeout=180000,args=['--disable-gpu'])
            for width in (1280, 360):
                check(browser,url,width)
                print('Passed',width,url)
            for width in (1280, 375, 320):
                compare_receipt(browser,url,width)
                print('Comparison passed',width,url)
            browser.close()
        finally:
            server.shutdown()
            server.server_close()


if __name__ == '__main__':
    main()
