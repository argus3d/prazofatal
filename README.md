# Prazo Fatal

FPS retrô no navegador, solo ou em equipe. No ar em https://mulhereslivresdotabaco.org/prazofatal/

## Jogar em equipe

Há dois modos. O jogo é o mesmo; muda quem roda a partida.

| | Direto (o do site) | Servidor PHP |
| --- | --- | --- |
| Quem roda a partida | O navegador de quem cria a sala (`sala.js`) | `servidor.php` (`src/Sala.php`) |
| Ligação | WebRTC, de navegador para navegador | WebSocket |
| Hospedagem | Comum: só precisa do `salas.php` | VPS ou um computador da rede |
| Jogadores por sala | 4 | 8 |
| Se quem criou sair | A partida acaba | A partida continua |

- **Pela internet:** abra o site, **Jogar em equipe** e entre em uma das salas abertas, ou crie a sua. Sala fora da lista: desmarque a opção ao criar e passe o código (ou o convite, no menu de pausa).
- **Rede local com o servidor PHP:** rode `iniciar.bat` (PHP 8.2+) e use o endereço que aparece.
- **Solo:** abra `index.html`.
- Não conecta? `teste.html` mostra se a rede permite ligação direta. Redes muito fechadas precisariam de um retransmissor (TURN), que não está configurado.

## Arquivos

| Arquivo | O que faz |
| --- | --- |
| `dados.js` | Monstros, itens, ondas e dificuldades |
| `mapa.js`, `arte.js`, `som.js`, `jogo.js` | Cenário, desenhos, áudio e jogo |
| `rede.js` | Leva as mensagens, nos dois modos |
| `sala.js` e `src/Sala.php` | Regras da partida em equipe. **São equivalentes: mudou uma, mude a outra** |
| `salas.php` | Apresenta os navegadores (códigos de sala). Guarda arquivos temporários em `.salas/` |
| `servidor.php`, `src/` | Servidor do segundo modo |
| `mundo.json` | Gerado. **Mudou `dados.js` ou `mapa.js`? Rode `node exporta-mundo.mjs`** |

## Latência

- Movimento e mira são locais; posições vão 30 vezes por segundo e monstros, 20.
- Cada navegador manda na própria vida e posição. É ótimo entre conhecidos, mas não impede trapaça.
- No modo direto, os jogadores ficam sabendo o IP uns dos outros.

## Publicação

Cada push na `main` que mexa na página publica em `mulhereslivresdotabaco.org/prazofatal/` por FTP com TLS (`hospedagem/publica.sh`). Se a Hostinger bloquear o IP da máquina do GitHub, a action tenta de outra. Secrets: `FTP_SERVER` (só o IP), `FTP_USERNAME` e `FTP_PASSWORD`.

**Usar o servidor PHP na internet:** precisa de VPS, porque os planos Web e Cloud da Hostinger só aceitam WebSocket de saída. Instale `php-cli` e `nginx`, copie o projeto para `/opt/prazo-fatal`, use `hospedagem/prazo-fatal.service` e `hospedagem/nginx.conf` e rode o `certbot`. Para o site usar esse servidor, crie a variável `WS_URL` no repositório (ex.: `wss://jogo.seudominio.com/ws`).
