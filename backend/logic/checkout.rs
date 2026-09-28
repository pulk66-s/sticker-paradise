// Turns the caller's cart into a pending order and a hosted checkout page
// on the payment system (see INTEGRATION.md of payment-system-workspace).
//
// The payment system sells one product per purchase, so each order becomes
// a one-off product priced at the order total, bought with quantity 1.
use rust_decimal::prelude::ToPrimitive;

let currency = input.currency.to_lowercase();
if currency != "eur" && currency != "usd" {
    return Err(CheckoutUseCaseError::InvalidCart(format!("unsupported currency '{}'", currency)));
}

let lines = self
    .cart_infra
    .list(StorageListQuery {
        limit: 200,
        offset: 0,
        predicates: vec![StoragePredicate {
            field: "user_id".to_string(),
            operator: StoragePredicateOperator::Eq,
            value: user.to_string(),
        }],
    })
    .await?;
if lines.is_empty() {
    return Err(CheckoutUseCaseError::EmptyCart("your cart is empty".to_string()));
}

// Price every line server-side: the client never sends prices.
let mut items = Vec::new();
let mut total = rust_decimal::Decimal::ZERO;
for line in &lines {
    if line.quantity < 1 || line.quantity > 1000 {
        return Err(CheckoutUseCaseError::InvalidCart(format!("invalid quantity {}", line.quantity)));
    }
    let sticker = self
        .sticker_infra
        .find_one(line.sticker_id)
        .await?
        .filter(|s| s.visibility != "private" || s.creator_id == user)
        .ok_or_else(|| CheckoutUseCaseError::InvalidCart(format!("sticker {} is not available", line.sticker_id)))?;
    let size = self
        .size_infra
        .find_one(line.size_id)
        .await?
        .ok_or_else(|| CheckoutUseCaseError::InvalidCart(format!("size {} does not exist", line.size_id)))?;
    let material = self
        .material_infra
        .find_one(line.material_id)
        .await?
        .ok_or_else(|| CheckoutUseCaseError::InvalidCart(format!("material {} does not exist", line.material_id)))?;

    let unit_price = sticker.base_price + size.price + material.surcharge;
    total += unit_price * rust_decimal::Decimal::from(line.quantity);
    items.push(OrderItem {
        id: 0,
        order_id: 0,
        user_id: user,
        sticker_id: sticker.id,
        title: sticker.title,
        image_key: sticker.image_key,
        size_label: size.label,
        material_label: material.label,
        quantity: line.quantity,
        unit_price,
    });
}

let mut order = self
    .order_infra
    .save_one(Order {
        id: 0,
        user_id: user,
        status: "pending".to_string(),
        total,
        currency: currency.clone(),
        purchase_id: None,
        checkout_url: None,
        created_at: chrono::Utc::now(),
    })
    .await?;
for mut item in items {
    item.order_id = order.id;
    self.order_item_infra.save_one(item).await?;
}

let frontend_url = std::env::var("FRONTEND_URL").unwrap_or_else(|_| "http://localhost:5173".to_string());
let minor_units = (total * rust_decimal::Decimal::from(100))
    .round()
    .to_i64()
    .ok_or_else(|| CheckoutUseCaseError::InvalidCart("order total is out of range".to_string()))?;

let payment = async {
    let product: serde_json::Value = self
        .payment_api
        .post_json(
            "/api/v1/products",
            &serde_json::json!({
                "name": format!("Sticker Paradise order #{}", order.id),
                "description": format!("{} sticker line(s)", lines.len()),
                "price": minor_units,
                "currency": currency,
                "stock_quantity": null,
                "image_url": null,
                "metadata": { "order_id": order.id },
                "kind": "OneTime",
                "stripe_enabled": true,
                "paypal_enabled": false,
            }),
        )
        .await?;
    let product_id = product["id"].as_str().ok_or("payment system returned a product without an id")?.to_string();

    // The payment system wants a stable UUID per end user: derive one from
    // our numeric user id.
    let buyer = format!("00000000-0000-4000-8000-{:012x}", user);
    let purchase: serde_json::Value = self
        .payment_api
        .post_json(
            "/api/v1/products/purchase",
            &serde_json::json!({
                "product_id": product_id,
                "user_id": buyer,
                "quantity": 1,
                "provider": "Stripe",
                "success_url": format!("{}/orders/{}?paid=1", frontend_url, order.id),
                "cancel_url": format!("{}/cart", frontend_url),
            }),
        )
        .await?;
    let purchase_id = purchase["purchase_id"].as_str().ok_or("payment system returned no purchase_id")?;
    let checkout_url = purchase["checkout_url"].as_str().ok_or("payment system returned no checkout_url")?;
    Ok::<(String, String), String>((purchase_id.to_string(), checkout_url.to_string()))
}
.await;

let (purchase_id, checkout_url) = match payment {
    Ok(ids) => ids,
    Err(error) => {
        order.status = "payment_error".to_string();
        let order_id = order.id;
        self.order_infra.update_one(order_id, order).await?;
        return Err(CheckoutUseCaseError::PaymentUnavailable(error));
    }
};

order.purchase_id = Some(purchase_id);
order.checkout_url = Some(checkout_url.clone());
let order_id = order.id;
self.order_infra.update_one(order_id, order).await?;

// The cart is now an order; keep a failed payment retryable from the
// order page rather than from the cart.
self.cart_infra.delete_many(lines.iter().map(|l| l.id).collect()).await?;

Ok(CheckoutResponse { order_id, checkout_url })
