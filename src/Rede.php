<?php
declare(strict_types=1);

final class Cliente
{
    public string $entrada = ''; public string $saida = ''; public bool $ws = false; public bool $fecha = false; public bool $morto = false; public float $visto; public int $cota = 0;
    public string $nome = 'Estagiário'; public int $id = 0; public ?Sala $sala = null; public int $ping = 0;
    public float $x = 0; public float $y = 0; public float $z = 0; public bool $vivo = true; public bool $pronto = false; public float $folego = 600; public int $pts = 0; public int $mortes = 0;

    /** @param resource $s */
    public function __construct(public $s) { $this->visto = microtime(true); }

    /** Escreve direto no socket; só o que não couber vai para a fila. */
    public function manda(string $d): void
    {
        if ($this->morto) return;
        if ($this->saida !== '') { $this->saida .= $d; if (strlen($this->saida) > 4 << 20) $this->morto = true; return; }
        $n = @fwrite($this->s, $d); if ($n === false) { $this->morto = true; return; }
        if ($n < strlen($d)) $this->saida = substr($d, $n);
    }

    public function escoa(): void
    {
        $n = @fwrite($this->s, $this->saida); if ($n === false) { $this->morto = true; return; }
        $this->saida = substr($this->saida, $n); if ($this->saida === '' && $this->fecha) $this->morto = true;
    }

    public function json(array $e): void { $this->manda(Rede::quadro(json_encode($e, JSON_UNESCAPED_UNICODE), 1)); }
}

/** Servidor HTTP + WebSocket em um processo só, sem bibliotecas. */
final class Rede
{
    private const TICK = .05; // monstros a 20 Hz; jogadores são repassados na hora
    private const ARQ = ['/' => 'index.html', '/index.html' => 'index.html', '/dados.js' => 'dados.js', '/arte.js' => 'arte.js', '/mapa.js' => 'mapa.js', '/som.js' => 'som.js', '/sala.js' => 'sala.js', '/rede.js' => 'rede.js', '/jogo.js' => 'jogo.js'];
    /** @var array<int,Cliente> */
    private array $cli = [];
    /** @var array<string,Sala> */
    private array $salas = [];

    /** @param string[] $origens sites de fora que podem conectar, ex.: https://seudominio.com */
    public function __construct(private readonly string $dir, private readonly array $mundo, private readonly array $origens = []) {}

    public static function quadro(string $d, int $op): string { $n = strlen($d); return chr(0x80 | $op) . ($n < 126 ? chr($n) : ($n < 65536 ? "\x7e" . pack('n', $n) : "\x7f" . pack('J', $n))) . $d; }

    public function roda(string $ip, int $porta): void
    {
        // tcp_nodelay desliga o algoritmo de Nagle, que seguraria pacotes pequenos por até 40 ms
        $srv = @stream_socket_server("tcp://$ip:$porta", $no, $erro, STREAM_SERVER_BIND | STREAM_SERVER_LISTEN, stream_context_create(['socket' => ['tcp_nodelay' => true, 'backlog' => 64]]));
        if (!$srv) { fwrite(STDERR, "Não consegui abrir a porta $porta: $erro\n"); exit(1); }
        stream_set_blocking($srv, false); $ant = $prox = hrtime(true) / 1e9; $faxina = 0.;
        while (true) {
            $le = [$srv]; $es = []; $ex = null;
            foreach ($this->cli as $c) { $le[] = $c->s; if ($c->saida !== '') $es[] = $c->s; }
            $falta = $this->salas ? max(0, $prox - hrtime(true) / 1e9) : 1;
            if (@stream_select($le, $es, $ex, (int) $falta, (int) (fmod($falta, 1) * 1e6))) {
                foreach ($es as $s) $this->cli[(int) $s]->escoa();
                foreach ($le as $s) if ($s === $srv) { while ($n = @stream_socket_accept($srv, 0)) $this->aceita($n); } else $this->le($this->cli[(int) $s]);
            }
            $t = hrtime(true) / 1e9;
            if ($t >= $prox) {
                $dt = min(.1, $t - $ant); $ant = $t; $prox = max($prox + self::TICK, $t + .01);
                foreach ($this->salas as $sala) $sala->tick($dt, (int) ($t * 1000));
            }
            if ($t > $faxina) { $faxina = $t + 1; $this->faxina(); }
            foreach ($this->cli as $c) if ($c->morto) $this->tira($c);
        }
    }

    /** @param resource $s */
    private function aceita($s): void
    {
        if (count($this->cli) >= 200) { fclose($s); return; } // o select do Windows aceita até 256
        stream_set_blocking($s, false); stream_set_read_buffer($s, 0); stream_set_write_buffer($s, 0); $this->cli[(int) $s] = new Cliente($s);
    }

    private function tira(Cliente $c): void
    {
        unset($this->cli[(int) $c->s]); $sala = $c->sala; if ($sala) { $sala->sai($c); if (!$sala->jog) unset($this->salas[$sala->codigo]); }
        @fclose($c->s);
    }

    private function faxina(): void
    {
        $t = microtime(true); $ping = self::quadro('', 9);
        foreach ($this->cli as $c) { $c->cota = 0; if ($t - $c->visto > ($c->ws ? 40 : 10)) $c->morto = true; elseif ($c->ws && $t - $c->visto > 5) $c->manda($ping); }
    }

