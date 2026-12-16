//! Muestreo de funciones para los gráficos 2D (`plot(...)`).
//!
//! Malla uniforme + refinamiento adaptativo (curvatura, saltos, bordes del dominio) y
//! detección de asíntotas/discontinuidades: entre dos puntos consecutivos se inserta un
//! `None` para que el frontend corte la línea.

use crate::expr;
use serde::Serialize;
use std::collections::HashMap;

#[derive(Debug, Serialize)]
pub struct SampleResult {
    pub xs: Vec<f64>,
    pub ys: Vec<Option<f64>>,
}

const MAX_DEPTH: u8 = 40;
/// Ángulo (rad, en coordenadas normalizadas de pantalla) a partir del cual se refina.
const BEND_THRESHOLD: f64 = 0.1;
/// Cortes más cercanos que esta fracción del ancho se fusionan (redondeo cerca de un polo).
const NEAR_BREAK_FRACTION: f64 = 1e-5;
const MAX_SAMPLES: usize = 100_000;

#[derive(Clone, Copy)]
struct Pt {
    x: f64,
    y: f64, // NaN si no es finito
    /// Profundidad de refinamiento del segmento que empieza en este punto.
    depth: u8,
}

fn finite(y: f64) -> bool {
    y.is_finite()
}

/// Rango visible estimado con percentiles 5–95 de los valores finitos.
fn robust_span(ys: impl Iterator<Item = f64>) -> f64 {
    let mut v: Vec<f64> = ys.filter(|y| y.is_finite()).collect();
    if v.is_empty() {
        return 1.0;
    }
    v.sort_by(|a, b| a.total_cmp(b));
    let at = |q: f64| v[((v.len() - 1) as f64 * q).round() as usize];
    let span = at(0.95) - at(0.05);
    if span > 0.0 && span.is_finite() {
        span
    } else {
        // Casi constante o muy concentrada: usar el rango completo, o 1 como último recurso.
        let full = v[v.len() - 1] - v[0];
        if full > 0.0 && full.is_finite() {
            full
        } else {
            1.0
        }
    }
}

