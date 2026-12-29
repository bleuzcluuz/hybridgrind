use std::time::Duration;

use wreq::header::{HeaderValue, CONTENT_TYPE};
use wreq::{redirect, Client};

const ENDPOINT: &str = "https://feedback.opengrind.org/v1/feedback";

#[tauri::command]
pub async fn send_feedback(
	message: String,
	reply_to: Option<String>,
) -> Result<(), String> {
	let client = Client::builder()
		.https_only(true)
		.min_tls_version(wreq::tls::TlsVersion::TLS_1_2)
		.redirect(redirect::Policy::none())
		.referer(false)
		.connect_timeout(Duration::from_secs(15))
		.read_timeout(Duration::from_secs(30))
		.build()
		.map_err(|error| error.to_string())?;
	let body = serde_json::json!({ "message": message, "replyTo": reply_to });
	let response = client
		.post(ENDPOINT)
		.header(CONTENT_TYPE, HeaderValue::from_static("application/json"))
		.body(body.to_string())
		.send()
		.await
		.map_err(|error| error.to_string())?;
	if response.status().is_success() {
		Ok(())
	} else {
		Err(format!("feedback refused: {}", response.status()))
	}
}
