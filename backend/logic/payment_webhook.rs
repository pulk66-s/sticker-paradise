// Receives payment-system events. Verifies
// `X-Payment-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, "{t}.{raw body}")>`
// against the raw body, rejects stale timestamps, ignores already-seen
// deliveries, then moves the matching order to its new status.
use hmac::{Hmac, Mac};

let secret = std::env::var("PAYMENT_WEBHOOK_SECRET")
    .map_err(|_| PaymentWebhookUseCaseError::StorageError("PAYMENT_WEBHOOK_SECRET is not set".to_string()))?;
let invalid = |reason: &str| PaymentWebhookUseCaseError::InvalidSignature(reason.to_string());

let header = input.headers.get("x-payment-signature").ok_or_else(|| invalid("missing signature"))?;
let mut timestamp = None;
let mut signature = None;
for part in header.split(',') {
    match part.trim().split_once('=') {
        Some(("t", value)) => timestamp = value.parse::<i64>().ok(),
        Some(("v1", value)) => signature = hex::decode(value).ok(),
        _ => {}
    }
}
let (timestamp, signature) = timestamp.zip(signature).ok_or_else(|| invalid("malformed signature"))?;
if (chrono::Utc::now().timestamp() - timestamp).abs() > 300 {
    return Err(invalid("stale timestamp"));
}
let mut mac = Hmac::<sha2::Sha256>::new_from_slice(secret.as_bytes()).map_err(|_| invalid("bad secret"))?;
mac.update(format!("{}.", timestamp).as_bytes());
mac.update(input.body.as_bytes());
mac.verify_slice(&signature).map_err(|_| invalid("signature mismatch"))?;

let event: serde_json::Value =
    serde_json::from_str(&input.body).map_err(|_| invalid("body is not JSON"))?;
let delivery_id = event["id"].as_str().unwrap_or_default().to_string();
let event_type = event["type"].as_str().unwrap_or_default().to_string();

// At-least-once delivery: acknowledge duplicates without reprocessing.
let seen = self
    .webhook_event_infra
    .list(StorageListQuery {
        limit: 1,
        offset: 0,
        predicates: vec![StoragePredicate {
            field: "delivery_id".to_string(),
            operator: StoragePredicateOperator::Eq,
            value: delivery_id.clone(),
        }],
    })
    .await?;
if !seen.is_empty() {
    return Ok(WebhookAck { accepted: true });
}

let new_status = match event_type.as_str() {
    "purchase.completed" => Some("paid"),
    "purchase.failed" => Some("failed"),
    "purchase.canceled" => Some("canceled"),
    _ => None,
};
if let (Some(status), Some(purchase_id)) = (new_status, event["data"]["purchase"]["id"].as_str()) {
    let orders = self
        .order_infra
        .list(StorageListQuery {
            limit: 1,
            offset: 0,
            predicates: vec![StoragePredicate {
                field: "purchase_id".to_string(),
                operator: StoragePredicateOperator::Eq,
                value: purchase_id.to_string(),
            }],
        })
        .await?;
    if let Some(mut order) = orders.into_iter().next() {
        order.status = status.to_string();
        let order_id = order.id;
        self.order_infra.update_one(order_id, order).await?;
    }
}

self.webhook_event_infra
    .save_one(WebhookEvent { id: 0, delivery_id, event_type, received_at: chrono::Utc::now() })
    .await?;
Ok(WebhookAck { accepted: true })
