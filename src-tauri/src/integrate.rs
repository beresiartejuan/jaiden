//! Integración numérica definida (`nintegrate(...)`).
//!
//! Gauss–Kronrod G7-K15 adaptativo con subdivisión global guiada por el error
//! (cola de prioridad). Los intervalos infinitos se transforman a [0, 1) o (-1, 1).

use crate::expr;
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use std::collections::{BinaryHeap, HashMap};

const ABS_TOL: f64 = 1e-12;
const REL_TOL: f64 = 1e-10;
const MAX_SUBDIVISIONS: usize = 2000;

/// Extremo de integración: número JSON o la cadena "inf" / "-inf".
#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum Bound {
    Num(f64),
    Text(String),
}

impl Bound {
    fn to_f64(&self) -> Result<f64, String> {
        match self {
            Bound::Num(v) if v.is_nan() => {
                Err("Los límites de integración no pueden ser NaN".into())
            }
            Bound::Num(v) => Ok(*v),
            Bound::Text(s) => match s.trim().to_ascii_lowercase().as_str() {
                "inf" | "+inf" | "infinity" | "+infinity" | "∞" | "+∞" => Ok(f64::INFINITY),
                "-inf" | "-infinity" | "-∞" => Ok(f64::NEG_INFINITY),
                other => other
                    .parse::<f64>()
                    .ok()
                    .filter(|v| !v.is_nan())
                    .ok_or_else(|| format!("Límite de integración inválido '{s}'")),
            },
        }
    }
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct IntegrateResult {
    pub value: f64,
    pub error_estimate: f64,
}

// Nodos y pesos de Kronrod de 15 puntos (QUADPACK); los de índice impar son los nodos de Gauss de 7.
const XGK: [f64; 8] = [
    0.991_455_371_120_812_6,
    0.949_107_912_342_758_5,
    0.864_864_423_359_769_1,
    0.741_531_185_599_394_4,
    0.586_087_235_467_691_1,
    0.405_845_151_377_397_2,
    0.207_784_955_007_898_47,
    0.0,
];
const WGK: [f64; 8] = [
    0.022_935_322_010_529_225,
    0.063_092_092_629_978_55,
    0.104_790_010_322_250_18,
    0.140_653_259_715_525_92,
    0.169_004_726_639_267_9,
    0.190_350_578_064_785_4,
    0.204_432_940_075_298_9,
    0.209_482_141_084_727_83,
];
const WG: [f64; 4] = [
    0.129_484_966_168_869_7,
    0.279_705_391_489_276_7,
    0.381_830_050_505_118_9,
    0.417_959_183_673_469_4,
];

/// Un único paso G7-K15 sobre [a, b]. Devuelve (integral, error) o Err(x) si f no es finita en x.
fn gk15<F: FnMut(f64) -> f64>(f: &mut F, a: f64, b: f64) -> Result<(f64, f64), f64> {
    let c = 0.5 * (a + b);
    let h = 0.5 * (b - a);
    let fc = f(c);
    if !fc.is_finite() {
        return Err(c);
    }
    let mut resk = fc * WGK[7];
    let mut resg = fc * WG[3];
    let mut resabs = resk.abs();
    let mut fv1 = [0.0; 7];
    let mut fv2 = [0.0; 7];
    for j in 0..7 {
        let dx = h * XGK[j];
        let (x1, x2) = (c - dx, c + dx);
        let (f1, f2) = (f(x1), f(x2));
        if !f1.is_finite() {
            return Err(x1);
        }
        if !f2.is_finite() {
            return Err(x2);
        }
        fv1[j] = f1;
        fv2[j] = f2;
        resk += WGK[j] * (f1 + f2);
        resabs += WGK[j] * (f1.abs() + f2.abs());
        if j % 2 == 1 {
            resg += WG[j / 2] * (f1 + f2);
        }
    }
    let reskh = resk * 0.5;
    let mut resasc = WGK[7] * (fc - reskh).abs();
    for j in 0..7 {
        resasc += WGK[j] * ((fv1[j] - reskh).abs() + (fv2[j] - reskh).abs());
    }
    let result = resk * h;
    resabs *= h.abs();
    resasc *= h.abs();
    let mut err = ((resk - resg) * h).abs();
    if resasc != 0.0 && err != 0.0 {
        err = resasc * (1.0f64).min((200.0 * err / resasc).powf(1.5));
    }
    if resabs > f64::MIN_POSITIVE / (50.0 * f64::EPSILON) {
        err = err.max(50.0 * f64::EPSILON * resabs);
    }
    Ok((result, err))
}

struct Interval {
    a: f64,
    b: f64,
    value: f64,
    err: f64,
}

impl PartialEq for Interval {
    fn eq(&self, o: &Self) -> bool {
        self.err.total_cmp(&o.err) == Ordering::Equal
    }
}
impl Eq for Interval {}
impl PartialOrd for Interval {
    fn partial_cmp(&self, o: &Self) -> Option<Ordering> {
        Some(self.cmp(o))
    }
}
impl Ord for Interval {
    fn cmp(&self, o: &Self) -> Ordering {
        self.err.total_cmp(&o.err)
    }
}

/// Integra `f` sobre [a, b] (finito, a < b) con subdivisión global adaptativa.
fn adaptive<F: FnMut(f64) -> f64>(f: &mut F, a: f64, b: f64) -> Result<IntegrateResult, String> {
    let bad = |x: f64| format!("La función no está definida o no es finita en x = {x}");
    let (v, e) = gk15(f, a, b).map_err(bad)?;
    let mut heap = BinaryHeap::new();
    heap.push(Interval {
        a,
        b,
        value: v,
        err: e,
    });
    let mut total = v;
    let mut total_err = e;
    let mut subdivisions = 0;
    let mut capped = false;
    while total_err > ABS_TOL.max(REL_TOL * total.abs()) {
        if subdivisions >= MAX_SUBDIVISIONS {
            capped = true;
            break;
        }
        let worst = heap.pop().expect("el montículo nunca queda vacío");
        let m = 0.5 * (worst.a + worst.b);
        if m <= worst.a || m >= worst.b {
            // Intervalo agotado en precisión de máquina: no se puede subdividir más.
            heap.push(Interval { err: 0.0, ..worst });
            total_err = heap.iter().map(|i| i.err).sum();
            if total_err <= ABS_TOL.max(REL_TOL * total.abs()) {
                break;
            }
            // Si lo que queda es subdividible, seguirá con el siguiente peor; si no, terminamos.
            if heap.peek().is_some_and(|i| i.err == 0.0) {
                break;
            }
            continue;
        }
        let (v1, e1) = gk15(f, worst.a, m).map_err(bad)?;
        let (v2, e2) = gk15(f, m, worst.b).map_err(bad)?;
        heap.push(Interval {
            a: worst.a,
            b: m,
            value: v1,
            err: e1,
        });
        heap.push(Interval {
            a: m,
            b: worst.b,
            value: v2,
            err: e2,
        });
        subdivisions += 1;
        // Resumar evita la deriva de errores de redondeo acumulados.
        total = heap.iter().map(|i| i.value).sum();
        total_err = heap.iter().map(|i| i.err).sum();
    }
    if !total.is_finite() || !total_err.is_finite() {
        return Err("La integral no converge (resultado no finito)".into());
    }
    if capped && total_err > total.abs().max(1e-300) {
        return Err(format!(
            "La integral no converge (error estimado {total_err:.3e} tras {MAX_SUBDIVISIONS} subdivisiones)"
        ));
    }
    Ok(IntegrateResult {
        value: total,
        error_estimate: total_err,
    })
}

/// Integra la función `f` entre a y b (admite ±infinito, a > b y a == b).
pub fn integrate_fn<F: FnMut(f64) -> f64>(
    mut f: F,
    a: f64,
    b: f64,
) -> Result<IntegrateResult, String> {
    if a == b {
        return Ok(IntegrateResult {
            value: 0.0,
            error_estimate: 0.0,
        });
    }
    if a > b {
        let r = integrate_fn(f, b, a)?;
        return Ok(IntegrateResult {
            value: -r.value,
            error_estimate: r.error_estimate,
        });
    }
    match (a.is_infinite(), b.is_infinite()) {
        (false, false) => adaptive(&mut f, a, b),
        (false, true) => {
            // x = a + t/(1-t), dx = dt/(1-t)^2, t en [0, 1)
            adaptive(
                &mut |t: f64| {
                    let u = 1.0 - t;
                    f(a + t / u) / (u * u)
                },
                0.0,
                1.0,
            )
        }
        (true, false) => {
            // x = b - t/(1-t)
            adaptive(
                &mut |t: f64| {
                    let u = 1.0 - t;
                    f(b - t / u) / (u * u)
                },
                0.0,
                1.0,
            )
        }
        (true, true) => {
            // x = t/(1-t^2), dx = (1+t^2)/(1-t^2)^2 dt, t en (-1, 1)
            adaptive(
                &mut |t: f64| {
                    let u = 1.0 - t * t;
                    let y = f(t / u);
                    if y == 0.0 {
                        0.0
                    } else {
                        y * (1.0 + t * t) / (u * u)
                    }
                },
                -1.0,
                1.0,
            )
        }
    }
}

pub fn integrate(
    expr_src: &str,
    var: &str,
    a: &Bound,
    b: &Bound,
    vars: &HashMap<String, f64>,
) -> Result<IntegrateResult, String> {
    let (a, b) = (a.to_f64()?, b.to_f64()?);
    let prog = expr::compile(expr_src, var, vars)?;
    let mut ev = prog.evaluator();
    integrate_fn(|x| ev.eval(x), a, b)
}

#[tauri::command]
pub async fn integrate_numeric(
    expr: String,
    var: String,
    a: Bound,
    b: Bound,
    vars: HashMap<String, f64>,
) -> Result<IntegrateResult, String> {
    integrate(&expr, &var, &a, &b, &vars)
}

#[cfg(test)]
mod tests {
    use super::*;
    const EXPECTED_BITS: [(u64, u64); 4] = [
        (4599676419421066580, 4391197286670707370),
        (4611686018427387904, 4402550110731370496),
        (4610661241675116394, 4458926441125139050),
        (4611686018427354036, 4460016670495498295),
    ];
    use std::f64::consts::PI;

