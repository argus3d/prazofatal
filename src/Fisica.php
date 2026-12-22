<?php
declare(strict_types=1);

/** Colisão, visão e caminho. É a versão PHP do final do mapa.js, sobre as caixas de mundo.json. */
final class Fisica
{
    private const MARGEM = .8;      // maior raio de monstro
    private array $celulas = [];    // caixas por metro quadrado, para testar poucas por vez
    private array $aberta = [];     // índice da caixa => true (portas já abertas)
    private array $livre = [];
    private array $chao = [];
    private array $ar = [];
    private readonly array $cx;

    public function __construct(private readonly array $m)
    {
        $this->cx = $m['caixas'];
        foreach ($this->cx as $i => [$x0, $x1, $z0, $z1]) {
            for ($x = (int) floor($x0 - self::MARGEM); $x <= $x1 + self::MARGEM; $x++) {
                for ($z = (int) floor($z0 - self::MARGEM); $z <= $z1 + self::MARGEM; $z++) $this->celulas[$x * 1000 + $z][] = $i;
            }
        }
    }

    public function abre(string $porta): void { $this->aberta[$this->m['portas'][$porta]['caixa']] = true; $this->livre = []; }

    public function fecha(string $porta): void { unset($this->aberta[$this->m['portas'][$porta]['caixa']]); $this->livre = []; }

    private function base(float $z): float { return $z < -.3 ? $this->m['PB'] : 0.; }

    public function terreno(float $x, float $z): float
    {
        $e = $this->m['ESC']; $pb = $this->m['PB'];
        if ($z < -.3 && $z > $e['z1'] && $x > $e['x0'] && $x < $e['x1']) return $z > $e['z0'] ? 0. : ($z - $e['z0']) * $pb / ($e['z1'] - $e['z0']);
        return $z < -.3 ? $pb : ($x < 0 ? $this->m['PISO2'] : 0.);
    }

    public function bloqueia(float $x, float $y, float $z, float $r, float $h, float $degrau): bool
    {
        foreach ($this->celulas[(int) floor($x) * 1000 + (int) floor($z)] ?? [] as $i) {
            $c = $this->cx[$i];
            if ($x > $c[0] - $r && $x < $c[1] + $r && $z > $c[2] - $r && $z < $c[3] + $r && $c[5] > $y + $degrau && $c[4] < $y + $h && !isset($this->aberta[$i])) return true;
        }
        return false;
    }

    public function chao(float $x, float $y, float $z, float $r, float $degrau): float
    {
        $g = $this->base($z);
        foreach ($this->celulas[(int) floor($x) * 1000 + (int) floor($z)] ?? [] as $i) {
            $c = $this->cx[$i];
            if ($c[5] > $g && $c[5] <= $y + $degrau + .01 && $x > $c[0] - $r && $x < $c[1] + $r && $z > $c[2] - $r && $z < $c[3] + $r && !isset($this->aberta[$i])) $g = $c[5];
        }
        return $g;
    }

    public function anda(Bicho $o, float $dx, float $dz, float $r, float $h, float $degrau = .4): bool
    {
        $ok = true;
        if (!$this->bloqueia($o->x + $dx, $o->y, $o->z, $r, $h, $degrau)) $o->x += $dx; else $ok = false;
        if (!$this->bloqueia($o->x, $o->y, $o->z + $dz, $r, $h, $degrau)) $o->z += $dz; else $ok = false;
        return $ok;
    }

    /** Há linha de visão entre os dois pontos? */
    public function ve(float $ax, float $ay, float $az, float $bx, float $by, float $bz): bool
    {
        $dx = $bx - $ax; $dy = $by - $ay; $dz = $bz - $az;
        $nx = min($ax, $bx); $mx = max($ax, $bx); $nz = min($az, $bz); $mz = max($az, $bz); $ny = min($ay, $by); $my = max($ay, $by);
        foreach ($this->cx as $i => $c) {
            if ($c[1] < $nx || $c[0] > $mx || $c[3] < $nz || $c[2] > $mz || $c[5] < $ny || $c[4] > $my || isset($this->aberta[$i])) continue;
            $a = 0.; $b = 1.;
            if (abs($dx) > 1e-7) { $t = ($c[0] - $ax) / $dx; $u = ($c[1] - $ax) / $dx; $a = max($a, min($t, $u)); $b = min($b, max($t, $u)); }
            if (abs($dz) > 1e-7) { $t = ($c[2] - $az) / $dz; $u = ($c[3] - $az) / $dz; $a = max($a, min($t, $u)); $b = min($b, max($t, $u)); }
            if (abs($dy) > 1e-7) { $t = ($c[4] - $ay) / $dy; $u = ($c[5] - $ay) / $dy; $a = max($a, min($t, $u)); $b = min($b, max($t, $u)); }
            if ($a <= $b) return false;
        }
        return true;
    }

