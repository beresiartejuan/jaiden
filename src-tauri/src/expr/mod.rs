//! Parser y evaluador de expresiones numéricas (subconjunto de Nerdamer usado por las celdas).
//!
//! Flujo: texto -> [`parser::parse`] (AST) -> enlace de símbolos + plegado de constantes
//! -> bytecode postfijo de pila ([`Compiled`]) que se evalúa muchas veces sin asignar memoria.
//!
//! La variable muestreada es el único "slot" dinámico (`Op::Var`); el resto de variables
//! (`vars`) y las constantes `pi`/`e` se incrustan como constantes al compilar.

mod funcs;
mod parser;

use funcs::Func;
use parser::{Ast, BinOp};
use std::collections::HashMap;

#[derive(Debug, Clone, Copy)]
enum Op {
    Const(f64),
    Var,
    /// Segunda variable (superficies 3D).
    Var2,
    Add,
    Sub,
    Mul,
    Div,
    Pow,
    Neg,
    /// Potencia entera constante.
    PowI(i32),
    /// Potencia constante no entera. `real_neg` = `Some(negativo)` si el exponente es p/q con q impar,
    /// de modo que una base negativa tiene resultado real (x^(1/3), x^(2/3)); `negativo` es el signo.
    PowC(f64, Option<bool>),
    F1(funcs::F1),
    F2(funcs::F2),
}

/// Expresión compilada, lista para evaluarse repetidamente.
#[derive(Debug, Clone)]
pub struct Compiled {
    ops: Vec<Op>,
    max_stack: usize,
}

/// Evaluador con su propia pila reutilizable (un hilo por evaluador).
pub struct Evaluator<'a> {
    prog: &'a Compiled,
    stack: Vec<f64>,
}

impl Evaluator<'_> {
    #[inline]
    pub fn eval(&mut self, x: f64) -> f64 {
        self.prog.eval(x, &mut self.stack)
    }
}

impl Compiled {
    pub fn evaluator(&self) -> Evaluator<'_> {
        Evaluator {
            prog: self,
            stack: vec![0.0; self.max_stack],
        }
    }

    /// Evalúa con una pila provista por el llamador (se redimensiona si hace falta).
    pub fn eval(&self, x: f64, stack: &mut Vec<f64>) -> f64 {
        self.eval2(x, f64::NAN, stack)
    }

    /// Como [`Compiled::eval`], con valor para la segunda variable (si se compiló con [`compile2`]).
    pub fn eval2(&self, x: f64, y: f64, stack: &mut Vec<f64>) -> f64 {
        if stack.len() < self.max_stack {
            stack.resize(self.max_stack, 0.0);
        }
        let s = &mut stack[..self.max_stack];
        let mut sp = 0usize;
        for op in &self.ops {
            match *op {
                Op::Const(c) => {
                    s[sp] = c;
                    sp += 1;
                }
                Op::Var => {
                    s[sp] = x;
                    sp += 1;
                }
                Op::Var2 => {
                    s[sp] = y;
                    sp += 1;
                }
                Op::Add => {
                    sp -= 1;
                    s[sp - 1] += s[sp];
                }
                Op::Sub => {
                    sp -= 1;
                    s[sp - 1] -= s[sp];
                }
                Op::Mul => {
                    sp -= 1;
                    s[sp - 1] *= s[sp];
                }
                Op::Div => {
                    sp -= 1;
                    s[sp - 1] /= s[sp];
                }
                Op::Pow => {
                    sp -= 1;
                    s[sp - 1] = pow(s[sp - 1], s[sp]);
                }
                Op::Neg => s[sp - 1] = -s[sp - 1],
                Op::PowI(n) => s[sp - 1] = s[sp - 1].powi(n),
                Op::PowC(p, real_neg) => {
                    let b = s[sp - 1];
                    s[sp - 1] = match real_neg {
                        Some(neg) if b < 0.0 => {
                            let r = (-b).powf(p);
                            if neg { -r } else { r }
                        }
                        _ => b.powf(p),
                    };
                }
                Op::F1(f) => s[sp - 1] = f(s[sp - 1]),
                Op::F2(f) => {
                    sp -= 1;
                    s[sp - 1] = f(s[sp - 1], s[sp]);
                }
            }
        }
        s[0]
    }
}

/// Potencia general: base negativa con exponente no entero da NaN (indefinido en los reales).
#[inline]
fn pow(b: f64, e: f64) -> f64 {
    if b < 0.0
        && e.fract() != 0.0
        && e.is_finite()
        && let Some(neg) = odd_denominator_sign(e)
    {
        let r = (-b).powf(e);
        return if neg { -r } else { r };
    }
    b.powf(e)
}