    fn int(e: &str, a: Bound, b: Bound) -> IntegrateResult {
        integrate(e, "x", &a, &b, &HashMap::new()).unwrap()
    }
    fn n(v: f64) -> Bound {
        Bound::Num(v)
    }
    fn s(v: &str) -> Bound {
        Bound::Text(v.into())
    }

    #[test]
    fn characterisation_exact_bits() {
        let cases = [
            ("x^2", n(0.0), n(1.0)),
            ("sin(x)", n(0.0), n(PI)),
            ("e^(-x^2)", s("-inf"), s("inf")),
            ("1/sqrt(x)", n(0.0), n(1.0)),
        ];
        let got: Vec<(u64, u64)> = cases
            .into_iter()
            .map(|(e, a, b)| {
                let r = int(e, a, b);
                (r.value.to_bits(), r.error_estimate.to_bits())
            })
            .collect();
        eprintln!("{got:?}");
        assert_eq!(got, EXPECTED_BITS);
    }

    #[test]
    fn polynomial() {
        let r = int("x^2", n(0.0), n(1.0));
        assert!((r.value - 1.0 / 3.0).abs() < 1e-14);
        assert!(r.error_estimate < 1e-10);
    }

    #[test]
    fn sine() {
        let r = int("sin(x)", n(0.0), n(PI));
        assert!((r.value - 2.0).abs() < 1e-12);
    }

