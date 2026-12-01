use push_client::{
    Anchors, Confirm, Confirmation, Credential, Destination, OfficialAnchors, PushClient, Record,
    ServerConfig, Subscription,
};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::error::AppError;
use crate::state::AppState;

const CONFIDENTIAL_SPACE_ROOT_SHA256: &str =
    "148b293821bb0c6a317f413c8ba475814091cb22d49b9e3c94198db8e8f86c39";
const PROJECT_ID: &str = "opengrind-push";
const TOKENS_FROM: i64 = 1_795_392_000;

const PUSH_SERVER: ServerConfig<'static> = ServerConfig {
    url: "https://push.opengrind.org",
    anchors: Anchors::Official(OfficialAnchors {
        attestation_root_sha256: CONFIDENTIAL_SPACE_ROOT_SHA256,
        approved_digests: &[],
        tokens_from: TOKENS_FROM,
        project_id: PROJECT_ID,
    }),
};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelayEnrollArgs {
    pub endpoint: String,
    pub p256dh: String,
    pub auth: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelayConfirmArgs {
    pub endpoint: String,
    pub p256dh: String,
    pub auth: String,
    pub code: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RelayConfirmResult {
    pub status: String,
    pub fcm_token: Option<String>,
}

fn build_client() -> Result<PushClient, AppError> {
    PushClient::new(&PUSH_SERVER)
        .map_err(|e| AppError::Http(format!("PushClient config error: {e:?}")))
}

#[tauri::command]
pub async fn ios_relay_enroll(args: RelayEnrollArgs) -> Result<(), AppError> {
    let client = build_client()?;
    let sub = Subscription {
        to: Destination::WebPush(args.endpoint.trim().to_owned()),
        p256dh: args.p256dh.trim().to_owned(),
        auth: args.auth.trim().to_owned(),
    };
    client
        .enroll(&sub)
        .await
        .map_err(|e| AppError::Http(format!("Relay enroll failed: {e:?}")))
}

#[tauri::command]
pub async fn ios_relay_confirm(
    state: State<'_, AppState>,
    args: RelayConfirmArgs,
) -> Result<RelayConfirmResult, AppError> {
    let client = build_client()?;
    let sub = Subscription {
        to: Destination::WebPush(args.endpoint.trim().to_owned()),
        p256dh: args.p256dh.trim().to_owned(),
        auth: args.auth.trim().to_owned(),
    };
    let reply = client
        .confirm(Confirm {
            subscription: &sub,
            code: args.code.trim(),
        })
        .await
        .map_err(|e| AppError::Http(format!("Relay confirm failed: {e:?}")))?;

    match reply {
        Confirmation::Registering => Ok(RelayConfirmResult {
            status: "registering".to_owned(),
            fcm_token: None,
        }),
        Confirmation::Token(token) => {
            state.client()?.sync_push_token(&token).await?;
            Ok(RelayConfirmResult {
                status: "ready".to_owned(),
                fcm_token: Some(token),
            })
        }
    }
}

#[tauri::command]
pub async fn ios_relay_unenroll(p256dh: String, auth: String) -> Result<(), AppError> {
    let client = build_client()?;
    let rec = Record {
        p256dh: p256dh.trim().to_owned(),
        credential: Credential::Auth(auth.trim().to_owned()),
    };
    client
        .unenroll(&rec)
        .await
        .map_err(|e| AppError::Http(format!("Relay unenroll failed: {e:?}")))
}