// ---------------------------------------------------------------------------
// Compilación: AST -> árbol enlazado con plegado de constantes -> bytecode.

enum Node {
    Const(f64),
    Var,
    Var2,
    Neg(Box<Node>),
    Bin(BinOp, Box<Node>, Box<Node>),
    F1(funcs::F1, Box<Node>),
    F2(funcs::F2, Box<Node>, Box<Node>),
}

struct Ctx<'a> {
    var: &'a str,
    var2: Option<&'a str>,
    vars: &'a HashMap<String, f64>,
}

fn apply_bin(op: BinOp, a: f64, b: f64) -> f64 {
    match op {
        BinOp::Add => a + b,
        BinOp::Sub => a - b,
        BinOp::Mul => a * b,
        BinOp::Div => a / b,
        BinOp::Pow => pow(a, b),
    }
}

fn link(ast: &Ast, ctx: &Ctx) -> Result<Node, String> {
    Ok(match ast {
        Ast::Num(v) => Node::Const(*v),
        Ast::Ident(name, pos) => {
            if name == ctx.var {
                Node::Var
            } else if ctx.var2 == Some(name.as_str()) {
                Node::Var2
            } else if let Some(v) = ctx.vars.get(name) {
                Node::Const(*v)
            } else if name == "pi" {
                Node::Const(std::f64::consts::PI)
            } else if name == "e" {
                Node::Const(std::f64::consts::E)
            } else {
                return Err(format!("Símbolo desconocido '{name}' en la posición {pos}"));
            }
        }
        Ast::Neg(a) => match link(a, ctx)? {
            Node::Const(c) => Node::Const(-c),
            n => Node::Neg(Box::new(n)),
        },
        Ast::Fact(a) => fold1(funcs::factorial, link(a, ctx)?),
        Ast::Bin(op, a, b) => {
            let (a, b) = (link(a, ctx)?, link(b, ctx)?);
            match (&a, &b) {
                (Node::Const(x), Node::Const(y)) => Node::Const(apply_bin(*op, *x, *y)),
                _ => Node::Bin(*op, Box::new(a), Box::new(b)),
            }
        }
        Ast::Call(name, args, pos) => {
            let looked = if name == "round" && args.len() == 2 {
                funcs::lookup("round2")
            } else {
                funcs::lookup(name)
            };
            let Some(f) = looked else {
                return Err(format!("Función desconocida '{name}' en la posición {pos}"));
            };
            match f {
                Func::One(f) => {
                    if args.len() != 1 {
                        return Err(format!(
                            "La función '{name}' espera 1 argumento y recibió {} (posición {pos})",
                            args.len()
                        ));
                    }
                    fold1(f, link(&args[0], ctx)?)
                }
                Func::Two(f) => {
                    if args.len() != 2 {
                        return Err(format!(
                            "La función '{name}' espera 2 argumentos y recibió {} (posición {pos})",
                            args.len()
                        ));
                    }
                    let (a, b) = (link(&args[0], ctx)?, link(&args[1], ctx)?);
                    match (&a, &b) {
                        (Node::Const(x), Node::Const(y)) => Node::Const(f(*x, *y)),
                        _ => Node::F2(f, Box::new(a), Box::new(b)),
                    }
                }
            }
        }
    })
}

fn fold1(f: funcs::F1, n: Node) -> Node {
    match n {
        Node::Const(c) => Node::Const(f(c)),
        n => Node::F1(f, Box::new(n)),
    }
}

/// Mayor profundidad de pila necesaria; se calcula al emitir.
fn emit(n: &Node, ops: &mut Vec<Op>, depth: usize, max: &mut usize) {
    *max = (*max).max(depth + 1);
    match n {
        Node::Const(c) => ops.push(Op::Const(*c)),
        Node::Var => ops.push(Op::Var),
        Node::Var2 => ops.push(Op::Var2),
        Node::Neg(a) => {
            emit(a, ops, depth, max);
            ops.push(Op::Neg);
        }
        Node::F1(f, a) => {
            emit(a, ops, depth, max);
            ops.push(Op::F1(*f));
        }
        Node::F2(f, a, b) => {
            emit(a, ops, depth, max);
            emit(b, ops, depth + 1, max);
            ops.push(Op::F2(*f));
        }
        Node::Bin(BinOp::Pow, a, b) => {
            if let Node::Const(p) = **b {
                emit(a, ops, depth, max);
                if p.fract() == 0.0 && p.abs() <= 1024.0 {
                    ops.push(Op::PowI(p as i32));
                } else {
                    ops.push(Op::PowC(p, odd_denominator_sign(p)));
                }
            } else if matches!(**a, Node::Const(c) if c == std::f64::consts::E) {
                // e^x -> exp(x)
                emit(b, ops, depth, max);
                ops.push(Op::F1(f64::exp));
            } else {
                emit(a, ops, depth, max);
                emit(b, ops, depth + 1, max);
                ops.push(Op::Pow);
            }
        }
        Node::Bin(op, a, b) => {
            emit(a, ops, depth, max);
            emit(b, ops, depth + 1, max);
            ops.push(match op {
                BinOp::Add => Op::Add,
                BinOp::Sub => Op::Sub,
                BinOp::Mul => Op::Mul,
                BinOp::Div => Op::Div,
                BinOp::Pow => unreachable!(),
            });
        }
    }
}

