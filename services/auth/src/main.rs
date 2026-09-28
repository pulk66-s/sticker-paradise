//! Registration and login for Sticker Paradise, served by BH-World's `auth`
//! crate. Tokens are HS256 JWTs signed with `JWT_SECRET` — the API must be
//! configured with the same secret to accept them.
//!
//! Environment: `AUTH_DB_URL`, `JWT_SECRET`, `AUTH_ADDR` (default
//! `0.0.0.0:3080`), `CORS_ORIGINS` (comma-separated, `*` for any).

use auth::{AuthHttpPresenter, AuthService};
use common::SQLConnector;
use tower_http::cors::{AllowOrigin, Any, CorsLayer};
use user::{PsqlUserStorage, migrate};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    let db_url = std::env::var("AUTH_DB_URL").map_err(|_| "AUTH_DB_URL is not set")?;
    std::env::var("JWT_SECRET").map_err(|_| "JWT_SECRET is not set")?;
    let addr = std::env::var("AUTH_ADDR").unwrap_or_else(|_| "0.0.0.0:3080".to_string());

    let db = SQLConnector::connect(&db_url).await?;
    // The upstream binary expects the users table to exist already.
    migrate(&db).await?;

    let router = AuthHttpPresenter::new(AuthService::new(PsqlUserStorage::new(db)))
        .routes()
        .layer(cors_layer());

    let listener = tokio::net::TcpListener::bind(&addr).await?;
    println!("auth listening on {addr}");
    axum::serve(listener, router).await?;
    Ok(())
}

fn cors_layer() -> CorsLayer {
    let origins = std::env::var("CORS_ORIGINS").unwrap_or_else(|_| "*".to_string());
    let allow_origin = if origins.trim() == "*" {
        AllowOrigin::any()
    } else {
        AllowOrigin::list(origins.split(',').filter_map(|o| o.trim().parse().ok()))
    };
    CorsLayer::new().allow_origin(allow_origin).allow_methods(Any).allow_headers(Any)
}
