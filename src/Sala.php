<?php
declare(strict_types=1);

final class Bicho
{
    public float $hp; public float $max; public string $est = 'quieto'; public float $t = 0; public float $cd; public float $f; public float $s;
    public int $fase = 0; public int $rep = 0; public int $q = 0; public ?Cliente $alvo = null; public bool $ve = false; public float $tve = 0; public float $papo = 8;

    public function __construct(public int $id, public string $tipo, public int $n, public array $T, public float $x, public float $y, public float $z, float $hp)
    {
        $this->hp = $this->max = $hp; $this->cd = Sala::rnd(.5, 1.5); $this->f = Sala::rnd(0, 9); $this->s = Sala::rnd(0, 6.283); $this->tve = Sala::rnd(0, .15);
    }
}

/**
 * Uma partida. O servidor manda nos monstros, itens, portas e objetivo.
 * Cada navegador manda no próprio movimento, mira e vida: por isso não existe atraso ao andar e atirar.
 */
final class Sala
{
    public const MAX = 8;
    private const RENASCE = 6., REPOE = 25.;
    /** @var array<int,Cliente> */
    public array $jog = [];
    public int $dif = 1;
    /** @var array<int,Bicho> */
    private array $bichos = [];
    private array $itens = [];      // id => [tipo, x, z, y, volta em (0 = disponível), do mapa]
    private array $abertas = [];
    private array $quebrados = [];
    private array $maq = [];
    private array $fundos = [];
    private array $atrasados = [];  // [quando, função]
    private Fisica $fis;
    private float $tempo = 0; private float $tCampo = 0; private float $tPlacar = 0;
    private int $prox = 1;
    private bool $chave = false; private bool $cracha = false; private bool $venceu = false; private bool $fim = false; private bool $armario = false; private bool $preso = false;
    private ?Bicho $chefe = null;

    public function __construct(public readonly string $codigo, int $dif, private readonly array $m) { $this->dif = max(0, min(2, $dif)); $this->zera(); }

    public static function rnd(float $a, float $b): float { return $a + mt_rand() / mt_getrandmax() * ($b - $a); }

    private function zera(): void
    {
        $m = $this->m; $this->fis = new Fisica($m); $this->bichos = $this->itens = $this->abertas = $this->quebrados = $this->atrasados = []; $this->chefe = null;
        $this->maq = array_fill(0, $m['maquinas'], 0.); $this->fundos = range(0, $m['estudios'] - 1); $this->tempo = $this->tCampo = 0; $this->preso = $this->chave = $this->cracha = $this->venceu = $this->fim = $this->armario = false;
        foreach ([...$m['MONSTROS'], ...($this->dif == 2 ? $m['MONSTROS_SENIOR'] : [])] as [$t, $x, $z]) $this->bicho($t, $x, $z);
        foreach ($m['COISAS'] as [$k, $x, $z, $y]) $this->itens[$this->prox++] = [$k, $x, $z, $y, 0., true];
    }

    // ---------- rede ----------
    private function todos(array $e, ?Cliente $menos = null): void { $s = Rede::quadro(json_encode($e, JSON_UNESCAPED_UNICODE), 1); foreach ($this->jog as $j) if ($j !== $menos) $j->manda($s); }

    private function bin(string $d, ?Cliente $menos = null): void { $s = Rede::quadro($d, 2); foreach ($this->jog as $j) if ($j !== $menos) $j->manda($s); }

    private function estado(): array
    {
        $it = []; foreach ($this->itens as $id => $i) if (!$i[4]) $it[] = [$id, $i[0], $i[1], $i[2], $i[3]];
        return ['dif' => $this->dif, 'tempo' => $this->tempo, 'itens' => $it, 'portas' => array_keys($this->abertas), 'quebrados' => array_keys($this->quebrados), 'chave' => $this->chave, 'cracha' => $this->cracha, 'venceu' => $this->venceu, 'preso' => $this->preso,
            'fundos' => $this->fundos, 'maq' => array_map(fn($t) => max(0, $t - $this->tempo), $this->maq), 'jog' => array_map(fn($j) => [$j->id, $j->nome], array_values($this->jog))];
    }

    public function entra(Cliente $c): void
    {
        for ($id = 0; isset($this->jog[$id]); $id++); // o menor número livre também escolhe a cor
        $c->id = $id; $c->sala = $this; $this->limpaJogador($c); $c->pts = $c->mortes = 0; if ($this->fim) $this->reinicia($c); $this->jog[$id] = $c;
        $c->json(['t' => 'entrou', 'id' => $id, 'sala' => $this->codigo, 'estado' => $this->estado()]);
        $this->todos(['t' => 'chegou', 'id' => $id, 'nome' => $c->nome], $c);
    }