    #[test]
    fn gaussian_full_line() {
        let r = int("e^(-x^2)", s("-inf"), s("inf"));
        assert!((r.value - PI.sqrt()).abs() < 1e-9, "{}", r.value);
    }

    #[test]
    fn half_infinite() {
        let r = int("1/x^2", n(1.0), s("inf"));
        assert!((r.value - 1.0).abs() < 1e-9, "{}", r.value);
        let r = int("e^x", s("-inf"), n(0.0));
        assert!((r.value - 1.0).abs() < 1e-9);
        let r = int("e^-x", n(0.0), s("inf"));
        assert!((r.value - 1.0).abs() < 1e-9);
    }

    #[test]
    fn endpoint_singularity() {
        let r = int("1/sqrt(x)", n(0.0), n(1.0));
        assert!((r.value - 2.0).abs() < 1e-7, "{}", r.value);
        let r = int("log(x)", n(0.0), n(1.0));
        assert!((r.value + 1.0).abs() < 1e-8, "{}", r.value);
    }

    #[test]
    fn reversed_and_equal_bounds() {
        let r = int("x^2", n(1.0), n(0.0));
        assert!((r.value + 1.0 / 3.0).abs() < 1e-14);
        assert_eq!(int("x^2", n(2.0), n(2.0)).value, 0.0);
        let r = int("e^(-x^2)", s("inf"), s("-inf"));
        assert!((r.value + PI.sqrt()).abs() < 1e-9);
    }

