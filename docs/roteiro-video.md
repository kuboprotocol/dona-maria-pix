# Roteiro do vídeo — Dona Maria Pix (Hack Brasil 2026 · Time Vertal)

> **29/11/2026, troca de provedor:** a demo agora cobra pela **Maria Pay** (infraestrutura de pagamentos própria do time). As falas novas estão em `scripts/demo/roteiro.json`. A tabela abaixo descreve o vídeo **v2**, que ainda mostra a AbacatePay.

Versão 2 (29/11/2026): gravada contra a demo no ar com a AbacatePay em **Modo Teste** (sandbox). O QR Code vem da API da AbacatePay e o botão "Simular pagamento" chama o simulate-payment da AbacatePay, que dispara o webhook real e marca o pedido como pago. Não aparece mais o selo amarelo de Pix simulado.

Duração: ~1min55s (limite do edital: 3 min). Gravação da demo real (https://dona-maria-pix.up.railway.app), 1280x720, narração em pt-BR.
Fonte das falas: `scripts/demo/roteiro.json` no repositório; gravação: `scripts/demo/video.py`.

| # | Tempo (aprox.) | Tela | Narração |
|---|---|---|---|
| 1 | 0:00–0:16 | Landing (`/`), rola até os 4 passos; selo verde "AbacatePay · Modo Teste" no topo | "Essa é a Dona Maria. Ela faz brigadeiro, bolo de pote e marmita, vende pelo WhatsApp e anota no caderno quem já pagou o Pix. Montar uma loja online, pra ela, parece coisa de outro mundo. O Dona Maria Pix resolve isso com uma conversa." |
| 2 | 0:16–0:33 | `/painel`: ela digita a mensagem (loja "Doces da Dona Maria"); o agente responde "Prontinho! Criei a loja…" com os 3 produtos e o link | "Ela só escreve do jeito dela: sou a Maria, vendo brigadeiro a três e cinquenta, bolo de pote por doze e marmita por vinte e dois. O agente de inteligência artificial entende, cria a loja e o catálogo com preço e descrição, e já devolve o link para mandar no WhatsApp." |
| 3 | 0:33–0:47 | `/painel/<slug>`, aba Catálogo, cards de recebimentos | "No painel, ela vê o catálogo e quanto recebeu. A IA só propõe ações num formato validado. Quem executa é o nosso código, que confere preço e dados antes de gravar qualquer coisa." |
| 4 | 0:47–0:58 | `/loja/<slug>`: 3 brigadeiros + 1 bolo, nome "Joana Silva", Pagar com Pix | "Do outro lado, a cliente abre o link, escolhe três brigadeiros e um bolo de pote, coloca o nome e toca em pagar com Pix. O total é sempre recalculado no servidor." |
| 5 | 0:58–1:11 | `/pedido/…`: QR Code e copia-e-cola vindos da API da AbacatePay (BR Code "AbacatePay DevMode"), selo "Aguardando pagamento", selo "AbacatePay · Modo Teste" | "Na hora, sai a cobrança Pix gerada pela API da AbacatePay, com QR Code e copia e cola. O selo verde no topo mostra que é a API oficial, rodando em Modo Teste, o sandbox da AbacatePay." |
| 6 | 1:11–1:27 | Clique em "Simular pagamento (Modo Teste)" → simulate-payment da AbacatePay → webhook real → "Pago" / "Pagamento confirmado! Confirmado pelo webhook da AbacatePay." | "Aqui o pagamento é simulado pela própria API de testes da AbacatePay, que dispara o webhook de verdade. O sistema confere o segredo e a assinatura, ignora evento repetido e checa o valor. Pedido pago, sem ninguém pedir comprovante." |
| 7 | 1:27–1:37 | Painel: "Gera um Pix de 25 reais pra Ana" (QR no chat), "Quanto eu já recebi?", aba Pedidos | "E pelo mesmo chat ela toca o negócio: gera um Pix de vinte e cinco reais para a Ana, muda preço, tira o que acabou e pergunta quanto já recebeu." |
| 8 | 1:37–1:55 | Landing, rola até o rodapé com a equipe e o link do GitHub | "Feito com Next.js, TypeScript, Postgres no Railway, um modelo de linguagem da Cerebras com plano B por regras em português, e a API da AbacatePay. Código aberto, licença MIT. Dona Maria Pix, do time Vertal: Laércio Borges e Erik Aguiar. Obrigado!" |

## O que mudou da v1 para a v2
- Cena 5: saiu "nesta demonstração, sem a chave de testes, o modo simulado aparece sinalizado"; agora a fala diz que o Pix é gerado pela API da AbacatePay em Modo Teste (sandbox) e aponta o selo verde.
- Cena 6: a fala explica que o pagamento é simulado pela API de testes da AbacatePay, que dispara o webhook de verdade, e que o sistema confere segredo, assinatura, evento repetido e valor.
- A loja do vídeo é criada na hora pela conversa, com o nome "Doces da Dona Maria" (o app escolhe o slug livre).
- `video.py`: espera até 90 s pela confirmação (webhook real) e aceita `VIDEO_NAME` para o nome do MP4.

## Observações
- A narração é voz sintética (Microsoft Edge TTS, pt-BR-FranciscaNeural). Uma narração gravada pelo Laércio ou pelo Erik tende a passar mais verdade ao júri; o texto acima serve de teleprompter.
- Para regravar: `pip install playwright edge-tts && playwright install chromium`, depois `python scripts/demo/video.py tts video && python scripts/demo/video.py record video && VIDEO_NAME=dona-maria-pix-demo-v2.mp4 python scripts/demo/video.py mux video`. Atrás de um proxy com autenticação, use `DEMO_PROXY=http://host:porta` sem usuário/senha (um encaminhador local).
