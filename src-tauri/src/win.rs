//! Llamadas al sistema de Windows (solo se compila en Windows). Las decisiones se toman con
//! funciones puras en cada módulo (`updates`, `memory`); aquí solo se leen datos del sistema.

use windows_sys::Win32::Foundation::{
    CloseHandle, ERROR_ACCESS_DENIED, GetLastError, HANDLE, INVALID_HANDLE_VALUE,
};
use windows_sys::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW, TH32CS_SNAPPROCESS,
};
use windows_sys::Win32::System::ProcessStatus::{K32GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};
use windows_sys::Win32::System::Registry::{HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RegGetValueW};
use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
use windows_sys::Win32::System::Threading::{
    GetExitCodeProcess, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION,
};

/// `GetExitCodeProcess` devuelve este código mientras el proceso sigue vivo.
const STILL_ACTIVE: u32 = 259;

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

/// Cierra el `HANDLE` al salir del ámbito.
struct Handle(HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        // SAFETY: el handle es válido (se comprueba al crearlo) y solo se cierra una vez.
        unsafe { CloseHandle(self.0) };
    }
}

/// Valor de texto (`REG_SZ`) de `HKEY_LOCAL_MACHINE\<subkey>`.
pub fn hklm_string(subkey: &str, value: &str) -> Option<String> {
    let (k, v) = (wide(subkey), wide(value));
    let mut size: u32 = 0;
    // SAFETY: primera llamada sin búfer para conocer el tamaño en bytes.
    let rc = unsafe {
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            k.as_ptr(),
            v.as_ptr(),
            RRF_RT_REG_SZ,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            &mut size,
        )
    };
    if rc != 0 || size == 0 {
        return None;
    }
    let mut buf = vec![0u16; (size as usize).div_ceil(2)];
    // SAFETY: `buf` tiene al menos `size` bytes.
    let rc = unsafe {
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            k.as_ptr(),
            v.as_ptr(),
            RRF_RT_REG_SZ,
            std::ptr::null_mut(),
            buf.as_mut_ptr().cast(),
            &mut size,
        )
    };
    if rc != 0 {
        return None;
    }
    let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    let s = String::from_utf16_lossy(&buf[..len]).trim().to_string();
    (!s.is_empty()).then_some(s)
}

/// ¿Sigue vivo el proceso `pid`? Si existe pero no se puede abrir (de otro usuario), cuenta
/// como vivo.
pub fn pid_alive(pid: u32) -> bool {
    // SAFETY: OpenProcess devuelve null si falla; el handle se cierra con `Handle`.
    let h = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
    if h.is_null() {
        // SAFETY: sin requisitos.
        return unsafe { GetLastError() } == ERROR_ACCESS_DENIED;
    }
    let h = Handle(h);
    let mut code: u32 = 0;
    // SAFETY: handle válido y puntero a un u32.
    let ok = unsafe { GetExitCodeProcess(h.0, &mut code) } != 0;
    ok && code == STILL_ACTIVE
}

/// Pares `(pid, pid del padre)` de todos los procesos del sistema.
pub fn process_parents() -> Vec<(u32, u32)> {
    // SAFETY: instantánea de procesos; se cierra con `Handle`.
    let snap = unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) };
    if snap == INVALID_HANDLE_VALUE || snap.is_null() {
        return Vec::new();
    }
    let snap = Handle(snap);
    let mut out = Vec::new();
    // SAFETY: estructura POD; `dwSize` se fija antes de usarla, como exige la API.
    let mut e: PROCESSENTRY32W = unsafe { std::mem::zeroed() };
    e.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
    // SAFETY: handle de instantánea válido y `e` inicializada.
    let mut ok = unsafe { Process32FirstW(snap.0, &mut e) } != 0;
    while ok {
        out.push((e.th32ProcessID, e.th32ParentProcessID));
        // SAFETY: igual que arriba.
        ok = unsafe { Process32NextW(snap.0, &mut e) } != 0;
    }
    out
}

/// Conjunto de trabajo (memoria física en uso, como VmRSS en Linux) de un proceso, en bytes.
pub fn working_set_bytes(pid: u32) -> u64 {
    // SAFETY: OpenProcess devuelve null si falla; el handle se cierra con `Handle`.
    let h = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
    if h.is_null() {
        return 0;
    }
    let h = Handle(h);
    // SAFETY: estructura POD que la API rellena.
    let mut c: PROCESS_MEMORY_COUNTERS = unsafe { std::mem::zeroed() };
    let cb = std::mem::size_of::<PROCESS_MEMORY_COUNTERS>() as u32;
    c.cb = cb;
    // SAFETY: handle válido y `c` con su tamaño.
    if unsafe { K32GetProcessMemoryInfo(h.0, &mut c, cb) } == 0 {
        return 0;
    }
    c.WorkingSetSize as u64
}

/// RAM física total en MB (0 si no se puede leer).
pub fn total_ram_mb() -> u64 {
    // SAFETY: estructura POD con `dwLength` fijado, como exige la API.
    let mut m: MEMORYSTATUSEX = unsafe { std::mem::zeroed() };
    m.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
    // SAFETY: puntero válido a `m`.
    if unsafe { GlobalMemoryStatusEx(&mut m) } == 0 {
        return 0;
    }
    m.ullTotalPhys / (1024 * 1024)
}
