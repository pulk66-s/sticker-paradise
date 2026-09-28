// Re-reads the purchase from the payment system — its GET endpoint is the
// source of truth, and the only way to learn about a payment when the
// payment system can't reach this API with webhooks (e.g. in local dev).
let mut order = self
    .order_infra
    .find_one(input.id)
    .await?
    .filter(|o| o.user_id == user)
    .ok_or(RefreshOrderPaymentUseCaseError::NotFound)?;
let Some(purchase_id) = order.purchase_id.clone() else {
    return Ok(order);
};

let purchase: serde_json::Value = self
    .payment_api
    .get_json(&format!("/api/v1/products/purchases/{}", purchase_id))
    .await
    .map_err(RefreshOrderPaymentUseCaseError::PaymentUnavailable)?;
let status = match purchase["status"].as_str().unwrap_or_default() {
    "Completed" => "paid",
    "Failed" => "failed",
    "Canceled" => "canceled",
    "Refunded" => "refunded",
    _ => "pending",
};
if order.status != status {
    order.status = status.to_string();
    order = self.order_infra.update_one(input.id, order).await?;
}
Ok(order)
