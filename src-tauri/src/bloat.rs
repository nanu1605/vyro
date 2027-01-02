//! The Bloatware view (3.3, `clokrix_core::bloat`): the extras on this PC and how many run now;
//! the ones chosen stopped or removed. The page names each by its id on Clokrix's own list, and
//! what that means is found again on the PC before anything is done.

use std::sync::Arc;

use clokrix_core::bloat::Bloat;
use clokrix_core::control::ControlError;
use serde::Serialize;
use tauri::State;

use crate::controls::Controls;
use crate::engine::Engine;

/// The most one request names: more than the list has.
const MOST: usize = 100;

/// How it went for one of the extras chosen.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Done {
    pub id: String,
    pub name: String,
    /// What was done, in words.
    pub did: Vec<String>,
    /// Its own uninstaller is open: the rest happens there.
    pub opened: bool,
    /// Why it, or part of it, was not done.
    pub errors: Vec<ControlError>,
}

/// The extras on this PC; none on a Mac.
#[tauri::command]
pub async fn bloatware() -> Result<Bloat, ControlError> {
    #[cfg(windows)]
    {
        use clokrix_core::bloat;
        crate::controls::blocking(|| Ok(bloat::list(&bloat::win::scan()))).await
    }
    #[cfg(not(windows))]
    Ok(Bloat::default())
}

fn check(ids: &[String]) -> Result<(), ControlError> {
    if ids.is_empty() || ids.len() > MOST {
        return Err(ControlError::Refused("choose at least one".into()));
    }
    Ok(())
}

/// Stops each: its startup entries and services off (each kept in "Changes Clokrix made", with
/// its Undo), then its processes ended.
#[tauri::command]
pub async fn stop_bloatware(
    engine: State<'_, Engine>,
    controls: State<'_, Controls>,
    ids: Vec<String>,
) -> Result<Vec<Done>, ControlError> {
    check(&ids)?;
    let api = Arc::clone(&engine.api);
    win::stop(api, &controls, ids).await
}

/// Removes each: a Store app at once, a desktop program through its own uninstaller.
#[tauri::command]
pub async fn remove_bloatware(
    controls: State<'_, Controls>,
    ids: Vec<String>,
) -> Result<Vec<Done>, ControlError> {
    check(&ids)?;
    win::remove(&controls, ids).await
}

#[cfg(windows)]
mod win {
    use super::*;
    use crate::controls::{blocking, change_setting};
    use clokrix_core::actions::process::end;
    use clokrix_core::bloat::{self, win as pc};
    use clokrix_core::control::{ServiceStart, Setting};
    use clokrix_core::engine::EngineApi;

    /// The ones of `ids` on this PC, with what belongs to each.
    async fn found(
        ids: Vec<String>,
    ) -> Result<Vec<(&'static bloat::Known, bloat::Parts)>, ControlError> {
        blocking(move || {
            let on = pc::scan();
            Ok(ids.iter().filter_map(|id| bloat::find(id, &on)).collect())
        })
        .await
    }

    fn done(k: &bloat::Known) -> Done {
        Done {
            id: k.id.into(),
            name: k.name.into(),
            did: Vec::new(),
            opened: false,
            errors: Vec::new(),
        }
    }

    pub async fn stop(
        api: Arc<dyn EngineApi>,
        controls: &Controls,
        ids: Vec<String>,
    ) -> Result<Vec<Done>, ControlError> {
        let mut out = Vec::new();
        for (k, parts) in found(ids).await? {
            let mut d = done(k);
            let mut made = Vec::new();
            // What would start it again goes first, then what runs.
            for s in parts.startup.iter().filter(|s| s.enabled) {
                let Some(id) = s.id.clone() else { continue };
                let off = Setting::StartupApp { id, on: false };
                match change_setting(Arc::clone(&api), controls, off, Some(k.name)).await {
                    Ok(a) => {
                        made.push(a.change);
                        d.did.push("no longer starts at sign-in".into());
                    }
                    Err(e) => d.errors.push(e),
                }
            }
            for s in &parts.services {
                if !s.running && s.start == ServiceStart::Disabled {
                    continue;
                }
                let off = Setting::Service {
                    name: s.name.clone(),
                    start: ServiceStart::Disabled,
                    running: false,
                };
                match change_setting(Arc::clone(&api), controls, off, Some(k.name)).await {
                    Ok(a) => {
                        made.push(a.change);
                        d.did.push(format!("{} service off", s.name));
                    }
                    Err(e) => d.errors.push(e),
                }
            }
            // Its services read the same in "Changes Clokrix made": one line, one Undo.
            controls.join(&made);
            let processes = parts.processes.clone();
            let (ended, left) = blocking(move || {
                let mut ended = 0usize;
                for p in &processes {
                    match end(p.pid, &p.name) {
                        Ok(()) => ended += 1,
                        Err(e) => log::info!("bloat: {} ({}): {e}", p.name, p.pid),
                    }
                }
                // One of a program's processes often ends with another: only those still here
                // were not stopped.
                std::thread::sleep(std::time::Duration::from_millis(300));
                let now = clokrix_core::live::processes();
                let left = processes
                    .iter()
                    .filter(|p| now.iter().any(|n| n.pid == p.pid && n.name == p.name))
                    .count();
                Ok((ended, left))
            })
            .await?;
            if ended > 0 {
                d.did.push("closed".into());
            }
            if left > 0 {
                d.errors.push(ControlError::Failed(format!(
                    "{left} of its processes run as administrator and did not close"
                )));
            }
            d.did.dedup();
            out.push(d);
        }
        Ok(out)
    }

    pub async fn remove(controls: &Controls, ids: Vec<String>) -> Result<Vec<Done>, ControlError> {
        let mut out = Vec::new();
        for (k, parts) in found(ids).await? {
            let mut d = done(k);
            let mut removed = 0usize;
            for p in parts.packages {
                match blocking(move || pc::remove(&p)).await {
                    Ok(()) => removed += 1,
                    Err(e) => d.errors.push(e),
                }
            }
            if removed > 0 {
                d.did.push("removed".into());
                controls.record(format!("Removed {}", k.name), None, None, false);
            }
            // One uninstaller at a time: a second would open over the first.
            if let Some(p) = parts.programs.into_iter().next() {
                match blocking(move || pc::uninstall(&p)).await {
                    Ok(()) => {
                        d.opened = true;
                        controls.record(
                            format!("Opened {}'s uninstaller", k.name),
                            None,
                            None,
                            false,
                        );
                    }
                    Err(e) => d.errors.push(e),
                }
            }
            out.push(d);
        }
        Ok(out)
    }
}

#[cfg(not(windows))]
mod win {
    use super::*;
    use clokrix_core::engine::EngineApi;

    pub async fn stop(
        _: Arc<dyn EngineApi>,
        _: &Controls,
        _: Vec<String>,
    ) -> Result<Vec<Done>, ControlError> {
        Err(ControlError::NotHere("Windows".into()))
    }

    pub async fn remove(_: &Controls, _: Vec<String>) -> Result<Vec<Done>, ControlError> {
        Err(ControlError::NotHere("Windows".into()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn asks_for_at_least_one_and_not_more_than_the_list() {
        assert!(check(&[]).is_err());
        assert!(check(&["news".into()]).is_ok());
        assert!(check(&vec!["x".to_owned(); MOST + 1]).is_err());
        assert!(clokrix_core::bloat::catalogue::KNOWN.len() <= MOST);
    }
}
