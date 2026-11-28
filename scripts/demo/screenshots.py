"""
Gera as capturas de tela do README a partir da demo no ar.
Uso: pip install playwright && playwright install chromium
     BASE=https://dona-maria-pix.up.railway.app python scripts/demo/screenshots.py docs/screenshots
"""
import base64
import os
import sys
import time

from playwright.sync_api import sync_playwright

B = os.environ.get("BASE", "https://dona-maria-pix.up.railway.app")
OUT = sys.argv[1] if len(sys.argv) > 1 else "docs/screenshots"
os.makedirs(OUT, exist_ok=True)
MSG = (
    "Oi! Sou a Maria, minha loja se chama Doces da Maria. Vendo brigadeiro a R$ 3,50, "
    "bolo de pote de ninho por 12 reais e marmita caseira 22 reais"
)
ARGS = ["--disable-dev-shm-usage", "--no-sandbox", "--disable-gpu", "--font-render-hinting=none"]
PROXY = os.environ.get("DEMO_PROXY")  # opcional, ex.: http://127.0.0.1:8899


def snap(page, path):
    cdp = page.context.new_cdp_session(page)
    data = cdp.send("Page.captureScreenshot", {"format": "png"})["data"]
    with open(path, "wb") as f:
        f.write(base64.b64decode(data))
    cdp.detach()


with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS, proxy={"server": PROXY} if PROXY else None)
    ctx = b.new_context(viewport={"width": 1366, "height": 860}, locale="pt-BR", ignore_https_errors=bool(PROXY))
    pg = ctx.new_page()
    pg.goto(B + "/", wait_until="networkidle")
    time.sleep(0.8)
    snap(pg, f"{OUT}/01-landing.png")

    pg.goto(B + "/painel", wait_until="networkidle")
    pg.fill("[data-testid=chat-input]", MSG)
    pg.keyboard.press("Enter")
    pg.wait_for_selector("text=Prontinho", timeout=30000)
    time.sleep(0.6)
    snap(pg, f"{OUT}/02-conversa-cria-loja.png")
    pg.wait_for_url("**/painel/**", timeout=20000)
    slug = pg.url.rstrip("/").split("/")[-1]
    pg.wait_for_load_state("networkidle")
    time.sleep(0.8)
    pg.click("button:has-text('Catálogo (')")
    time.sleep(0.5)
    snap(pg, f"{OUT}/03-painel-catalogo.png")

    shop = ctx.new_page()
    shop.goto(f"{B}/loja/{slug}", wait_until="networkidle")
    shop.locator("[data-testid=add-to-cart]").nth(0).click()
    shop.locator("[aria-label=Mais]").first.click()
    shop.locator("[aria-label=Mais]").first.click()
    shop.locator("[data-testid=add-to-cart]").first.click()
    shop.fill("[data-testid=customer-name]", "Joana Silva")
    time.sleep(0.4)
    snap(shop, f"{OUT}/04-loja-publica.png")
    shop.click("[data-testid=checkout]")
    shop.wait_for_url("**/pedido/**", timeout=30000)
    shop.wait_for_load_state("networkidle")
    time.sleep(0.8)
    snap(shop, f"{OUT}/05-pix-qrcode.png")
    shop.click("[data-testid=simulate]")
    shop.wait_for_selector("text=Pagamento confirmado", timeout=30000)
    time.sleep(0.8)
    snap(shop, f"{OUT}/06-pago.png")

    pg.bring_to_front()
    pg.fill("[data-testid=chat-input]", "Gera um Pix de 25 reais pra Ana")
    pg.keyboard.press("Enter")
    pg.wait_for_selector("text=Gerei um Pix", timeout=30000)
    time.sleep(4.5)
    pg.click("button:has-text('Pedidos (')")
    time.sleep(0.5)
    snap(pg, f"{OUT}/07-painel-pedidos-pix-avulso.png")
    print("loja criada:", slug)
    b.close()