/// Si `p` es (aprox.) p/q con q impar pequeño, devuelve `Some(numerador impar)`.
fn odd_denominator_sign(p: f64) -> Option<bool> {
    (3..=15).step_by(2).find_map(|q| {
        let n = p * q as f64;
        ((n - n.round()).abs() < 1e-9 * n.abs().max(1.0)).then(|| (n.round() as i64) % 2 != 0)
    })
}

/// Compila `src` con `var` como variable muestreada y `vars` como constantes.
pub fn compile(src: &str, var: &str, vars: &HashMap<String, f64>) -> Result<Compiled, String> {
    compile_with(src, var, None, vars)
}

/// Como [`compile`], con una segunda variable muestreada (se evalúa con [`Compiled::eval2`]).
pub fn compile2(
    src: &str,
    var: &str,
    var2: &str,
    vars: &HashMap<String, f64>,
) -> Result<Compiled, String> {
    compile_with(src, var, Some(var2), vars)
}

fn compile_with(
    src: &str,
    var: &str,
    var2: Option<&str>,
    vars: &HashMap<String, f64>,
) -> Result<Compiled, String> {
    let ast = parser::parse(src)?;
    let node = link(&ast, &Ctx { var, var2, vars })?;
    let mut ops = Vec::new();
    let mut max_stack = 1;
    emit(&node, &mut ops, 0, &mut max_stack);
    Ok(Compiled { ops, max_stack })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ev(src: &str) -> f64 {
        compile(src, "x", &HashMap::new())
            .unwrap()
            .evaluator()
            .eval(0.0)
    }
    fn evx(src: &str, x: f64) -> f64 {
        compile(src, "x", &HashMap::new())
            .unwrap()
            .evaluator()
            .eval(x)
    }
    fn err(src: &str) -> String {
        compile(src, "x", &HashMap::new()).unwrap_err()
    }
    fn close(a: f64, b: f64) {
        assert!((a - b).abs() <= 1e-12 * b.abs().max(1.0), "{a} != {b}");
    }

    #[test]
    fn numbers() {
        assert_eq!(ev("2"), 2.0);
        assert_eq!(ev("2.5"), 2.5);
        assert_eq!(ev(".5"), 0.5);
        assert_eq!(ev("1e-3"), 0.001);
        assert_eq!(ev("1.5E+3"), 1500.0);
        assert_eq!(ev("1000000000000000000000"), 1e21);
        assert_eq!(ev("2.0"), 2.0);
    }

    #[test]
    fn precedence_and_associativity() {
        assert_eq!(ev("2^3^2"), 512.0);
        assert_eq!(ev("-2^2"), -4.0);
        assert_eq!(ev("2*-3"), -6.0);
        assert_eq!(ev("2+3*4"), 14.0);
        assert_eq!(ev("(2+3)*4"), 20.0);
        assert_eq!(ev("10-4-3"), 3.0);
        assert_eq!(ev("100/10/5"), 2.0);
        assert_eq!(ev("2^-1"), 0.5);
        assert_eq!(ev("2^-2^2"), 2f64.powf(-4.0));
        assert_eq!(ev("--3"), 3.0);
        assert_eq!(ev("+3"), 3.0);
        assert_eq!(ev("3-(-2)"), 5.0);
        assert_eq!(evx("-x^2", 3.0), -9.0);
        assert_eq!(evx("x^-2", 2.0), 0.25);
        assert_eq!(ev("2**3"), 8.0);
    }

    #[test]
    fn constants_and_vars() {
        close(ev("pi"), std::f64::consts::PI);
        close(ev("e"), std::f64::consts::E);
        close(ev("e^1"), std::f64::consts::E);
        let mut vars = HashMap::new();
        vars.insert("a".to_string(), 3.0);
        let c = compile("a*x+a", "x", &vars).unwrap();
        assert_eq!(c.evaluator().eval(2.0), 9.0);
        // La variable muestreada tiene prioridad sobre constantes.
        let c = compile("t*e", "t", &HashMap::new()).unwrap();
        close(c.evaluator().eval(2.0), 2.0 * std::f64::consts::E);
    }

    #[test]
    fn functions() {
        close(evx("sin(x)", 1.0), 1f64.sin());
        close(evx("cos(x)", 1.0), 1f64.cos());
        close(evx("tan(x)", 1.0), 1f64.tan());
        close(evx("sec(x)", 1.0), 1.0 / 1f64.cos());
        close(evx("csc(x)", 1.0), 1.0 / 1f64.sin());
        close(evx("cot(x)", 1.0), 1.0 / 1f64.tan());
        close(evx("asin(x)", 0.5), 0.5f64.asin());
        close(evx("acos(x)", 0.5), 0.5f64.acos());
        close(evx("atan(x)", 0.5), 0.5f64.atan());
        close(evx("sinh(x)", 1.0), 1f64.sinh());
        close(evx("cosh(x)", 1.0), 1f64.cosh());
        close(evx("tanh(x)", 1.0), 1f64.tanh());
        close(evx("asinh(x)", 1.0), 1f64.asinh());
        close(evx("acosh(x)", 2.0), 2f64.acosh());
        close(evx("atanh(x)", 0.5), 0.5f64.atanh());
        close(evx("sech(x)", 1.0), 1.0 / 1f64.cosh());
        close(evx("csch(x)", 1.0), 1.0 / 1f64.sinh());
        close(evx("coth(x)", 1.0), 1.0 / 1f64.tanh());
        close(evx("asec(x)", 2.0), 0.5f64.acos());
        close(evx("acsc(x)", 2.0), 0.5f64.asin());
        close(evx("acot(x)", 2.0), 0.5f64.atan());
        close(evx("exp(x)", 2.0), 2f64.exp());
        close(evx("log(x)", 2.0), 2f64.ln());
        close(evx("ln(x)", 2.0), 2f64.ln());
        close(evx("log10(x)", 1000.0), 3.0);
        close(evx("log2(x)", 8.0), 3.0);
        close(evx("sqrt(x)", 9.0), 3.0);
        close(evx("cbrt(x)", -27.0), -3.0);
        assert_eq!(evx("abs(x)", -4.0), 4.0);
        assert_eq!(evx("floor(x)", -1.5), -2.0);
        assert_eq!(evx("ceil(x)", 1.2), 2.0);
        assert_eq!(evx("trunc(x)", -1.7), -1.0);
        assert_eq!(evx("round(x, 0)", 2.6), 3.0);
        assert_eq!(evx("round(x, 1)", 2.64), 2.6);
        assert_eq!(evx("round(x)", 2.4), 2.0);
        assert_eq!(evx("sign(x)", -5.0), -1.0);
        assert_eq!(evx("sign(x)", 0.0), 0.0);
        assert_eq!(evx("sign(x)", 7.0), 1.0);
        close(evx("atan2(x, 2)", 1.0), 1f64.atan2(2.0));
        assert_eq!(evx("min(x, 2)", 5.0), 2.0);
        assert_eq!(evx("max(x, 2)", 5.0), 5.0);
        assert_eq!(evx("mod(x, 2)", 5.0), 1.0);
        close(evx("sinc(x)", 0.0), 1.0);
        close(evx("sinc(x)", 2.0), 2f64.sin() / 2.0);
    }

    #[test]
    fn special_functions() {
        close(ev("fact(5)"), 120.0);
        close(ev("5!"), 120.0);
        close(ev("factorial(0)"), 1.0);
        close(ev("3!!"), 720.0);
        close(ev("gamma(5)"), 24.0);
        close(ev("gamma(0.5)"), std::f64::consts::PI.sqrt());
        close(ev("fact(0.5)"), std::f64::consts::PI.sqrt() / 2.0);
        assert!(ev("gamma(-1)").is_nan());
        assert!((ev("fact(20)") - 2432902008176640000.0).abs() < 1.0);
        close(ev("erf(0)"), 0.0);
        close(ev("erf(0.5)"), 0.5204998778130465);
        close(ev("erf(1)"), 0.8427007929497149);
        close(ev("erf(-1)"), -0.8427007929497149);
        close(ev("erf(2)"), 0.9953222650189527);
        close(ev("erf(4)"), 0.9999999845827421);
        close(ev("erfc(3)") * 1e5, 2.209049699858544);
        close(ev("erfc(1)"), 0.15729920705028513);
        close(ev("erfc(-1)"), 1.8427007929497148);
    }

    #[test]
    fn nerdamer_forms() {
        // Salidas reales de nerdamer(...).toString()
        close(evx("x^-1*abs(x)", -2.0), -1.0);
        close(evx("(-1+x)^-1", 3.0), 0.5);
        close(evx("(1+x^2)^(1/2)", 2.0), 5f64.sqrt());
        close(
            evx("2*x*sin(x)+x^2*cos(x)", 1.0),
            2.0 * 1f64.sin() + 1f64.cos(),
        );
        close(evx("e^x*(-1+x)", 1.0), 0.0);
        close(evx("e^(-x^2)", 1.0), (-1f64).exp());
        close(evx("e^-x", 1.0), (-1f64).exp());
        close(evx("2^(-x)", 3.0), 0.125);
        close(evx("log(x)*log(10)^-1", 1000.0), 3.0);
        close(evx("(1/2)*x", 3.0), 1.5);
        close(evx("e^((-1/2)*x^2)", 1.0), (-0.5f64).exp());
        close(evx("(1+x)*((-1+x)^-1)", 3.0), 2.0);
        close(evx("x^(-1/2)", 4.0), 0.5);
        close(evx("2^(1/2)*x", 1.0), 2f64.sqrt());
        close(evx("1e-9*x", 1.0), 1e-9);
        close(evx("x^1.5", 4.0), 8.0);
        close(evx("x^x", 2.0), 4.0);
        close(evx("(1+e^(-x))^-1", 0.0), 0.5);
        close(evx("-x^-2", 2.0), -0.25);
        close(evx("x^(1/3)", -8.0), -2.0);
        close(evx("x^(2/3)", -8.0), 4.0);
    }

    #[test]
    fn real_roots_of_negatives() {
        close(ev("cbrt(-8)"), -2.0);
        close(ev("(-8)^(1/3)"), -2.0);
        close(evx("x^(1/5)", -32.0), -2.0);
        close(evx("(-x)^(1/3)", 8.0), -2.0);
        close(evx("(-8)^x", 1.0 / 3.0), -2.0);
        assert!(ev("(-8)^(1/2)").is_nan());
    }

    #[test]
    fn domain_errors_are_nan_or_inf() {
        assert!(ev("sqrt(-1)").is_nan());
        assert!(ev("log(0)").is_infinite());
        assert!(ev("1/0").is_infinite());
        assert!(evx("x^0.5", -4.0).is_nan());
        assert!(ev("0/0").is_nan());
    }

    #[test]
    fn whitespace_ok() {
        assert_eq!(ev("  2 +\t3 * ( 4 - 1 ) "), 11.0);
    }

    #[test]
    fn error_messages() {
        assert_eq!(err("2+y"), "Símbolo desconocido 'y' en la posición 3");
        assert_eq!(err("foo(x)"), "Función desconocida 'foo' en la posición 1");
        assert!(err("sin(x, 2)").contains("espera 1 argumento"));
        assert!(err("atan2(x)").contains("espera 2 argumentos"));
        assert!(err("(2+3").contains("')'"));
        assert!(err("2+3)").contains("sin abrir"));
        assert!(err("2+").contains("incompleta"));
        assert!(err("").contains("vacía"));
        assert!(err("2 $ 3").contains("Carácter inesperado '$' en la posición 3"));
        assert!(err("2 3").contains("operador"));
        assert!(err("sin(").contains("incompleta"));
        assert!(err("*2").contains("inesperado"));
        let deep = "(".repeat(5000) + "1" + &")".repeat(5000);
        assert!(err(&deep).contains("anidada"));
    }

    #[test]
    fn constant_folding() {
        let c = compile("2*3+sin(0)+pi*0", "x", &HashMap::new()).unwrap();
        assert_eq!(c.ops.len(), 1);
        let c = compile("x^2", "x", &HashMap::new()).unwrap();
        assert!(matches!(c.ops[1], Op::PowI(2)));
    }

    #[test]
    fn eval_speed_smoke() {
        let c = compile(
            "sin(x)^2*e^(-x/10)+sqrt(x^2+1)/(1+x^2)",
            "x",
            &HashMap::new(),
        )
        .unwrap();
        let mut ev = c.evaluator();
        let t = std::time::Instant::now();
        let mut acc = 0.0;
        for i in 0..1_000_000 {
            acc += ev.eval(i as f64 * 1e-3);
        }
        assert!(acc.is_finite());
        // ~50 ms en release; en debug unos cientos de ms. Solo comprobamos que no es absurdo.
        assert!(t.elapsed().as_secs() < 20);
    }
}
