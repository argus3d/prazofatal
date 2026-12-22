# Prazo Fatal

FPS retrô no navegador, solo ou em equipe (até 8 por sala). O servidor é PHP 8.2+ puro, sem Composer.

## Jogar

- **Solo:** abra `index.html`.
- **Em equipe:** rode `iniciar.bat` (ou `php servidor.php [porta] [ip]`) e abra o endereço que aparece. Colegas na mesma rede usam o endereço "Na rede"; o firewall do Windows pergunta na primeira vez.

## Arquivos

| Arquivo | O que faz |
| --- | --- |
| `dados.js` | Monstros, itens, ondas e dificuldades (navegador e servidor) |
| `mapa.js`, `arte.js`, `som.js`, `jogo.js` | Cenário, desenhos, áudio e jogo |
| `rede.js` | Protocolo do navegador |
| `servidor.php`, `src/` | Rede, partidas e colisão no servidor |
| `mundo.json` | Gerado. **Mudou `dados.js` ou `mapa.js`? Rode `node exporta-mundo.mjs` e reinicie o servidor** |

## Latência

- Movimento e mira são locais; o servidor repassa cada pacote na hora e simula os monstros a 20 Hz.
- O navegador é a autoridade sobre a própria vida e posição. É ótimo entre colegas, mas não impede trapaça.
- WebSocket usa TCP: em Wi-Fi ruim, um pacote perdido causa um soluço. A distância até o servidor é o que mais pesa.

## Hospedar na Hostinger

Os planos Web e Cloud só aceitam WebSocket de saída, então `servidor.php` **não roda** neles: precisa de VPS.

**Tudo no VPS (mais simples).** Em um Ubuntu/Debian, com um subdomínio apontando para o IP do VPS:

1. `apt install php-cli nginx certbot python3-certbot-nginx`
2. Copie `servidor.php`, `src/`, `mundo.json`, `index.html` e os `.js` para `/opt/prazo-fatal`.
3. Instale `hospedagem/prazo-fatal.service` e rode `systemctl enable --now prazo-fatal`.
4. Instale `hospedagem/nginx.conf` com o seu subdomínio, ative o site e rode o `certbot`.

**Página no plano atual e servidor no VPS.** Faça o acima, ajuste `PRAZO_ORIGENS` no serviço e a página é publicada sozinha em `mulhereslivresdotabaco.org/prazofatal/` a cada push na `main` (`.github/workflows/deploy-hostinger.yml`; precisa dos secrets `FTP_SERVER`, `FTP_USERNAME` e `FTP_PASSWORD`). Informe o endereço do VPS na variável `WS_URL` do repositório; sem ela, só o modo solo funciona no site. Atualize página e servidor juntos: se o mapa for diferente, o jogo avisa.
