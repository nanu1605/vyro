//! A Windows service's start and whether it runs (3.3), through the service manager, as Windows'
//! own Services window changes them. Only the services `bloat::catalogue` lists come here
//! (`Setting::check`), and changing one needs administrator rights: Clokrix's service does it.

use std::time::{Duration, Instant};

use windows::core::{HSTRING, PCWSTR};
use windows::Win32::Foundation::{ERROR_SERVICE_ALREADY_RUNNING, ERROR_SERVICE_NOT_ACTIVE};
use windows::Win32::System::Services::{
    ChangeServiceConfig2W, ChangeServiceConfigW, CloseServiceHandle, ControlService,
    OpenSCManagerW, OpenServiceW, QueryServiceConfig2W, QueryServiceConfigW, QueryServiceStatusEx,
    StartServiceW, ENUM_SERVICE_TYPE, QUERY_SERVICE_CONFIGW, SC_HANDLE, SC_MANAGER_CONNECT,
    SC_STATUS_PROCESS_INFO, SERVICE_AUTO_START, SERVICE_CHANGE_CONFIG,
    SERVICE_CONFIG_DELAYED_AUTO_START_INFO, SERVICE_CONTROL_STOP, SERVICE_DELAYED_AUTO_START_INFO,
    SERVICE_DEMAND_START, SERVICE_DISABLED, SERVICE_ERROR, SERVICE_NO_CHANGE, SERVICE_QUERY_CONFIG,
    SERVICE_QUERY_STATUS, SERVICE_START, SERVICE_STATUS, SERVICE_STATUS_PROCESS, SERVICE_STOP,
    SERVICE_STOPPED,
};

use super::super::ServiceStart;
use super::ControlError;
use crate::bloat::Service;

/// A service gets this long to stop; Windows' own Services window waits as long.
const STOP_WAIT: Duration = Duration::from_secs(30);

/// A handle of the service manager's, closed when dropped.
struct Handle(SC_HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        // SAFETY: opened by this module, closed once.
        let _ = unsafe { CloseServiceHandle(self.0) };
    }
}

fn failed(what: &str, e: &windows::core::Error) -> ControlError {
    ControlError::Failed(format!("{what}: {}", e.message()))
}

fn open(name: &str, access: u32) -> Result<Handle, ControlError> {
    // SAFETY: plain SCM calls with a string that outlives them; both handles are closed by `Drop`.
    unsafe {
        let scm = OpenSCManagerW(PCWSTR::null(), PCWSTR::null(), SC_MANAGER_CONNECT)
            .map(Handle)
            .map_err(|e| failed("Windows' services", &e))?;
        OpenServiceW(scm.0, &HSTRING::from(name), access)
            .map(Handle)
            .map_err(|_| ControlError::NotHere(format!("{name} service")))
    }
}

fn status(svc: &Handle) -> Result<SERVICE_STATUS_PROCESS, ControlError> {
    let mut st = SERVICE_STATUS_PROCESS::default();
    let mut needed = 0u32;
    // SAFETY: the structure as bytes, its own size.
    unsafe {
        let buf = std::slice::from_raw_parts_mut(
            std::ptr::from_mut(&mut st).cast::<u8>(),
            size_of::<SERVICE_STATUS_PROCESS>(),
        );
        QueryServiceStatusEx(svc.0, SC_STATUS_PROCESS_INFO, Some(buf), &mut needed)
    }
    .map_err(|e| failed("the service's state", &e))?;
    Ok(st)
}

fn start_type(svc: &Handle) -> Result<ServiceStart, ControlError> {
    // At most 8 KB (the documented limit); u64 keeps the structure aligned.
    let mut buf = vec![0u64; 1024];
    let mut needed = 0u32;
    let config = buf.as_mut_ptr().cast::<QUERY_SERVICE_CONFIGW>();
    // SAFETY: the buffer and its size in bytes; read only once the call has filled it.
    let kind = unsafe {
        QueryServiceConfigW(svc.0, Some(config), (buf.len() * 8) as u32, &mut needed)
            .map_err(|e| failed("the service's settings", &e))?;
        (*config).dwStartType
    };
    if kind == SERVICE_DISABLED {
        return Ok(ServiceStart::Disabled);
    }
    if kind == SERVICE_DEMAND_START {
        return Ok(ServiceStart::Manual);
    }
    if kind != SERVICE_AUTO_START {
        return Err(ControlError::Refused("a driver, not a service".into()));
    }
    let mut late = SERVICE_DELAYED_AUTO_START_INFO::default();
    // SAFETY: the structure as bytes, its own size.
    let read = unsafe {
        let buf = std::slice::from_raw_parts_mut(
            std::ptr::from_mut(&mut late).cast::<u8>(),
            size_of::<SERVICE_DELAYED_AUTO_START_INFO>(),
        );
        QueryServiceConfig2W(
            svc.0,
            SERVICE_CONFIG_DELAYED_AUTO_START_INFO,
            Some(buf),
            &mut needed,
        )
    };
    Ok(if read.is_ok() && late.fDelayedAutostart.as_bool() {
        ServiceStart::Delayed
    } else {
        ServiceStart::Automatic
    })
}

