//! The games installed on this PC (3.4, `clokrix_core::gaming::library`): the list for Gaming, each
//! Steam game's cover, and Tune and play. The page names a game by its id; it is found again on the
//! PC before it is started.

use clokrix_core::control::ControlError;
use clokrix_core::gaming::library::Game;
use serde::Serialize;
use tauri::AppHandle;

/// A game as the Gaming tab lists it.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Listed {
    #[serde(flatten)]
    pub game: Game,
    /// A tuning of Clokrix's is in force for it.
    pub tuned: bool,
}

/// How starting one went.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Played {
    pub name: String,
    /// What was tuned first, in words.
    pub did: Vec<String>,
    /// Why part of it was not.
    pub errors: Vec<ControlError>,
}

/// The games the stores on this PC have installed; none on a Mac.
#[tauri::command]
pub async fn installed_games(app: AppHandle) -> Result<Vec<Listed>, ControlError> {
    win::installed(&app).await
}

/// A Steam game's cover from Steam's own pictures on this PC, as a `data:` address.
#[tauri::command]
pub async fn game_cover(id: String) -> Result<Option<String>, ControlError> {
    win::cover(id).await
}

/// Starts a game, tuned first with `tune`: a tuning that fails does not keep it from starting.
#[tauri::command]
pub async fn play_game(app: AppHandle, id: String, tune: bool) -> Result<Played, ControlError> {
    win::play(&app, id, tune).await
}

#[cfg(windows)]
mod win {
    use clokrix_core::gaming::library::win as library;
    use tauri::Manager;

    use super::*;
    use crate::controls::{blocking, Controls};

    pub async fn installed(app: &AppHandle) -> Result<Vec<Listed>, ControlError> {
        let games = blocking(|| Ok(library::installed())).await?;
        // Where each is, so its tuning can be looked at before it is first played.
        app.state::<Controls>()
            .know_paths(games.iter().filter_map(|g| g.path.clone()));
        Ok(games
            .into_iter()
            .map(|game| Listed {
                tuned: game
                    .exe
                    .as_deref()
                    .is_some_and(|e| crate::tune::is_tuned(app, e)),
                game,
            })
            .collect())
    }

    pub async fn cover(id: String) -> Result<Option<String>, ControlError> {
        blocking(move || Ok(library::cover(&id))).await
    }

    pub async fn play(app: &AppHandle, id: String, tune: bool) -> Result<Played, ControlError> {
        let game = blocking(move || {
            library::find(&id).ok_or_else(|| ControlError::NotHere("such game installed".into()))
        })
        .await?;
        let (mut did, mut errors) = (Vec::new(), Vec::new());
        if let Some(exe) = game.exe.as_deref().filter(|_| tune) {
            app.state::<Controls>()
                .know_paths(game.path.clone().into_iter());
            match crate::tune::for_play(app, exe).await {
                Ok((d, e)) => (did, errors) = (d, e),
                Err(e) => errors.push(e),
            }
        }
        let name = game.name.clone();
        log::info!("library: start {} ({:?})", game.id, game.store);
        blocking(move || library::start(&game).map_err(ControlError::Failed)).await?;
        Ok(Played { name, did, errors })
    }
}

#[cfg(not(windows))]
mod win {
    use super::*;

    pub async fn installed(_: &AppHandle) -> Result<Vec<Listed>, ControlError> {
        Ok(Vec::new())
    }

    pub async fn cover(_: String) -> Result<Option<String>, ControlError> {
        Ok(None)
    }

    pub async fn play(_: &AppHandle, _: String, _: bool) -> Result<Played, ControlError> {
        Err(ControlError::NotHere("Windows".into()))
    }
}
