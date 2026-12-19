"""Kamera akışını Chromium'un sanal kamerasıyla sınar. Fiziksel kamera gerektirmez."""
import argparse
import base64
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


def make_camera_video(path):
    # Sabit iki alanlı YUV420 kare: solda kırmızı, sağda yeşil.
    def plane(width, height, left, right):
        return (bytes([left]) * (width // 2) + bytes([right]) * (width // 2)) * height

    path.write_bytes(
        b"YUV4MPEG2 W640 H360 F30:1 Ip A1:1 C420jpeg\nFRAME\n"
        + plane(640, 360, 81, 145)
        + plane(320, 180, 90, 54)
        + plane(320, 180, 240, 34)
    )


def test_camera(browser):
    root = Path(__file__).resolve().parents[1]
    page = browser.new_page(offline=True, accept_downloads=True)
    page.goto((root / "uygulama/index.html").as_uri())
    picker = page.locator("#imagePicker")
    camera = page.get_by_role("button", name="Kamerayı aç")
    shutter = page.get_by_role("button", name="Fotoğrafı çek ve kullan")
    upload = page.get_by_role("button", name="Görüntü yükle")
    picture = page.locator("#picture")
    status = page.locator("#cameraStatus")

    upload.click()
    with page.expect_file_chooser() as chosen:
        page.get_by_role("button", name="Dosyadan seç").click()
    chosen.value.set_files(root / "dogrulama/kahve-sari.png")
    expect(page.locator("#filename")).to_have_text("kahve-sari.png")
    page.locator("#command").fill("Negatif yap")
    page.locator("#apply").click()
    expect(page.locator("#history .event")).to_have_count(2)
    edited = picture.evaluate("c => c.toDataURL()")

    upload.click()
    camera.click()
    expect(shutter).to_be_enabled()
    track = page.locator("video").evaluate_handle("v => v.srcObject.getVideoTracks()[0]")
    page.keyboard.press("Escape")
    expect(picker).not_to_be_visible()
    assert track.evaluate("t => t.readyState") == "ended"
    assert picture.evaluate("c => c.toDataURL()") == edited
    expect(page.locator("#history .event")).to_have_count(2)

    upload.click()
    camera.click()
    expect(shutter).to_be_enabled()
    track = page.locator("video").evaluate_handle("v => v.srcObject.getVideoTracks()[0]")
    assert page.locator("video").evaluate("v => v.srcObject.getAudioTracks().length") == 0
    shutter.click()
    expect(page.locator("#filename")).to_have_text("Kamera fotoğrafı")
    expect(page.locator("#dimensions")).to_have_text("640 × 360 px")
    expect(page.locator("#history .event")).to_have_count(1)
    assert track.evaluate("t => t.readyState") == "ended"
    pixel = "(c,x) => [...c.getContext('2d').getImageData(x,180,1,1).data]"
    left, right = picture.evaluate(pixel, 100), picture.evaluate(pixel, 540)
    assert left[0] > 2 * left[1] and right[1] > 2 * right[0]
    page.locator("#command").fill("Negatif yap")
    page.locator("#apply").click()
    expect(page.locator("#history .event")).to_have_count(2)
    assert picture.evaluate(pixel, 100)[:3] == [255 - c for c in left[:3]]
    with page.expect_download() as download:
        page.locator("#export").click()
    png = base64.b64encode(download.value.path().read_bytes()).decode()
    assert picture.evaluate("""async (c,b64) => {
        const img=new Image(); img.src='data:image/png;base64,'+b64; await img.decode();
        const out=document.createElement('canvas');out.width=img.width;out.height=img.height;
        out.getContext('2d').drawImage(img,0,0);return out.toDataURL()===c.toDataURL();
    }""", png)

    # Kamera izin penceresi açıkken iptal edilir, izin daha sonra gelir.
    page.evaluate("""() => {
        const devices=navigator.mediaDevices;
        const open=devices.getUserMedia.bind(devices);
        devices.getUserMedia=async config=>{
            const stream=await open(config);
            window.pendingTrack=stream.getVideoTracks()[0];
            return new Promise(resolve=>{window.grantLate=()=>resolve(stream);});
        };
    }""")
    upload.click()
    camera.click()
    page.wait_for_function("typeof grantLate==='function'")
    page.get_by_role("button", name="Pencereyi kapat").click()
    upload.click()
    page.evaluate("grantLate()")
    page.wait_for_function("pendingTrack.readyState==='ended'")
    expect(shutter).not_to_be_visible()
    expect(camera).to_be_enabled()

    for error, message in [("NotAllowedError", "Kamera izni verilmedi"), ("NotFoundError", "Kamera bulunamadı")]:
        page.evaluate("name=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('',name);};}", error)
        camera.click()
        expect(status).to_contain_text(message)
        expect(camera).to_be_enabled()
    expect(page.locator("#history .event")).to_have_count(2)
    assert picture.evaluate(pixel, 100)[:3] == [255 - c for c in left[:3]]
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--chromium", help="Kurulu bir Chromium veya Chrome çalıştırılabilir dosyası")
    args = parser.parse_args()
    with TemporaryDirectory() as temp, sync_playwright() as api:
        video = Path(temp) / "kamera.y4m"
        make_camera_video(video)
        browser = api.chromium.launch(executable_path=args.chromium, args=[
            "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
            "--use-file-for-fake-video-capture=" + str(video),
        ])
        try:
            test_camera(browser)
            print("Sanal kamera, fotoğraf düzenleme, PNG, iptal ve hata kontrolleri geçti.")
        finally:
            browser.close()
