# Roteiro do vídeo — Dona Maria Pix (Hack Brasil 2026 · Time Vertal)

Duração-alvo: ~1min55s (limite do edital: 3 min). Gravação da demo real no ar (https://dona-maria-pix.up.railway.app), 1280x720, narração em pt-BR.
Fonte das falas: `scripts/demo/roteiro.json` no repositório; gravação: `scripts/demo/video.py`.

| # | Tempo (aprox.) | Tela | Narração |
|---|---|---|---|
| 1 | 0:00–0:16 | Landing (`/`), rola até os 4 passos | "Essa é a Dona Maria. Ela faz brigadeiro, bolo de pote e marmita, vende pelo WhatsApp e anota no caderno quem já pagou o Pix. Montar uma loja online, pra ela, parece coisa de outro mundo. O Dona Maria Pix resolve isso com uma conversa." |
| 2 | 0:16–0:33 | `/painel`: ela digita a mensagem; o agente responde "Prontinho! Criei a loja…" com os 3 produtos e o link | "Ela só escreve do jeito dela: sou a Maria, vendo brigadeiro a três e cinquenta, bolo de pote por doze e marmita por vinte e dois. O agente de inteligência artificial entende, cria a loja e o catálogo com preço e descrição, e já devolve o link para mandar no WhatsApp." |
| 3 | 0:33–0:47 | `/painel/doces-da-maria`, aba Catálogo, cards de recebimentos | "No painel, ela vê o catálogo e quanto recebeu. A IA só propõe ações num formato validado. Quem executa é o nosso código, que confere preço e dados antes de gravar qualquer coisa." |
| 4 | 0:47–0:57 | `/loja/doces-da-maria`: 3 brigadeiros + 1 bolo, nome "Joana Silva", Pagar com Pix | "Do outro lado, a cliente abre o link, escolhe três brigadeiros e um bolo de pote, coloca o nome e toca em pagar com Pix. O total é sempre recalculado no servidor." |
| 5 | 0:57–1:10 | `/pedido/…`: QR Code, copia-e-cola, selo "Aguardando pagamento" | "Na hora, sai a cobrança Pix pelo checkout transparente da API da AbacatePay, com QR Code e copia e cola. Nesta demonstração, sem a chave de testes, o modo simulado aparece sinalizado na tela." |
| 6 | 1:10–1:23 | Clique em "Simular pagamento" → "Pagamento confirmado!" | "Quando o pagamento cai, o webhook confirma. O sistema confere o segredo e a assinatura do webhook, ignora evento repetido e checa o valor. Pedido pago, sem ninguém pedir comprovante." |
| 7 | 1:23–1:34 | Painel: "Gera um Pix de 25 reais pra Ana" (QR no chat), "Quanto eu já recebi?", aba Pedidos | "E pelo mesmo chat ela toca o negócio: gera um Pix de vinte e cinco reais para a Ana, muda preço, tira o que acabou e pergunta quanto já recebeu." |
| 8 | 1:34–1:52 | Landing, rola até o rodapé com a equipe e o link do GitHub | "Feito com Next.js, TypeScript, Postgres no Railway, um modelo de linguagem da Cerebras com plano B por regras em português, e a API da AbacatePay. Código aberto, licença MIT. Dona Maria Pix, do time Vertal: Laércio Borges e Erik Aguiar. Obrigado!" |

## Observações para a versão final (se quiserem regravar com voz própria)
- A narração atual é voz sintética (Microsoft Edge TTS, pt-BR-FranciscaNeural). Uma narração gravada pelo Laércio ou pelo Erik tende a passar mais verdade ao júri; o texto acima serve de teleprompter.
- Quando houver a chave do Modo Teste da AbacatePay, regravar as cenas 5 e 6: o selo vira "AbacatePay · Modo Teste" e o QR vem da API oficial. Trocar a frase da cena 5 por: "Na hora, sai a cobrança Pix pelo checkout transparente da AbacatePay, com QR Code e copia e cola, em modo de testes."
- Para regravar: `pip install playwright edge-tts && playwright install chromium`, depois `python scripts/demo/video.py tts video && python scripts/demo/video.py record video && python scripts/demo/video.py mux video`.