    public function sai(Cliente $c): void
    {
        unset($this->jog[$c->id]); $c->sala = null; foreach ($this->bichos as $b) if ($b->alvo === $c) $b->alvo = null;
        $this->todos(['t' => 'saiu', 'id' => $c->id]); $this->confereFim();
    }

    private function limpaJogador(Cliente $c): void { $i = $this->m['INICIO']; $c->x = $i['x']; $c->y = $i['y']; $c->z = $i['z']; $c->vivo = true; $c->folego = 600; $c->pronto = false; }

    private function reinicia(Cliente $por): void
    {
        $this->zera(); foreach ($this->jog as $j) { $this->limpaJogador($j); $j->pts = $j->mortes = 0; }
        foreach ($this->jog as $j) $j->json(['t' => 'comeca', 'por' => $por->nome, 'estado' => $this->estado()]);
    }

    /** Pacotes binários: repassados na hora, sem esperar o próximo tick. */
    public function binario(Cliente $c, string $d): void
    {
        $k = ord($d[0]);
        if ($k == 1 && strlen($d) == 16) {
            $p = unpack('sx/sy/sz', $d, 5); if ($c->vivo) { $c->x = $p['x'] / 100; $c->y = $p['y'] / 100; $c->z = $p['z'] / 100; } $c->pronto = true;
            $this->bin("\x01" . chr($c->id) . substr($d, 1), $c);
        } elseif ($k == 2 && strlen($d) == 11 && $c->vivo) {
            $this->bin("\x02" . chr($c->id) . substr($d, 1), $c);
            foreach ($this->bichos as $b) if ($b->est == 'quieto' && hypot($b->x - $c->x, $b->z - $c->z) < 7 && $this->fis->ve($b->x, $b->y + .8, $b->z, $c->x, $c->y + 1.6, $c->z)) $b->est = 'caça';
        }
    }

    public function evento(Cliente $c, array $e): void
    {
        $i = isset($e['i']) && is_int($e['i']) ? $e['i'] : -1; $t = $e['t'] ?? '';
        if ($t == 'reinicia') { if ($this->fim) $this->reinicia($c); return; }
        if ($this->fim) return;
        switch ($t) {
            case 'h': // golpes: [[monstro, dano, empurrão x, empurrão z], ...]
                if (!$c->vivo || !is_array($e['l'] ?? null)) return;
                foreach (array_slice($e['l'], 0, 40) as $g) {
                    if (!is_array($g) || !array_is_list($g) || count($g) != 4 || !is_int($g[0]) || !isset($this->bichos[$g[0]])) continue;
                    $b = $this->bichos[$g[0]]; $d = min(100., max(0., (float) $g[1]), $c->folego); if (hypot($b->x - $c->x, $b->z - $c->z) > 45) continue;
                    $c->folego -= $d; $this->fere($b, $d, (float) $g[2], (float) $g[3], $c);
                }
                return;
            case 'pega':
                $it = $this->itens[$i] ?? null; if (!$it || $it[4] || !$c->vivo || hypot($it[1] - $c->x, $it[2] - $c->z) > 3) return;
                if (in_array($it[0], ['cafeteira', 'lancador'], true)) return; // armas ficam para todos
                if ($it[5] && in_array($it[0], $this->m['CONSUMO'], true)) $this->itens[$i][4] = $this->tempo + self::REPOE; else unset($this->itens[$i]);
                $this->todos(['t' => 'pegou', 'i' => $i, 'por' => $c->id]);
                if ($it[0] == 'chave') { $this->chave = true; $this->todos(['t' => 'chave', 'por' => $c->id]); $this->onda('chave'); }
                if ($it[0] == 'cracha') { $this->cracha = true; $this->todos(['t' => 'cracha', 'por' => $c->id]); $this->onda('cracha'); }
                return;
            case 'porta':
                $n = (string) ($e['n'] ?? ''); $p = $this->m['portas'][$n] ?? null; if (!$p || isset($this->abertas[$n]) || hypot($p['x'] - $c->x, $p['z'] - $c->z) > 4) return;
                if (($n == 'servidor' && !$this->chave) || ($n == 'estudio' && (!$this->cracha || $this->preso))) return;
                if ($n == 'saida') { if ($this->venceu) $this->acaba(true); return; }
                $this->abertas[$n] = true; $this->fis->abre($n); $this->todos(['t' => 'porta', 'n' => $n], $c); return;
            case 'quebra':
                if (!isset($this->m['alvos'][$i]) || isset($this->quebrados[$i])) return;
                $this->quebrados[$i] = true; $this->todos(['t' => 'quebra', 'i' => $i], $c); return;
            case 'maq':
                if (!isset($this->maq[$i]) || $this->maq[$i] > $this->tempo) return;
                $this->maq[$i] = $this->tempo + $this->m['CAFE_ESPERA']; $this->todos(['t' => 'maq', 'i' => $i, 'por' => $c->id]); return;
            case 'fundo':
                if (!isset($this->fundos[$i])) return;
                $this->fundos[$i] = ($this->fundos[$i] + 1) % 4; $this->todos(['t' => 'fundo', 'i' => $i, 'f' => $this->fundos[$i]]); return;
            case 'armario': if (!$this->armario) { $this->armario = true; $this->item('lancador', -3.7, 12.1); $this->item('panetone', -3.7, 11.3); } return;
            case 'pts': $c->pts = max(0, min(999999, (int) ($e['p'] ?? 0))); return;
            case 'cai':
                if (!$c->vivo) return;
                $c->vivo = false; $this->todos(['t' => 'caiu', 'id' => $c->id]); $this->confereFim();
                $this->atrasados[] = [$this->tempo + self::RENASCE, function () use ($c) { if ($c->sala !== $this || $c->vivo) return; $this->limpaJogador($c); $c->json(['t' => 'renasce']); }];
        }
    }