pub fn sample(
    expr_src: &str,
    var: &str,
    x_min: f64,
    x_max: f64,
    samples: usize,
    vars: &HashMap<String, f64>,
) -> Result<SampleResult, String> {
    if !(2..=MAX_SAMPLES).contains(&samples) {
        return Err("El número de muestras debe estar entre 2 y 100000".into());
    }
    if !x_min.is_finite() || !x_max.is_finite() {
        return Err("Los límites del gráfico deben ser números finitos".into());
    }
    if x_min >= x_max {
        return Err("El mínimo del rango debe ser menor que el máximo".into());
    }
    let prog = expr::compile(expr_src, var, vars)?;
    let mut ev = prog.evaluator();
    let mut f = |x: f64| {
        let y = ev.eval(x);
        if y.is_finite() { y } else { f64::NAN }
    };

    let width = x_max - x_min;
    let mut pts: Vec<Pt> = (0..samples)
        .map(|i| {
            let x = if i == samples - 1 {
                x_max
            } else {
                x_min + width * (i as f64 / (samples - 1) as f64)
            };
            Pt {
                x,
                y: f(x),
                depth: 0,
            }
        })
        .collect();

    let span = robust_span(pts.iter().map(|p| p.y));
    let cap = samples.saturating_mul(4).max(samples);

    // --- Refinamiento adaptativo ---
    let norm_x = |dx: f64| dx / width;
    let norm_y = |dy: f64| dy / span;
    for _pass in 0..MAX_DEPTH {
        if pts.len() >= cap {
            break;
        }
        // (puntuación, índice del segmento)
        let mut cand: Vec<(f64, usize)> = Vec::new();
        let n = pts.len();
        let angle_at = |i: usize| -> f64 {
            // Giro en el vértice i (1..n-1) entre direcciones normalizadas.
            let (a, b, c) = (pts[i - 1], pts[i], pts[i + 1]);
            if !(finite(a.y) && finite(b.y) && finite(c.y)) {
                return 0.0;
            }
            let (ux, uy) = (norm_x(b.x - a.x), norm_y(b.y - a.y));
            let (vx, vy) = (norm_x(c.x - b.x), norm_y(c.y - b.y));
            let cross = ux * vy - uy * vx;
            let dot = ux * vx + uy * vy;
            cross.atan2(dot).abs()
        };
        for i in 0..n - 1 {
            let (a, b) = (pts[i], pts[i + 1]);
            if a.depth >= MAX_DEPTH || b.x - a.x <= f64::EPSILON * (a.x.abs() + b.x.abs()) {
                continue;
            }
            let score = if finite(a.y) != finite(b.y) {
                // Borde del dominio: acercarse a la frontera.
                10.0
            } else if finite(a.y) {
                let mut s = 0.0f64;
                if i > 0 {
                    s = s.max(angle_at(i));
                }
                if i + 2 < n {
                    s = s.max(angle_at(i + 1));
                }
                if s < BEND_THRESHOLD {
                    continue;
                }
                s
            } else {
                continue;
            };
            cand.push((score, i));
        }
        if cand.is_empty() {
            break;
        }
        let budget = cap - pts.len();
        if cand.len() > budget {
            cand.sort_by(|a, b| b.0.total_cmp(&a.0));
            cand.truncate(budget);
        }
        cand.sort_by_key(|c| c.1);
        let mut out = Vec::with_capacity(pts.len() + cand.len());
        let mut ci = 0;
        for i in 0..n {
            let mut p = pts[i];
            if ci < cand.len() && cand[ci].1 == i {
                let q = pts[i + 1];
                p.depth += 1;
                out.push(p);
                let mx = 0.5 * (p.x + q.x);
                out.push(Pt {
                    x: mx,
                    y: f(mx),
                    depth: p.depth,
                });
                ci += 1;
            } else {
                out.push(p);
            }
        }
        pts = out;
    }

    // --- Salida con cortes en discontinuidades ---
    let mut xs = Vec::with_capacity(pts.len() + 16);
    let mut ys: Vec<Option<f64>> = Vec::with_capacity(pts.len() + 16);
    let mut last_break: Option<usize> = None;
    for (i, p) in pts.iter().enumerate() {
        if i > 0 {
            let a = pts[i - 1];
            if finite(a.y) && finite(p.y) {
                let jump = (p.y - a.y).abs();
                let sign_change = (a.y < 0.0) != (p.y < 0.0) && a.y != 0.0 && p.y != 0.0;
                let asymptote = sign_change && jump > 2.0 * span;
                // Salto que no se suaviza al refinar (discontinuidad real).
                let unresolved = (p.x - a.x) < width * 1e-7 && jump > 0.1 * span;
                if (asymptote || unresolved) && last_break.is_none_or(|l| i - l > 4) {
                    last_break = Some(i);
                    xs.push(0.5 * (a.x + p.x));
                    ys.push(None);
                }
            }
        }
        // Colapsar Nones consecutivos.
        if !finite(p.y) && ys.last() == Some(&None) {
            continue;
        }
        xs.push(p.x);
        ys.push(if finite(p.y) { Some(p.y) } else { None });
    }
    // Cerca de un polo el redondeo hace oscilar el signo: fusionar cortes casi coincidentes.
    let mut last_none_x = f64::NEG_INFINITY;
    let (mut fx, mut fy) = (Vec::with_capacity(xs.len()), Vec::with_capacity(ys.len()));
    for (x, y) in xs.into_iter().zip(ys) {
        if y.is_none() {
            if x - last_none_x < width * NEAR_BREAK_FRACTION {
                continue;
            }
            last_none_x = x;
        }
        fx.push(x);
        fy.push(y);
    }
    let (xs, ys) = (fx, fy);
    Ok(SampleResult { xs, ys })
}

