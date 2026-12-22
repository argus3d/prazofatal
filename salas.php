<?php
// Apresenta os navegadores uns aos outros (sinalização WebRTC). Funciona em hospedagem comum: cada pedido é curto.
// Os dados do jogo NÃO passam por aqui. Cada sala é um arquivo em .salas/ e some depois de 15 minutos sem uso.
declare(strict_types=1);
// MAX_JOG conta todas as entradas na sala, inclusive de quem saiu e voltou; o limite de 4 ao mesmo tempo é do rede.js.
const PASTA = __DIR__ . '/.salas', TRAVA = "<?php exit; ?>\n", VALE = 900, MAX_JOG = 60, MAX_SALAS = 200, MAX_MSG = 60, SUMIU = 25; // SUMIU: segundos sem notícia de quem criou até a sala sair da lista

header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
function sai(array $r, int $st = 200): never { http_response_code($st); echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
function erro(string $m, int $st = 400): never { sai(['erro' => $m], $st); }

// exigir JSON impede que outro site use este endereço pelo navegador de um visitante
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) erro('Pedido inválido.', 405);
$bruto = (string) file_get_contents('php://input', false, null, 0, 20001); if (strlen($bruto) > 20000) erro('Pedido grande demais.', 413);
$p = json_decode($bruto, true, 4); if (!is_array($p)) erro('Pedido inválido.');

if (!is_dir(PASTA)) { @mkdir(PASTA, 0700); @file_put_contents(PASTA . '/.htaccess', "Require all denied\n"); }
if (!is_writable(PASTA)) erro('O servidor não consegue gravar as salas.', 500);

function novoJogador(array &$s): array { $k = bin2hex(random_bytes(12)); $s['jog'][] = $k; return ['eu' => count($s['jog']) - 1, 'chave' => $k]; }
function grava($f, array $s): void { rewind($f); ftruncate($f, 0); fwrite($f, TRAVA . json_encode($s, JSON_UNESCAPED_SLASHES)); fflush($f); }

if (($p['t'] ?? '') === 'cria') {
    $l = glob(PASTA . '/*.php') ?: []; foreach ($l as $i => $a) if (time() - (int) @filemtime($a) > VALE) { @unlink($a); unset($l[$i]); }
    if (count($l) >= MAX_SALAS) erro('Salas demais abertas agora. Tente daqui a pouco.', 503);
    for ($n = 0; $n < 20; $n++) {
        $c = ''; for ($i = 0; $i < 4; $i++) $c .= 'ABCDEFGHJKLMNPQRSTUVWXYZ'[random_int(0, 23)];
        if ($f = @fopen(PASTA . "/$c.php", 'x+')) { $s = ['jog' => [], 'msg' => [], 'n' => 0]; $j = novoJogador($s); grava($f, $s); sai(['sala' => $c] + $j); }
    }
    erro('Não consegui criar a sala.', 500);
}

if (($p['t'] ?? '') === 'lista') { // só as salas que quem criou deixou abertas e que ainda dão sinal de vida
    $r = []; foreach (glob(PASTA . '/*.php') ?: [] as $a) {
        if (time() - (int) @filemtime($a) > SUMIU || !($f = @fopen($a, 'r'))) continue;
        flock($f, LOCK_SH); $s = json_decode(substr((string) stream_get_contents($f), strlen(TRAVA)), true); fclose($f);
        if (is_array($s['info'] ?? null) && time() - $s['vivo'] <= SUMIU) $r[] = [basename($a, '.php'), $s['info'][0], 4, $s['info'][1], $s['info'][2]];
    }
    usort($r, fn($x, $y) => [$x[1] >= 4, $x[0]] <=> [$y[1] >= 4, $y[0]]); sai(['l' => array_slice($r, 0, 50)]);
}

$c = is_string($p['sala'] ?? null) ? strtoupper($p['sala']) : ''; if (!preg_match('/^[A-Z]{4}$/D', $c)) erro('O código tem 4 letras.');
$a = PASTA . "/$c.php"; if (!is_file($a) || time() - (int) filemtime($a) > VALE || !($f = @fopen($a, 'r+'))) erro('Não achei essa sala. Confira o código.', 404);
flock($f, LOCK_EX); $s = json_decode(substr((string) stream_get_contents($f), strlen(TRAVA)), true); if (!is_array($s)) erro('Sala com defeito. Crie outra.', 500);

if (($p['t'] ?? '') === 'entra') { if (count($s['jog']) >= MAX_JOG) erro('Essa sala está cheia.', 409); $j = novoJogador($s); grava($f, $s); sai(['sala' => $c] + $j); }

$eu = $p['eu'] ?? null; if (!is_int($eu) || !isset($s['jog'][$eu]) || !is_string($p['chave'] ?? null) || !hash_equals($s['jog'][$eu], $p['chave'])) erro('Você não está nessa sala.', 403);
switch ($p['t'] ?? '') {
    case 'fecha': if ($eu === 0) { fclose($f); @unlink($a); } sai(['ok' => 1]);
    case 'manda':
        $para = $p['para'] ?? null; if (!is_int($para) || !isset($s['jog'][$para]) || !is_string($p['d'] ?? null)) erro('Mensagem inválida.');
        if (count($s['msg']) >= MAX_MSG) erro('Mensagens demais nessa sala.', 429);
        $s['msg'][] = ['n' => ++$s['n'], 'de' => $eu, 'para' => $para, 'd' => $p['d']]; grava($f, $s); sai(['ok' => 1]);
    case 'le': // entrega e apaga
        $m = []; $resto = []; foreach ($s['msg'] as $x) if ($x['para'] === $eu) $m[] = ['de' => $x['de'], 'd' => $x['d']]; else $resto[] = $x;
        $muda = false;
        if ($eu === 0 && is_array($i = $p['info'] ?? null)) { // quem criou anuncia a sala: [jogadores, dificuldade, nome], ou nada se for só por convite
            $nome = is_string($i['nome'] ?? null) && preg_match('/^.{1,14}/u', $i['nome'], $g) ? $g[0] : 'Estagiário';
            $info = ($i['aberta'] ?? false) === true ? [max(1, min(4, (int) ($i['n'] ?? 1))), max(0, min(2, (int) ($i['dif'] ?? 0))), $nome] : null;
            if ($info !== ($s['info'] ?? null) || time() - ($s['vivo'] ?? 0) > 6) { $s['info'] = $info; $s['vivo'] = time(); $muda = true; }
        }
        if ($m || $muda) { $s['msg'] = $resto; grava($f, $s); } elseif (time() - (int) filemtime($a) > 60) touch($a);
        sai(['m' => $m]);
}
erro('Pedido inválido.');