    private function cel(float $x, float $z): int
    {
        $g = $this->m['grade'];
        return max(0, min($g['GH'] - 1, (int) floor(($z - $g['GZ']) / $g['CEL']))) * $g['GW'] + max(0, min($g['GW'] - 1, (int) floor(($x - $g['GX']) / $g['CEL'])));
    }

    private function calculaLivre(bool $ar): array
    {
        ['GX' => $gx, 'GZ' => $gz, 'CEL' => $k, 'GW' => $w, 'GH' => $h] = $this->m['grade'];
        $liv = array_fill(0, $w * $h, true); $q = .22;
        for ($i = 0; $i < $w; $i++) { $liv[$i] = $liv[($h - 1) * $w + $i] = false; } // moldura: dispensa testar as bordas
        for ($j = 0; $j < $h; $j++) { $liv[$j * $w] = $liv[$j * $w + $w - 1] = false; }
        foreach ($this->cx as $n => $c) {
            $p = $this->base(($c[2] + $c[3]) / 2);
            if ($c[6] || isset($this->aberta[$n]) || $c[5] - $p < ($ar ? 1.8 : .5) || $c[4] - $p > 1.6) continue;
            for ($j = max(0, (int) ceil(($c[2] - $q - $gz) / $k - .5)), $jm = min($h - 1, ($c[3] + $q - $gz) / $k - .5); $j <= $jm; $j++)
                for ($i = max(0, (int) ceil(($c[0] - $q - $gx) / $k - .5)), $im = min($w - 1, ($c[1] + $q - $gx) / $k - .5); $i <= $im; $i++) $liv[$j * $w + $i] = false;
        }
        return $liv;
    }

    /** Distância de cada célula até o jogador mais próximo: uma busca só serve para todos os monstros. */
    public function calculaCampo(array $pontos): void
    {
        $this->livre = $this->livre ?: [$this->calculaLivre(false), $this->calculaLivre(true)];
        $w = $this->m['grade']['GW'];
        foreach ($this->livre as $k => $liv) {
            $f = []; $q = [];
            foreach ($pontos as [$x, $z]) { $s = $this->cel($x, $z); if (!isset($f[$s])) { $f[$s] = 0; $q[] = $s; } }
            for ($i = 0; isset($q[$i]); $i++) {
                $n = $q[$i]; $d = $f[$n] + 1;
                foreach ([$n + 1, $n - 1, $n + $w, $n - $w] as $v) if (!isset($f[$v]) && ($liv[$v] ?? false)) { $f[$v] = $d; $q[] = $v; }
            }
            if ($k) $this->ar = $f; else $this->chao = $f;
        }
    }

    /** @return array{float,float}|null direção do próximo passo até o jogador mais próximo */
    public function rumo(float $x, float $z, bool $voa): ?array
    {
        $f = $voa ? $this->ar : $this->chao; $g = $this->m['grade']; $w = $g['GW'];
        $n = $this->cel($x, $z); $melhor = $f[$n] ?? 9999; $bx = $bz = 0;
        foreach ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as [$dx, $dz]) {
            $v = $f[$n + $dx + $dz * $w] ?? 9999;
            if ($v < $melhor && (!$dx || !$dz || (isset($f[$n + $dx]) && isset($f[$n + $dz * $w])))) { $melhor = $v; $bx = $dx; $bz = $dz; }
        }
        if (!$bx && !$bz) return null;
        $cx = $g['GX'] + ($n % $w + $bx + .5) * $g['CEL'] - $x; $cz = $g['GZ'] + (intdiv($n, $w) + $bz + .5) * $g['CEL'] - $z; $d = hypot($cx, $cz) ?: 1;
        return [$cx / $d, $cz / $d];
    }
}