#[tauri::command]
pub async fn sample_function(
    expr: String,
    var: String,
    x_min: f64,
    x_max: f64,
    samples: usize,
    vars: HashMap<String, f64>,
) -> Result<SampleResult, String> {
    sample(&expr, &var, x_min, x_max, samples, &vars)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(target_os = "linux")]
    const EXPECTED_DIGESTS: [(usize, u64); 6] = [
        (644, 6883152792526352039),
        (1726, 11708479496987360374),
        (180, 13383086822927389592),
        (27, 3488874776077938210),
        (240, 4561573870387248332),
        (238, 6416763141180360511),
    ];
    use std::f64::consts::PI;

    fn run(e: &str, a: f64, b: f64, n: usize) -> SampleResult {
        sample(e, "x", a, b, n, &HashMap::new()).unwrap()
    }
    fn breaks_near(r: &SampleResult, x0: f64, tol: f64) -> bool {
        r.xs.iter()
            .zip(&r.ys)
            .any(|(x, y)| y.is_none() && (x - x0).abs() < tol)
    }

    #[test]
    fn sin_has_no_breaks() {
        let r = run("sin(x)", -10.0, 10.0, 500);
        assert!(r.ys.iter().all(|y| y.is_some()));
        assert_eq!(r.xs[0], -10.0);
        assert_eq!(*r.xs.last().unwrap(), 10.0);
        assert_eq!(r.xs.len(), r.ys.len());
        assert!(r.xs.windows(2).all(|w| w[0] < w[1]));
        assert!(r.xs.len() <= 4 * 500);
    }

    #[test]
    fn tan_breaks_at_half_pi() {
        let r = run("tan(x)", 0.0, 3.0, 200);
        assert!(
            breaks_near(&r, PI / 2.0, 0.02),
            "{:?}",
            r.ys.iter().filter(|y| y.is_none()).count()
        );
        // Solo un corte.
        assert_eq!(r.ys.iter().filter(|y| y.is_none()).count(), 1);
    }

    #[test]
    fn tan_wide_range_multiple_breaks() {
        let r = run("tan(x)", -10.0, 10.0, 1000);
        for k in -3..=3 {
            let x0 = PI / 2.0 + PI * k as f64;
            if x0.abs() < 10.0 {
                assert!(breaks_near(&r, x0, 0.05), "sin corte en {x0}");
            }
        }
    }

    #[test]
    fn reciprocal_breaks_at_zero() {
        // Malla que no cae exactamente en 0.
        let r = run("x^-1", -1.0, 2.0, 100);
        assert!(breaks_near(&r, 0.0, 0.05));
        // Malla simétrica que sí cae en 0 (1/0 = inf -> None).
        let r = run("1/x", -1.0, 1.0, 101);
        assert!(breaks_near(&r, 0.0, 0.05));
    }

    #[test]
    fn pole_at_one() {
        let r = run("(-1+x)^-1", -3.0, 5.0, 300);
        assert!(breaks_near(&r, 1.0, 0.05));
    }

    #[test]
    fn smooth_steep_function_not_broken() {
        let r = run("x^3", -10.0, 10.0, 200);
        assert!(r.ys.iter().all(|y| y.is_some()));
        let r = run("tanh(50*x)", -1.0, 1.0, 200);
        assert!(r.ys.iter().all(|y| y.is_some()));
        let r = run("e^x", -10.0, 10.0, 200);
        assert!(r.ys.iter().all(|y| y.is_some()));
    }

    #[test]
    fn domain_edge_is_refined() {
        // sqrt(x) solo definida para x >= 0; el primer punto válido debe estar muy cerca de 0.
        let r = run("sqrt(x)", -1.0, 1.0, 50);
        assert!(r.ys[0].is_none());
        let first = r.ys.iter().position(|y| y.is_some()).unwrap();
        assert!(r.xs[first] < 1e-3, "{}", r.xs[first]);
        assert!(r.xs[first] >= 0.0);
    }

    #[test]
    fn fully_undefined_is_all_none() {
        let r = run("log(x)", -5.0, -1.0, 20);
        assert!(r.ys.iter().all(|y| y.is_none()));
    }

    #[test]
    fn refinement_adds_points_on_rough_functions() {
        let r = run("sin(20*x)", 0.0, 10.0, 60);
        assert!(r.xs.len() > 60);
        assert!(r.xs.len() <= 240);
    }

    #[test]
    fn vars_are_bound() {
        let mut vars = HashMap::new();
        vars.insert("a".into(), 2.0);
        let r = sample("a*x", "x", 0.0, 1.0, 3, &vars).unwrap();
        assert_eq!(r.ys, vec![Some(0.0), Some(1.0), Some(2.0)]);
    }

    #[test]
    fn validation() {
        let v = HashMap::new();
        assert!(sample("x", "x", 0.0, 1.0, 1, &v).is_err());
        assert!(sample("x", "x", 0.0, 1.0, 100_001, &v).is_err());
        assert!(sample("x", "x", 1.0, 1.0, 10, &v).is_err());
        assert!(sample("x", "x", 2.0, 1.0, 10, &v).is_err());
        assert!(sample("x", "x", f64::NAN, 1.0, 10, &v).is_err());
        assert!(sample("x", "x", 0.0, f64::INFINITY, 10, &v).is_err());
        assert!(
            sample("y", "x", 0.0, 1.0, 10, &v)
                .unwrap_err()
                .contains("Símbolo desconocido")
        );
        assert!(sample("x", "x", 0.0, 1.0, 2, &v).is_ok());
    }

    /// Huella FNV-1a de los bits exactos de la salida (caracterización: fija el muestreo bit a bit).
    #[cfg(target_os = "linux")]
    fn digest(r: &SampleResult) -> (usize, u64) {
        let mut h: u64 = 0xcbf2_9ce4_8422_2325;
        let mut mix = |v: u64| {
            h ^= v;
            h = h.wrapping_mul(0x0000_0100_0000_01b3);
        };
        for (x, y) in r.xs.iter().zip(&r.ys) {
            mix(x.to_bits());
            mix(y.map_or(u64::MAX, f64::to_bits));
        }
        (r.xs.len(), h)
    }

    // Huella bit a bit: depende de la libm del sistema (sin, tan… difieren en el último bit en
    // Windows), así que solo se comprueba en Linux, donde se registró.
    #[cfg(target_os = "linux")]
    #[test]
    fn characterisation_exact_samples() {
        let got: Vec<_> = [
            ("sin(x)", -10.0, 10.0, 500),
            ("tan(x)", -10.0, 10.0, 1000),
            ("1/x", -1.0, 2.0, 100),
            ("sqrt(x)", -1.0, 1.0, 50),
            ("sin(20*x)", 0.0, 10.0, 60),
            ("tanh(50*x)", -1.0, 1.0, 200),
        ]
        .iter()
        .map(|&(e, a, b, n)| digest(&run(e, a, b, n)))
        .collect();
        eprintln!("{got:?}");
        assert_eq!(got, EXPECTED_DIGESTS);
    }

    #[test]
    #[ignore = "benchmark: cargo test --release bench_ -- --ignored --nocapture"]
    fn bench_plot_sampling() {
        let t = std::time::Instant::now();
        let mut n = 0;
        for _ in 0..200 {
            n += run("sin(20*x)*tan(x)+1/x", -10.0, 10.0, 2000).xs.len();
        }
        eprintln!(
            "plot: 200 x 2000 muestras -> {:?} ({n} puntos)",
            t.elapsed()
        );
    }

    #[test]
    #[ignore = "benchmark: cargo test --release bench_ -- --ignored --nocapture"]
    fn bench_oscillating_zoom() {
        // Ventanas como las que pide el frontend al hacer zoom hacia 0 en plot(sin(1/x), x).
        let mut windows: Vec<(f64, f64)> = Vec::new();
        for s in [10.0, 1.0, 0.1, 1e-3, 1e-6, 1e-9] {
            windows.push((-s, s));
        }
        for (c, s) in [(0.05, 0.01), (1e-3, 1e-4), (1e-5, 1e-7), (3e-7, 1e-9)] {
            windows.push((c - s, c + s));
        }
        for n in [1000usize, 6000] {
            for &(a, b) in &windows {
                let span = b - a;
                let (a, b) = (a - 0.25 * span, b + 0.25 * span);
                let t = std::time::Instant::now();
                let r = run("sin(1/x)", a, b, n);
                let el = t.elapsed();
                let json = serde_json::to_string(&r).unwrap().len();
                eprintln!(
                    "n={n:5} [{a:+.3e}, {b:+.3e}] -> {el:>10.2?}  {:6} puntos  {:7} B json",
                    r.xs.len(),
                    json
                );
            }
        }
    }

    #[test]
    fn json_shape() {
        let r = run("1/x", -1.0, 1.0, 3);
        let s = serde_json::to_string(&r).unwrap();
        assert!(s.contains("\"xs\"") && s.contains("null"));
    }
}