    private function le(Cliente $c): void
    {
        $d = @fread($c->s, 65536); if ($d === '' || $d === false) { if ($d === false || feof($c->s)) $c->morto = true; return; }
        $c->visto = microtime(true); $c->entrada .= $d;
        if (!$c->ws) { $this->http($c); return; }
        while (!$c->morto && ($n = strlen($c->entrada)) >= 6) {
            $a = ord($c->entrada[0]); $l = ord($c->entrada[1]); $o = 2; if (!($l & 0x80) || !($a & 0x80)) { $c->morto = true; return; } // cliente sempre mascara; não usamos fragmentos
            $l &= 0x7f; if ($l == 127) { $c->morto = true; return; } if ($l == 126) { $l = unpack('n', $c->entrada, 2)[1]; $o = 4; }
            if ($l > 8192) { $c->morto = true; return; } if ($n < $o + 4 + $l) return;
            $m = substr($c->entrada, $o + 4, $l) ^ str_repeat(substr($c->entrada, $o, 4), ($l >> 2) + 1); $c->entrada = substr($c->entrada, $o + 4 + $l);
            if (++$c->cota > 400) { $c->morto = true; return; }
            try {
                switch ($a & 0x0f) { case 1: $this->texto($c, $m); break; case 2: $this->binario($c, $m); break; case 8: $c->morto = true; return; case 9: $c->manda(self::quadro($m, 10)); }
            } catch (Throwable $x) { fwrite(STDERR, "Mensagem recusada: {$x->getMessage()} ({$x->getFile()}:{$x->getLine()})\n"); $c->morto = true; } // uma mensagem ruim derruba só quem a mandou
        }
    }

    private function http(Cliente $c): void
    {
        $fim = strpos($c->entrada, "\r\n\r\n"); if ($fim === false) { if (strlen($c->entrada) > 8192) $c->morto = true; return; }
        $linhas = explode("\r\n", substr($c->entrada, 0, $fim)); $c->entrada = substr($c->entrada, $fim + 4); $h = [];
        [$met, $url] = explode(' ', $linhas[0]) + ['', '']; foreach (array_slice($linhas, 1) as $l) { [$k, $v] = explode(':', $l, 2) + ['', '']; $h[strtolower(trim($k))] = trim($v); }
        $url = explode('?', $url)[0];
        if ($url === '/ws' && isset($h['sec-websocket-key'])) {
            $or = $h['origin'] ?? ''; if ($or !== '' && preg_replace('~^https?://~', '', $or) !== ($h['host'] ?? '') && !in_array($or, $this->origens, true)) { $this->responde($c, '403 Forbidden', 'text/plain', 'origem recusada'); return; } // outra página não pode usar este servidor
            $c->ws = true; $c->manda("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " . base64_encode(sha1($h['sec-websocket-key'] . '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', true)) . "\r\n\r\n"); return;
        }
        if ($met !== 'GET' || !isset(self::ARQ[$url])) { $this->responde($c, '404 Not Found', 'text/plain', 'nada aqui'); return; } // só a lista acima é servida
        $a = self::ARQ[$url]; $this->responde($c, '200 OK', str_ends_with($a, '.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8', str_replace('<meta name="servidor" content="">', '<meta name="servidor" content="/ws">', (string) file_get_contents("$this->dir/$a")));
    }

    private function responde(Cliente $c, string $st, string $tipo, string $corpo): void
    {
        $c->fecha = true; $c->manda("HTTP/1.1 $st\r\nContent-Type: $tipo\r\nContent-Length: " . strlen($corpo) . "\r\nCache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n$corpo"); if ($c->saida === '') $c->morto = true;
    }

    private function binario(Cliente $c, string $m): void
    {
        if ($m === '') return;
        if ($m[0] === "\x04" && strlen($m) == 7) { $c->ping = unpack('v', $m, 5)[1]; $c->manda(self::quadro($m, 2)); return; } // eco para medir o ping
        $c->sala?->binario($c, $m);
    }

    private function texto(Cliente $c, string $m): void
    {
        $e = json_decode($m, true, 6); if (!is_array($e)) return;
        switch ($e['t'] ?? '') {
            case 'lista': $c->json(['t' => 'salas', 'l' => array_values(array_map(fn($s) => [$s->codigo, count($s->jog), Sala::MAX, $s->dif, reset($s->jog)->nome], $this->salas))]); return;
            case 'entra':
                if ($c->sala) return;
                if (($e['h'] ?? 0) !== $this->mundo['hash']) { $c->json(['t' => 'erro', 'm' => 'O mapa do navegador e o do servidor são diferentes. Rode "node exporta-mundo.mjs", reinicie o servidor e recarregue a página.']); return; }
                $nome = is_string($e['nome'] ?? null) ? trim((string) preg_replace('/[\p{C}\s]+/u', ' ', $e['nome'])) : ''; preg_match('/^.{0,14}/u', $nome, $r); $c->nome = ($r[0] ?? '') ?: 'Estagiário';
                $cod = strtoupper(is_string($e['sala'] ?? null) ? $e['sala'] : '');
                if ($cod === '') {
                    if (count($this->salas) >= 20) { $c->json(['t' => 'erro', 'm' => 'O servidor já está com 20 salas abertas.']); return; }
                    do { $cod = ''; for ($i = 0; $i < 4; $i++) $cod .= 'ABCDEFGHJKLMNPQRSTUVWXYZ'[random_int(0, 23)]; } while (isset($this->salas[$cod]));
                    $this->salas[$cod] = new Sala($cod, (int) ($e['dif'] ?? 1), $this->mundo);
                }
                $s = $this->salas[$cod] ?? null;
                if (!$s) $c->json(['t' => 'erro', 'm' => 'Não achei essa sala. Confira o código.']); elseif (count($s->jog) >= Sala::MAX) $c->json(['t' => 'erro', 'm' => 'Essa sala está cheia.']); else $s->entra($c);
                return;
            case 'sai': if ($s = $c->sala) { $s->sai($c); if (!$s->jog) unset($this->salas[$s->codigo]); } return;
            default: $c->sala?->evento($c, $e);
        }
    }
}