    #[test]
    fn oscillatory_and_vars() {
        let mut vars = HashMap::new();
        vars.insert("k".to_string(), 5.0);
        let r = integrate("sin(k*x)^2", "x", &n(0.0), &n(PI), &vars).unwrap();
        assert!((r.value - PI / 2.0).abs() < 1e-12);
    }

    #[test]
    fn peaked_function() {
        // Lorentziana estrecha: requiere subdivisión.
        let r = int("1/(1+10000*x^2)", n(-1.0), n(1.0));
        let exact = 2.0 * 100f64.atan() / 100.0;
        assert!((r.value - exact).abs() < 1e-9);
    }

    #[test]
    fn divergent_is_error() {
        assert!(integrate("1/x", "x", &n(1.0), &s("inf"), &HashMap::new()).is_err());
        assert!(integrate("1/x", "x", &n(-1.0), &n(1.0), &HashMap::new()).is_err());
        assert!(integrate("x", "x", &n(0.0), &s("inf"), &HashMap::new()).is_err());
    }

    #[test]
    fn non_finite_function_is_error() {
        let e = integrate("log(x)", "x", &n(-1.0), &n(1.0), &HashMap::new()).unwrap_err();
        assert!(e.contains("no es finita"), "{e}");
    }

    #[test]
    fn bound_parsing() {
        let b: Bound = serde_json::from_str("1.5").unwrap();
        assert_eq!(b.to_f64().unwrap(), 1.5);
        let b: Bound = serde_json::from_str("\"inf\"").unwrap();
        assert_eq!(b.to_f64().unwrap(), f64::INFINITY);
        let b: Bound = serde_json::from_str("\"-inf\"").unwrap();
        assert_eq!(b.to_f64().unwrap(), f64::NEG_INFINITY);
        let b: Bound = serde_json::from_str("\"foo\"").unwrap();
        assert!(b.to_f64().is_err());
        let b: Bound = serde_json::from_str("3").unwrap();
        assert_eq!(b.to_f64().unwrap(), 3.0);
    }

    #[test]
    fn result_serializes_camel_case() {
        let s = serde_json::to_string(&IntegrateResult {
            value: 1.0,
            error_estimate: 2.0,
        })
        .unwrap();
        assert_eq!(s, r#"{"value":1.0,"errorEstimate":2.0}"#);
    }

    #[test]
    fn syntax_error_propagates() {
        assert!(integrate("x +", "x", &n(0.0), &n(1.0), &HashMap::new()).is_err());
    }
}