    private function confereFim(): void { if ($this->jog && !$this->fim && !array_filter($this->jog, fn($j) => $j->vivo)) $this->acaba(false); }

    private function placar(): array { return array_map(fn($j) => [$j->id, $j->pts, $j->mortes, $j->ping], array_values($this->jog)); }

    private function acaba(bool $v): void { $this->fim = true; $this->todos(['t' => 'fim', 'v' => $v, 'tempo' => $this->tempo, 'placar' => $this->placar()]); }

    // ---------- jogo ----------
    private function bicho(string $t, float $x, float $z, bool $acorda = false): Bicho
    {
        $n = array_search($t, array_keys($this->m['TIPOS']), true); $T = $this->m['TIPOS'][$t]; $id = $this->prox++ & 0xffff;
        $b = new Bicho($id, $t, $n, $T, $x, $this->fis->terreno($x, $z) + (isset($T['voa']) ? 1.3 : 0), $z, $T['hp'] * $this->m['DIF'][$this->dif]['hp']); if ($acorda) $b->est = 'caça';
        return $this->bichos[$id] = $b;
    }

    private function item(string $k, float $x, float $z): void { $id = $this->prox++; $y = $this->fis->terreno($x, $z); $this->itens[$id] = [$k, $x, $z, $y, 0., false]; $this->todos(['t' => 'item', 'i' => [$id, $k, $x, $z, $y]]); }

    private function onda(string $nome): void
    {
        foreach ($this->m['ONDAS'][$nome] as [$t, $x, $z, $espera]) {
            $this->todos(['t' => 'portal', 'x' => $x, 'z' => $z, 'd' => $espera]);
            $this->atrasados[] = [$this->tempo + $espera + .54, fn() => $this->bicho($t, $x, $z, true)];
        }
    }

    private function fere(Bicho $b, float $d, float $fx, float $fz, ?Cliente $por): void
    {
        $b->hp -= $d / (1 + .35 * (count($this->jog) - 1)); // mais gente na sala, monstros mais duros
        if ($b->est == 'quieto') { $b->est = 'caça'; $this->todos(['t' => 'voz', 'b' => $b->id]); }
        if ($b->hp > 0) {
            if (self::rnd(0, 1) < ($b->tipo == 'chefe' ? .04 : .55)) { $b->est = 'dor'; $b->t = .22; $n = hypot($fx, $fz) ?: 1; $this->fis->anda($b, $fx / $n * .15, $fz / $n * .15, $b->T['r'], 1); }
            return;
        }
        unset($this->bichos[$b->id]); if ($por) $por->mortes++;
        $this->todos(['t' => 'morreu', 'b' => $b->id, 'por' => $por?->id ?? -1]);
        if ($b->tipo == 'chefe') {
            $this->venceu = true; $this->tranca(false); $this->todos(['t' => 'venceu']); foreach ($this->bichos as $o) if ($o->x < -.3 && $o->z > 0 && ($o->z < 8.8 || $o->x < -5.6)) $this->fere($o, 9999, 0, 0, null);
            $this->onda('vitoria');
        } elseif ($por && self::rnd(0, 1) < .5) $this->item(['grampos', 'graos', 'cafe'][mt_rand(0, 2)], $b->x, $b->z);
    }

