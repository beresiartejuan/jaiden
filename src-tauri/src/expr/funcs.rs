//! Funciones matemáticas disponibles en el evaluador.
use std::f64::consts::PI;

pub type F1 = fn(f64) -> f64;
pub type F2 = fn(f64, f64) -> f64;

pub enum Func {
    One(F1),
    Two(F2),
}

/// Busca una función por nombre. Devuelve `None` si no existe.
pub fn lookup(name: &str) -> Option<Func> {
    use Func::{One, Two};
    Some(match name {
        "sin" => One(f64::sin),
        "cos" => One(f64::cos),
        "tan" => One(f64::tan),
        "sec" => One(|x| 1.0 / x.cos()),
        "csc" => One(|x| 1.0 / x.sin()),
        "cot" => One(|x| 1.0 / x.tan()),
        "asin" => One(f64::asin),
        "acos" => One(f64::acos),
        "atan" => One(f64::atan),
        "asec" => One(|x| (1.0 / x).acos()),
        "acsc" => One(|x| (1.0 / x).asin()),
        "acot" => One(|x| (1.0 / x).atan()),
        "sinh" => One(f64::sinh),
        "cosh" => One(f64::cosh),
        "tanh" => One(f64::tanh),
        "sech" => One(|x| 1.0 / x.cosh()),
        "csch" => One(|x| 1.0 / x.sinh()),
        "coth" => One(|x| 1.0 / x.tanh()),
        "asinh" => One(f64::asinh),
        "acosh" => One(f64::acosh),
        "atanh" => One(f64::atanh),
        "exp" => One(f64::exp),
        "log" | "ln" => One(f64::ln),
        "log10" => One(f64::log10),
        "log2" => One(f64::log2),
        "sqrt" => One(f64::sqrt),
        "cbrt" => One(f64::cbrt),
        "abs" => One(f64::abs),
        "floor" => One(f64::floor),
        "ceil" => One(f64::ceil),
        "trunc" => One(f64::trunc),
        "round" => One(f64::round),
        "sign" | "sgn" => One(sign),
        "fact" | "factorial" => One(factorial),
        "gamma" => One(gamma),
        "erf" => One(erf),
        "erfc" => One(erfc),
        "sinc" => One(|x| if x == 0.0 { 1.0 } else { x.sin() / x }),
        "atan2" => Two(f64::atan2),
        "min" => Two(|a, b| {
            if a.is_nan() || b.is_nan() {
                f64::NAN
            } else {
                a.min(b)
            }
        }),
        "max" => Two(|a, b| {
            if a.is_nan() || b.is_nan() {
                f64::NAN
            } else {
                a.max(b)
            }
        }),
        "mod" => Two(|a, b| a % b),
        "pow" => Two(f64::powf),
        // `round(x, n)` (Nerdamer emite `round(x, 0)`).
        "round2" => Two(|x, n| {
            let s = 10f64.powf(n);
            (x * s).round() / s
        }),
        _ => return None,
    })
}

pub fn sign(x: f64) -> f64 {
    if x.is_nan() {
        f64::NAN
    } else if x > 0.0 {
        1.0
    } else if x < 0.0 {
        -1.0
    } else {
        0.0
    }
}

/// Gamma de Euler (Lanczos, g = 7, n = 9) con reflexión para x < 0.5.
pub fn gamma(x: f64) -> f64 {
    const G: f64 = 7.0;
    const C: [f64; 9] = [
        0.999_999_999_999_809_9,
        676.520_368_121_885_1,
        -1_259.139_216_722_402_8,
        771.323_428_777_653_1,
        -176.615_029_162_140_6,
        12.507_343_278_686_905,
        -0.138_571_095_265_720_12,
        9.984_369_578_019_572e-6,
        1.505_632_735_149_311_6e-7,
    ];
    if x.is_nan() {
        return f64::NAN;
    }
    if x == x.floor() {
        if x <= 0.0 {
            return f64::NAN;
        }
        if x <= 171.0 {
            let mut r = 1.0;
            let mut k = 2.0;
            while k < x {
                r *= k;
                k += 1.0;
            }
            return r;
        }
        return f64::INFINITY;
    }
    if x < 0.5 {
        return PI / ((PI * x).sin() * gamma(1.0 - x));
    }
    let x = x - 1.0;
    let mut a = C[0];
    let t = x + G + 0.5;
    for (i, c) in C.iter().enumerate().skip(1) {
        a += c / (x + i as f64);
    }
    (2.0 * PI).sqrt() * t.powf(x + 0.5) * (-t).exp() * a
}

pub fn factorial(x: f64) -> f64 {
    gamma(x + 1.0)
}

/// Función de error. Serie sin cancelación para |x| < 3, fracción continua después.
pub fn erf(x: f64) -> f64 {
    if x.is_nan() {
        return f64::NAN;
    }
    let a = x.abs();
    let r = if a < 3.0 {
        // erf(x) = 2/sqrt(pi) * exp(-x^2) * sum 2^n x^(2n+1) / (2n+1)!!
        let mut term = a;
        let mut sum = a;
        let mut n = 0.0;
        while term > sum * 1e-17 {
            n += 1.0;
            term *= 2.0 * a * a / (2.0 * n + 1.0);
            sum += term;
        }
        2.0 / PI.sqrt() * (-a * a).exp() * sum
    } else {
        1.0 - erfc_cf(a)
    };
    if x < 0.0 { -r } else { r }
}

pub fn erfc(x: f64) -> f64 {
    if x.is_nan() {
        f64::NAN
    } else if x >= 3.0 {
        erfc_cf(x)
    } else if x <= -3.0 {
        2.0 - erfc_cf(-x)
    } else {
        1.0 - erf(x)
    }
}

/// erfc(x) para x >= 3 por fracción continua.
fn erfc_cf(x: f64) -> f64 {
    if x > 27.0 {
        return 0.0;
    }
    let mut k = x;
    for n in (1..=80).rev() {
        k = x + (n as f64 / 2.0) / k;
    }
    (-x * x).exp() / (PI.sqrt() * k)
}
