<?php
// Servidor do Prazo Fatal: entrega a página e cuida das partidas, tudo na mesma porta.
// Uso: php servidor.php [porta] [ip]      Ex.: php servidor.php 8080 127.0.0.1  (só neste computador)
// Se a página ficar em outro domínio: PRAZO_ORIGENS="https://seudominio.com" (separe vários por vírgula)
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/src/Fisica.php'; require __DIR__ . '/src/Sala.php'; require __DIR__ . '/src/Rede.php';

$mundo = json_decode((string) @file_get_contents(__DIR__ . '/mundo.json'), true);
if (!$mundo) { fwrite(STDERR, "Falta o mundo.json. Rode: node exporta-mundo.mjs\n"); exit(1); }
$porta = (int) ($argv[1] ?? 8080); $ip = $argv[2] ?? '0.0.0.0';
echo "Prazo Fatal no ar.\n  Neste computador: http://localhost:$porta\n";
if ($ip === '0.0.0.0') foreach (gethostbynamel((string) gethostname()) ?: [] as $a) echo "  Na rede:          http://$a:$porta\n";
echo "Ctrl+C encerra.\n";
(new Rede(__DIR__, $mundo, array_filter(array_map('trim', explode(',', (string) getenv('PRAZO_ORIGENS'))))))->roda($ip, $porta);