/// When `name` starts, and whether it runs; needs no administrator rights.
pub fn state(name: &str) -> Result<Service, ControlError> {
    let svc = open(name, SERVICE_QUERY_CONFIG | SERVICE_QUERY_STATUS)?;
    let st = status(&svc)?;
    Ok(Service {
        name: name.to_owned(),
        start: start_type(&svc)?,
        running: st.dwCurrentState != SERVICE_STOPPED,
        pid: st.dwProcessId,
    })
}

/// Sets when `name` starts, then starts or stops it.
pub fn set(name: &str, start: ServiceStart, running: bool) -> Result<(), ControlError> {
    let svc = open(
        name,
        SERVICE_CHANGE_CONFIG
            | SERVICE_QUERY_CONFIG
            | SERVICE_QUERY_STATUS
            | SERVICE_START
            | SERVICE_STOP,
    )?;
    if start_type(&svc)? != start {
        let kind = match start {
            ServiceStart::Automatic | ServiceStart::Delayed => SERVICE_AUTO_START,
            ServiceStart::Manual => SERVICE_DEMAND_START,
            ServiceStart::Disabled => SERVICE_DISABLED,
        };
        // SAFETY: only the start type is given; everything else is "no change".
        unsafe {
            ChangeServiceConfigW(
                svc.0,
                ENUM_SERVICE_TYPE(SERVICE_NO_CHANGE),
                kind,
                SERVICE_ERROR(SERVICE_NO_CHANGE),
                PCWSTR::null(),
                PCWSTR::null(),
                None,
                PCWSTR::null(),
                PCWSTR::null(),
                PCWSTR::null(),
                PCWSTR::null(),
            )
        }
        .map_err(|e| failed("the service's start", &e))?;
        if kind == SERVICE_AUTO_START {
            let late = SERVICE_DELAYED_AUTO_START_INFO {
                fDelayedAutostart: (start == ServiceStart::Delayed).into(),
            };
            // SAFETY: a filled-in structure of the kind this level takes.
            unsafe {
                ChangeServiceConfig2W(
                    svc.0,
                    SERVICE_CONFIG_DELAYED_AUTO_START_INFO,
                    Some(std::ptr::from_ref(&late).cast()),
                )
            }
            .map_err(|e| failed("the service's delayed start", &e))?;
        }
    }
    let runs = status(&svc)?.dwCurrentState != SERVICE_STOPPED;
    if running && !runs {
        // SAFETY: a service handle with SERVICE_START, and no arguments.
        if let Err(e) = unsafe { StartServiceW(svc.0, None) } {
            if e.code() != ERROR_SERVICE_ALREADY_RUNNING.to_hresult() {
                return Err(failed("starting the service", &e));
            }
        }
    } else if !running && runs {
        let mut st = SERVICE_STATUS::default();
        // SAFETY: a service handle with SERVICE_STOP, and a status to fill.
        if let Err(e) = unsafe { ControlService(svc.0, SERVICE_CONTROL_STOP, &mut st) } {
            if e.code() != ERROR_SERVICE_NOT_ACTIVE.to_hresult() {
                return Err(failed("stopping the service", &e));
            }
        }
        let until = Instant::now() + STOP_WAIT;
        while status(&svc)?.dwCurrentState != SERVICE_STOPPED {
            if Instant::now() >= until {
                return Err(ControlError::Failed(
                    "the service did not stop in 30 seconds".into(),
                ));
            }
            std::thread::sleep(Duration::from_millis(200));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Reads only: services every Windows has, none of them changed.
    #[test]
    fn reads_a_services_state() {
        let s = state("EventLog").unwrap();
        assert_eq!(s.start, ServiceStart::Automatic);
        assert!(s.running && s.pid != 0);
        assert!(matches!(
            state("NoSuchServiceOfClokrix"),
            Err(ControlError::NotHere(_))
        ));
        eprintln!("DiagTrack {:?}", state("DiagTrack"));
    }
}