    /** Porta do galpão do Seu Chico: fecha quando alguém entra e abre quando ele cai. */
    private function tranca(bool $v): void { $this->preso = $v; if ($v) { unset($this->abertas['estudio']); $this->fis->fecha('estudio'); } else { $this->abertas['estudio'] = true; $this->fis->abre('estudio'); } }

    private function dispara(Bicho $e, Cliente $j, float $ang = 0): void
    {
        $T = $e->T; $y = $e->y + $T['h'] * .5; $a = $j->x - $e->x; $b = $j->y + 1.15 - $y; $c = $j->z - $e->z; $k = $T['vt'] / (sqrt($a * $a + $b * $b + $c * $c) ?: 1); $co = cos($ang); $s = sin($ang);
        $this->todos(['t' => 'tiro', 'b' => $e->n, 'p' => array_map(fn($v) => round($v, 2), [$e->x, $y, $e->z, ($a * $co - $c * $s) * $k, $b * $k, ($a * $s + $c * $co) * $k])]);
    }

    private function pensa(Bicho $e, float $dt): void
    {
        $T = $e->T; $j = null; $d = 1e9; $chefe = $e->tipo == 'chefe'; $bug = $e->tipo == 'bug'; $voa = isset($T['voa']); $fis = $this->fis;
        foreach ($this->jog as $o) if ($o->vivo && $o->pronto) { $k = hypot($o->x - $e->x, $o->z - $e->z) + abs($o->y - $e->y) * .5; if ($k < $d) { $d = $k; $j = $o; } }
        $e->t -= $dt; $e->f += $dt; if (!$j) { $e->q = 0; return; }
        $dx = $j->x - $e->x; $dz = $j->z - $e->z; $d = hypot($dx, $dz) ?: .01; $novo = false;
        if (($e->tve -= $dt) < 0 || $e->alvo !== $j) { $e->tve = .15; $e->alvo = $j; $novo = true; $quieto = $e->est == 'quieto'; $e->ve = $d < ($chefe ? 40 : 16) && $fis->ve($e->x, $e->y + $T['h'] * ($quieto ? .7 : .6), $e->z, $j->x, $j->y + 1.4, $j->z); }
        if ($chefe && ($e->papo -= $dt) < 0) { $e->papo = self::rnd(9, 14); $this->todos(['t' => 'chico', 'i' => mt_rand(0, count($this->m['CHICO']['provoca']) - 1)]); }
        $e->q = 0;
        if ($e->est == 'quieto') { if ($novo && $d < 15 && $e->ve) { $e->est = 'caça'; $e->cd = self::rnd(.6, 1.6); $this->todos(['t' => 'voz', 'b' => $e->id]); } $e->q = sin($e->f * 3) > 0 ? 1 : 0; return; }
        if ($e->est == 'dor') { $e->q = 3; if ($e->t <= 0) $e->est = 'caça'; }
        elseif ($e->est == 'ataque') {
            $e->q = 2;
            if ($e->t <= 0) {
                if ($bug) { if ($d < 1.5 && abs($j->y - $e->y) < 1.2) $j->json(['t' => 'morde', 'd' => $T['dano']]); }
                elseif ($chefe) { $n = $e->hp < $e->max * .35 ? 3 : ($e->hp < $e->max * .7 ? 2 : 1); for ($i = -$n; $i <= $n; $i++) $this->dispara($e, $j, $i * .2); if ($e->rep > 0) { $e->rep--; $e->t = .38; return; } }
                else { $this->dispara($e, $j, self::rnd(-.04, .04)); if ($e->tipo == 'impressora') { $this->dispara($e, $j, .13); $this->dispara($e, $j, -.13); } }
                $e->est = 'caça'; $e->cd = $bug ? .7 : ($chefe ? self::rnd(1.1, 1.9) : self::rnd(1.6, 3));
            }
        } else {
            $e->cd -= $dt; $e->q = (int) ($e->f * ($voa ? 9 : 5)) % 2; $v = $e->ve; $min = $bug ? .95 : ($chefe ? 3 : 3.2);
            if ($bug && $d < 1.25 && $e->cd <= 0) { $e->est = 'ataque'; $e->t = .22; }
            elseif (isset($T['alc']) && $v && $d < $T['alc'] && $e->cd <= 0) { $e->est = 'ataque'; $e->t = $chefe ? .55 : .45; $e->rep = $e->hp < $e->max * .5 ? 1 : 0; if (mt_rand(0, 1)) $this->todos(['t' => 'voz', 'b' => $e->id]); }
            if ($d > $min || !$v) {
                $r = $v && $d < 2.2 ? [$dx / $d, $dz / $d] : ($fis->rumo($e->x, $e->z, $voa) ?? ($v ? [$dx / $d, $dz / $d] : null));
                if ($r) { $s = $T['vel'] * ($chefe && $e->hp < $e->max * .35 ? 1.6 : 1) * $dt; $l = $voa ? sin($e->f * 2 + $e->s) * .6 : 0; if (!$fis->anda($e, ($r[0] - $r[1] * $l) * $s, ($r[1] + $r[0] * $l) * $s, $chefe ? .4 : .22, $voa ? .5 : 1)) $fis->anda($e, $r[0] * $s, $r[1] * $s, .15, .6); }
            } else { $l = sin($e->f * .8 + $e->s) > 0 ? 1 : -1; $fis->anda($e, -$dz / $d * $l * $T['vel'] * .55 * $dt, $dx / $d * $l * $T['vel'] * .55 * $dt, .3, 1); }
            if ($chefe) { $f = $e->hp < $e->max * .35 ? 2 : ($e->hp < $e->max * .7 ? 1 : 0); if ($f > $e->fase) { $e->fase = $f; $e->papo = 9; $this->todos(['t' => 'fase', 'f' => $f]); $this->onda("fase$f"); foreach ($this->m['CHICO']['ajuda'] as $a) $this->item(...$a); } $e->x = min($e->x, $this->m['CHICO']['limite']); }
        }
        foreach ($this->bichos as $o) if ($o !== $e) { $a = $e->x - $o->x; $b = $e->z - $o->z; $r = $T['r'] + $o->T['r']; if (abs($a) < $r && abs($b) < $r && ($k = hypot($a, $b)) < $r && $k > .01) $fis->anda($e, $a / $k * ($r - $k) * .3, $b / $k * ($r - $k) * .3, .2, .6); }
        $g = $voa ? min(0, $fis->terreno($e->x, $e->z)) + 1.5 + sin($e->f * 2.4 + $e->s) * .22 : $fis->chao($e->x, $e->y, $e->z, .1, .4);
        $e->y += ($g - $e->y) * min(1, $dt * 12);
    }

