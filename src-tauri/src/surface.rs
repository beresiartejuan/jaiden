//! Muestreo de superficies z = f(x, y) para `plot3d(...)`: malla regular nx × ny.

use crate::expr;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

const MAX_GRID: usize = 400;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SurfaceArgs {
    pub expr: String,
    pub x_var: String,
    pub y_var: String,
    pub x_min: f64,
    pub x_max: f64,
    pub y_min: f64,
    pub y_max: f64,
    #[serde(default = "default_grid")]
    pub nx: usize,
    #[serde(default = "default_grid")]
    pub ny: usize,
    #[serde(default)]
    pub vars: HashMap<String, f64>,
}

fn default_grid() -> usize {
    80
}

#[derive(Debug, Serialize)]
pub struct SurfaceResult {
    pub xs: Vec<f64>,
    pub ys: Vec<f64>,
    /// Fila por fila (índice `j * nx + i`); `None` si no es finito.
    pub zs: Vec<Option<f64>>,
}

pub fn sample_surface_impl(a: &SurfaceArgs) -> Result<SurfaceResult, String> {
    if !(2..=MAX_GRID).contains(&a.nx) || !(2..=MAX_GRID).contains(&a.ny) {
        return Err(format!(
            "La malla de la superficie debe tener entre 2 y {MAX_GRID} puntos por eje"
        ));
    }
    if ![a.x_min, a.x_max, a.y_min, a.y_max]
        .iter()
        .all(|v| v.is_finite())
    {
        return Err("Los límites del gráfico deben ser números finitos".into());
    }
    if a.x_min >= a.x_max || a.y_min >= a.y_max {
        return Err("El mínimo del rango debe ser menor que el máximo".into());
    }
    if a.x_var == a.y_var {
        return Err("Las variables x e y del gráfico 3D deben ser distintas".into());
    }
    let prog = expr::compile2(&a.expr, &a.x_var, &a.y_var, &a.vars)?;
    let axis = |lo: f64, hi: f64, n: usize| -> Vec<f64> {
        (0..n)
            .map(|i| {
                if i == n - 1 {
                    hi
                } else {
                    lo + (hi - lo) * (i as f64 / (n - 1) as f64)
                }
            })
            .collect()
    };
    let xs = axis(a.x_min, a.x_max, a.nx);
    let ys = axis(a.y_min, a.y_max, a.ny);
    let mut stack = Vec::new();
    let mut zs = Vec::with_capacity(a.nx * a.ny);
    for &y in &ys {
        for &x in &xs {
            let z = prog.eval2(x, y, &mut stack);
            zs.push(z.is_finite().then_some(z));
        }
    }
    Ok(SurfaceResult { xs, ys, zs })
}

#[tauri::command]
pub async fn sample_surface(args: SurfaceArgs) -> Result<SurfaceResult, String> {
    sample_surface_impl(&args)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(target_os = "linux")]
    const EXPECTED_SURFACE_DIGEST: u64 = 14756014463827635910;

    fn args(expr: &str) -> SurfaceArgs {
        SurfaceArgs {
            expr: expr.into(),
            x_var: "x".into(),
            y_var: "y".into(),
            x_min: -1.0,
            x_max: 1.0,
            y_min: 0.0,
            y_max: 2.0,
            nx: 3,
            ny: 5,
            vars: HashMap::new(),
        }
    }

    #[test]
    fn grid_is_row_major() {
        let r = sample_surface_impl(&args("x + 10*y")).unwrap();
        assert_eq!(r.xs, vec![-1.0, 0.0, 1.0]);
        assert_eq!(r.ys, vec![0.0, 0.5, 1.0, 1.5, 2.0]);
        assert_eq!(r.zs.len(), 15);
        // j = 1 (y = 0.5), i = 2 (x = 1)
        assert_eq!(r.zs[3 + 2], Some(6.0));
        assert_eq!(r.zs[0], Some(-1.0));
    }

    #[test]
    fn non_finite_is_none_and_vars_bound() {
        let mut a = args("a/x");
        a.vars.insert("a".into(), 2.0);
        let r = sample_surface_impl(&a).unwrap();
        assert_eq!(r.zs[1], None); // x = 0
        assert_eq!(r.zs[0], Some(-2.0));
    }

    #[test]
    fn swapped_variables() {
        let mut a = args("x - y");
        a.x_var = "y".into();
        a.y_var = "x".into();
        // el primer eje se llama "y" (xs = -1..1) y el segundo "x" (ys = 0..2)
        let r = sample_surface_impl(&a).unwrap();
        assert_eq!(r.zs[0], Some(0.0 - -1.0));
    }

    #[test]
    fn validation() {
        let mut a = args("x");
        a.nx = 1;
        assert!(sample_surface_impl(&a).is_err());
        let mut a = args("x");
        a.ny = 401;
        assert!(sample_surface_impl(&a).unwrap_err().contains("400"));
        let mut a = args("x");
        a.y_min = 5.0;
        assert!(sample_surface_impl(&a).is_err());
        let mut a = args("x");
        a.x_max = f64::INFINITY;
        assert!(sample_surface_impl(&a).is_err());
        let mut a = args("x");
        a.y_var = "x".into();
        assert!(sample_surface_impl(&a).is_err());
        assert!(
            sample_surface_impl(&args("z"))
                .unwrap_err()
                .contains("Símbolo desconocido")
        );
    }

    // Huella bit a bit: depende de la libm del sistema (sin, tan… difieren en el último bit en
    // Windows), así que solo se comprueba en Linux, donde se registró.
    #[cfg(target_os = "linux")]
    #[test]
    fn characterisation_exact_surface() {
        let mut a = args("sin(x)*cos(y)+1/(x-y)");
        a.x_min = -3.0;
        a.x_max = 3.0;
        a.y_min = -2.0;
        a.y_max = 4.0;
        a.nx = 80;
        a.ny = 80;
        let r = sample_surface_impl(&a).unwrap();
        let mut h: u64 = 0xcbf2_9ce4_8422_2325;
        for z in &r.zs {
            h ^= z.map_or(u64::MAX, f64::to_bits);
            h = h.wrapping_mul(0x0000_0100_0000_01b3);
        }
        eprintln!(
            "surface digest {h} nones {}",
            r.zs.iter().filter(|z| z.is_none()).count()
        );
        assert_eq!(h, EXPECTED_SURFACE_DIGEST);
    }

    #[test]
    #[ignore = "benchmark: cargo test --release bench_ -- --ignored --nocapture"]
    fn bench_surface_80x80() {
        let mut a = args("sin(x)*cos(y)+x*y/(1+x^2+y^2)");
        a.nx = 80;
        a.ny = 80;
        let t = std::time::Instant::now();
        for _ in 0..500 {
            sample_surface_impl(&a).unwrap();
        }
        eprintln!("surface: 500 x 80x80 -> {:?}", t.elapsed());
    }

    #[test]
    fn json_shape_and_defaults() {
        let a: SurfaceArgs = serde_json::from_str(
            r#"{"expr":"x*y","xVar":"x","yVar":"y","xMin":0,"xMax":1,"yMin":0,"yMax":1,"vars":{}}"#,
        )
        .unwrap();
        assert_eq!((a.nx, a.ny), (80, 80));
        let r = sample_surface_impl(&a).unwrap();
        assert_eq!(r.zs.len(), 6400);
        let s = serde_json::to_string(&sample_surface_impl(&args("1/x")).unwrap()).unwrap();
        assert!(s.contains("\"zs\"") && s.contains("null"));
    }
}
