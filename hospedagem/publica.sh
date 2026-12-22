#!/usr/bin/env bash
# Usado pela action: monta a pasta site/ e envia por FTP. Precisa de S, U, P, PASTA, SITE e WS_URL no ambiente.
# Sai com 0 se publicou e com 1 se não deu (a action tenta de novo em outra máquina, com outro IP).
set -u
if [ -z "$S" ] || [ -z "$U" ] || [ -z "$P" ]; then echo "::error::Cadastre FTP_SERVER, FTP_USERNAME e FTP_PASSWORD em Settings > Secrets and variables > Actions"; exit 1; fi

rm -rf site && mkdir site && cp index.html dados.js arte.js mapa.js som.js rede.js jogo.js salas.php teste.html site/ && cp hospedagem/htaccess site/.htaccess
V="$(date -u +%Y%m%d)-${GITHUB_SHA::7}"
sed -i -E "s#(<meta name=\"servidor\" content=\")#\1$WS_URL#; s#(src=\"[a-z]+\.js)\"#\1?v=$V\"#" site/index.html
grep -E 'servidor"|script src' site/index.html

# A Hostinger bloqueia alguns IPs do GitHub: se a porta não abre, nem adianta insistir desta máquina
aberta=; for n in 1 2 3; do if timeout 10 bash -c 'exec 3<>"/dev/tcp/$0/21"' "$S" 2> /dev/null; then aberta=1; break; fi; sleep 3; done
[ -n "$aberta" ] || { echo "::warning::O FTP não aceitou conexão desta máquina"; exit 1; }

esc () { printf '%s' "$1" | sed 's/[\\"]/\\&/g'; }
envia () { # a senha entra pela entrada padrão, fora da linha de comando
  local f=$1; shift
  printf 'user = "%s:%s"\n' "$(esc "$U")" "$(esc "$P")" |
    curl -sS -K - "$@" --ftp-pasv --disable-epsv --ftp-create-dirs --connect-timeout 15 --max-time 60 -T "site/$f" "ftp://$S/%2F${PASTA#/}$f" 2> erro.txt
}
for f in dados.js arte.js mapa.js som.js rede.js jogo.js salas.php index.html teste.html .htaccess; do
  case "$f" in *.js) if curl -sf --max-time 20 "$SITE$f?x=$GITHUB_RUN_ID$RANDOM" -o atual && cmp -s atual "site/$f"; then echo "$f: já está igual"; continue; fi;; esac
  ok=
  for n in 1 2 3 4 5 6; do
    # ímpares: FTP com TLS (o certificado não é conferido, porque o host é um IP); pares: FTP comum
    if [ $((n % 2)) = 1 ]; then modo=TLS; envia "$f" --ssl-reqd -k && ok=1; else modo=comum; envia "$f" && ok=1; fi
    if [ -n "$ok" ]; then echo "$f: enviado (tentativa $n, $modo)"; break; fi
    echo "$f: falhou (tentativa $n, $modo): $(cat erro.txt)"; sleep $((n * 3))
  done
  [ -n "$ok" ] || { echo "::warning::Não consegui enviar $f: $(head -c 300 erro.txt | tr '\n' ' ')"; exit 1; }
done