    public function tick(float $dt, int $agora): void
    {
        if ($this->fim) return;
        $this->tempo += $dt; $vivos = array_filter($this->jog, fn($j) => $j->vivo && $j->pronto);
        foreach ($this->jog as $j) $j->folego = min(600, $j->folego + 400 * $dt);
        foreach ($this->atrasados as $k => [$t, $f]) if ($t <= $this->tempo) { unset($this->atrasados[$k]); $f(); }
        foreach ($this->itens as $id => $i) if ($i[4] && $i[4] <= $this->tempo) { $this->itens[$id][4] = 0.; $this->todos(['t' => 'item', 'i' => [$id, $i[0], $i[1], $i[2], $i[3]]]); }
        if (!$this->chefe) foreach ($vivos as $j) if ($j->x < -.4 && $j->z > 0 && $j->z < 7.6) { $this->chefe = $this->bicho('chefe', $this->m['CHICO']['x'], $this->m['CHICO']['z'], true); $this->chefe->cd = 1.8; $this->tranca(true); $this->todos(['t' => 'chefe', 'b' => $this->chefe->id]); break; }
        if ($vivos && ($this->tCampo -= $dt) < 0) { $this->tCampo = .25; $this->fis->calculaCampo(array_map(fn($j) => [$j->x, $j->z], $vivos)); }
        foreach ($this->bichos as $b) $this->pensa($b, $dt);
        if (($this->tPlacar -= $dt) < 0) { $this->tPlacar = 1; $this->todos(['t' => 'placar', 'j' => $this->placar()]); }
        // retrato dos monstros: 10 bytes cada. Quem está com a conexão cheia pula este e recebe o próximo.
        $s = "\x03" . pack('VC', $agora & 0xffffffff, min(255, count($this->bichos)));
        foreach ($this->bichos as $b) $s .= pack('vCsssC', $b->id, $b->n | $b->q << 2 | ($b->est == 'quieto' ? 0 : 32), (int) round($b->x * 100), (int) round($b->y * 100), (int) round($b->z * 100), max(1, min(255, (int) ($b->hp / $b->max * 255))));
        $s = Rede::quadro($s, 2); foreach ($this->jog as $j) if ($j->saida === '') $j->manda($s);
    }
}
