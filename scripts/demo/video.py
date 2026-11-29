"""
Grava o vídeo de demonstração (até 3 min) a partir da demo no ar:
  1) tts    -> narração em pt-BR por cena (edge-tts), a partir de scripts/demo/roteiro.json
  2) record -> navegação real gravada pelo Playwright (1280x720), cada cena dura pelo menos a sua fala
  3) mux    -> ffmpeg junta vídeo + falas nos tempos certos -> MP4 (H.264 + AAC)

Uso:  pip install playwright edge-tts && playwright install chromium
      python scripts/demo/video.py tts|record|mux <pasta-de-saida>
Variáveis opcionais: BASE (URL da demo), DEMO_PROXY (proxy http para o navegador/TTS),
                     VIDEO_NAME (nome do MP4 final).
A demo no ar usa a Maria Pay com chave de teste: o QR vem da API e "Simular pagamento" chama o
simulate-payment da Maria Pay, que dispara o webhook real.
"""
import asyncio
import json
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
B = os.environ.get("BASE", "https://dona-maria-pix.up.railway.app")
PROXY = os.environ.get("DEMO_PROXY")
ROTEIRO = json.load(open(os.path.join(HERE, "roteiro.json"), encoding="utf-8"))
MSG = (
    "Oi! Sou a Maria, minha loja se chama Doces da Dona Maria. Vendo brigadeiro a R$ 3,50, "
    "bolo de pote de ninho por 12 reais e marmita caseira 22 reais"
)


def dur(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path])
    return float(out.strip())


async def tts(outdir):
    import edge_tts

    for c in ROTEIRO["cenas"]:
        path = os.path.join(outdir, f"{c['id']}.mp3")
        com = edge_tts.Communicate(c["fala"], ROTEIRO["voz"], rate="+6%", proxy=PROXY)
        await com.save(path)
        print(c["id"], round(dur(path), 1), "s")


def record(outdir):
    from playwright.sync_api import sync_playwright

    d = {c["id"]: dur(os.path.join(outdir, f"{c['id']}.mp3")) for c in ROTEIRO["cenas"]}
    marks = {}
    with sync_playwright() as p:
        b = p.chromium.launch(
            args=["--disable-dev-shm-usage", "--no-sandbox", "--disable-gpu"],
            proxy={"server": PROXY} if PROXY else None,
        )
        ctx = b.new_context(
            viewport={"width": 1280, "height": 720},
            record_video_dir=outdir,
            record_video_size={"width": 1280, "height": 720},
            locale="pt-BR",
            ignore_https_errors=bool(PROXY),
        )
        pg = ctx.new_page()
        t0 = time.time()

        def scene(cid):
            marks[cid] = time.time() - t0
            return time.time()

        def hold(start, cid, pad=0.6):
            left = d[cid] + pad - (time.time() - start)
            if left > 0:
                time.sleep(left)

        pg.goto(B + "/", wait_until="networkidle")
        s = scene("s1-problema")
        time.sleep(d["s1-problema"] * 0.6)
        pg.mouse.wheel(0, 380)
        hold(s, "s1-problema")

        pg.goto(B + "/painel", wait_until="networkidle")
        s = scene("s2-conversa")
        pg.click("[data-testid=chat-input]")
        pg.keyboard.type(MSG, delay=22)
        pg.keyboard.press("Enter")
        pg.wait_for_selector("text=Prontinho", timeout=40000)
        hold(s, "s2-conversa", pad=0.2)
        pg.wait_for_url("**/painel/**", timeout=20000)
        slug = pg.url.rstrip("/").split("/")[-1]
        pg.wait_for_load_state("networkidle")

        s = scene("s3-painel")
        pg.click("button:has-text('Catálogo (')")
        hold(s, "s3-painel")

        pg.goto(f"{B}/loja/{slug}", wait_until="networkidle")
        s = scene("s4-loja")
        time.sleep(1.2)
        pg.locator("[data-testid=add-to-cart]").nth(0).click()
        time.sleep(0.6)
        pg.locator("[aria-label=Mais]").first.click()
        time.sleep(0.5)
        pg.locator("[aria-label=Mais]").first.click()
        time.sleep(0.6)
        pg.locator("[data-testid=add-to-cart]").first.click()
        time.sleep(0.6)
        pg.click("[data-testid=customer-name]")
        pg.keyboard.type("Joana Silva", delay=60)
        hold(s, "s4-loja", pad=-1.2)
        pg.click("[data-testid=checkout]")
        pg.wait_for_url("**/pedido/**", timeout=30000)
        pg.wait_for_load_state("networkidle")

        s = scene("s5-pix")
        hold(s, "s5-pix")

        s = scene("s6-pago")
        pg.click("[data-testid=simulate]")
        pg.wait_for_selector("text=Pagamento confirmado", timeout=90000)  # webhook real da Maria Pay
        hold(s, "s6-pago")

        pg.goto(f"{B}/painel/{slug}", wait_until="networkidle")
        s = scene("s7-chat")
        pg.click("[data-testid=chat-input]")
        pg.keyboard.type("Gera um Pix de 25 reais pra Ana", delay=30)
        pg.keyboard.press("Enter")
        pg.wait_for_selector("text=Gerei um Pix", timeout=40000)
        time.sleep(2.5)
        pg.click("[data-testid=chat-input]")
        pg.keyboard.type("Quanto eu já recebi?", delay=30)
        pg.keyboard.press("Enter")
        pg.wait_for_selector("text=Você já recebeu", timeout=40000)
        pg.click("button:has-text('Pedidos (')")
        hold(s, "s7-chat")

        pg.goto(B + "/", wait_until="networkidle")
        s = scene("s8-fechamento")
        time.sleep(1.5)
        pg.mouse.wheel(0, 900)
        hold(s, "s8-fechamento", pad=1.2)

        video_path = pg.video.path()
        ctx.close()
        b.close()
    os.replace(video_path, os.path.join(outdir, "tela.webm"))
    json.dump(marks, open(os.path.join(outdir, "marks.json"), "w"), indent=1)
    print("marks", marks)


def mux(outdir):
    marks = json.load(open(os.path.join(outdir, "marks.json")))
    ids = [c["id"] for c in ROTEIRO["cenas"]]
    start = max(0.0, marks[ids[0]] - 0.3)  # corta a tela branca do começo
    inputs = ["-ss", f"{start:.2f}", "-i", os.path.join(outdir, "tela.webm")]
    filt = []
    for i, cid in enumerate(ids, start=1):
        inputs += ["-i", os.path.join(outdir, f"{cid}.mp3")]
        ms = int(max(0.0, marks[cid] - start + 0.25) * 1000)
        filt.append(f"[{i}:a]adelay={ms}|{ms}[a{i}]")
    filt.append("".join(f"[a{i}]" for i in range(1, len(ids) + 1)) + f"amix=inputs={len(ids)}:normalize=0[aout]")
    out = os.path.join(outdir, os.environ.get("VIDEO_NAME", "dona-maria-pix-demo.mp4"))
    cmd = ["ffmpeg", "-y", *inputs, "-filter_complex", ";".join(filt), "-map", "0:v", "-map", "[aout]",
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-r", "30",
           "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", out]
    subprocess.check_call(cmd)
    print(out, round(dur(out), 1), "s")


if __name__ == "__main__":
    step, outdir = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "video")
    os.makedirs(outdir, exist_ok=True)
    if step == "tts":
        asyncio.run(tts(outdir))
    elif step == "record":
        record(outdir)
    elif step == "mux":
        mux(outdir)
